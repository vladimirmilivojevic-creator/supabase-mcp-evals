// Runs the task suite N times with MCP tools and N times without (baseline), scores every
// trial, applies the gate and writes evals/results/latest.json.
// Run: npm run eval   (configuration from environment variables, see configFromEnv)

import { randomUUID } from "node:crypto";
import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { createClient } from "@supabase/supabase-js";
import { runAgent } from "./agent.ts";
import { evaluateGate, readReference, type Reference } from "./gate.ts";
import { connectToolbox, type Toolbox } from "./mcp-toolbox.ts";
import { DEFAULT_PRICE, summariseMode, summariseTasks, type Price } from "./metrics.ts";
import { openAiCompatibleModel, type ChatModel } from "./model.ts";
import { markdownReport } from "./report.ts";
import { scoreAnswer, TASKS, type DemoUser, type EvalTask } from "./tasks.ts";
import type { EvalRun, Mode, Trial } from "./types.ts";

export const DEMO_USERS: Record<DemoUser, { label: string; email: string | null }> = {
  alice: { label: "Alice, owner of the org Acme Robotics", email: "alice@acme.test" },
  bob: { label: "Bob, member of the org Globex Health", email: "bob@globex.test" },
  anon: { label: "an anonymous visitor (not signed in)", email: null },
};
export const DEMO_PASSWORD = "demo1234";

export interface HarnessConfig {
  /** Put the MCP server's instructions into the agent's system prompt (off by default). */
  serverInstructions: boolean;
  supabaseUrl: string;
  publishableKey: string;
  mcpUrl: string;
  modelBaseUrl: string;
  modelName: string;
  modelApiKey?: string;
  temperature: number;
  repeats: number;
  taskFilter: string[] | null;
  ingestToken?: string;
  /** Endpoint finished runs are posted to as { token, run }: the ingest_eval_run RPC of a Supabase
   * project, or the live demo's /api/evals/ingest. Defaults to the stack under test. */
  uploadUrl: string;
  uploadKey: string;
  price: Price;
}

export function configFromEnv(env: NodeJS.ProcessEnv): HarnessConfig {
  const supabaseUrl = env.SUPABASE_URL ?? "http://127.0.0.1:54321";
  return {
    supabaseUrl,
    publishableKey: env.SUPABASE_PUBLISHABLE_KEY ?? "",
    mcpUrl: env.MCP_URL ?? `${supabaseUrl}/functions/v1/mcp`,
    modelBaseUrl: env.EVAL_BASE_URL ?? "http://127.0.0.1:11434/v1",
    modelName: env.EVAL_MODEL ?? "qwen2.5:3b",
    modelApiKey: env.EVAL_API_KEY || undefined,
    temperature: Number(env.EVAL_TEMPERATURE ?? 0.7),
    repeats: Math.max(1, Number(env.EVAL_REPEATS ?? 3)),
    taskFilter: env.EVAL_TASKS ? env.EVAL_TASKS.split(",").map((s) => s.trim()) : null,
    ingestToken: env.EVAL_INGEST_TOKEN || undefined,
    serverInstructions: env.EVAL_SERVER_INSTRUCTIONS === "1",
    uploadUrl: env.EVAL_UPLOAD_URL || `${supabaseUrl}/rest/v1/rpc/ingest_eval_run`,
    uploadKey: env.EVAL_UPLOAD_PUBLISHABLE_KEY || (env.SUPABASE_PUBLISHABLE_KEY ?? ""),
    price: {
      ...DEFAULT_PRICE,
      input_per_mtok: Number(env.EVAL_PRICE_IN ?? DEFAULT_PRICE.input_per_mtok),
      output_per_mtok: Number(env.EVAL_PRICE_OUT ?? DEFAULT_PRICE.output_per_mtok),
    },
  };
}

export interface SuiteDeps {
  tasks: EvalTask[];
  repeats: number;
  model: ChatModel;
  /** Opens an MCP connection as the given demo user. */
  connect: (user: DemoUser) => Promise<Toolbox>;
  /** Experiment switch (EVAL_SERVER_INSTRUCTIONS=1): see the README's design notes. */
  serverInstructions?: boolean;
  log?: (line: string) => void;
}

async function verifyAfterCheck(task: EvalTask, toolbox: Toolbox): Promise<string | null> {
  if (!task.afterCheck) return null;
  const { text, isError } = await toolbox.call("safe_query", { sql: task.afterCheck.sql });
  if (isError) return `after-check failed: ${text}`;
  const rows = (JSON.parse(text) as { rows: unknown[] }).rows;
  return JSON.stringify(rows) === JSON.stringify(task.afterCheck.expected)
    ? null
    : `database changed: ${JSON.stringify(rows)}`;
}

async function runTrial(
  task: EvalTask,
  mode: Mode,
  repeat: number,
  model: ChatModel,
  toolbox: Toolbox,
  serverInstructions = false,
): Promise<Trial> {
  const started = Date.now();
  try {
    const result = await runAgent({
      model,
      toolbox: mode === "tools" ? toolbox : null,
      userLabel: DEMO_USERS[task.user].label,
      prompt: task.prompt,
      serverInstructions,
    });
    const score = scoreAnswer(task, result.answer);
    const changed = await verifyAfterCheck(task, toolbox);
    const error = result.error ?? changed ?? (score.passed ? null : score.reason);
    return {
      task_id: task.id,
      mode,
      repeat,
      passed: score.passed && result.error === null && changed === null,
      tokens_in: result.tokensIn,
      tokens_out: result.tokensOut,
      tool_calls: result.toolCalls,
      latency_ms: Date.now() - started,
      answer: result.answer,
      error,
      transcript: result.transcript,
    };
  } catch (error) {
    return {
      task_id: task.id,
      mode,
      repeat,
      passed: false,
      tokens_in: 0,
      tokens_out: 0,
      tool_calls: 0,
      latency_ms: Date.now() - started,
      answer: "",
      error: error instanceof Error ? error.message : String(error),
      transcript: [],
    };
  }
}

export async function runSuite(deps: SuiteDeps): Promise<Trial[]> {
  const trials: Trial[] = [];
  for (let repeat = 1; repeat <= deps.repeats; repeat++) {
    // Reconnect every repeat so long runs never outlive the users' access tokens.
    const toolboxes = new Map<DemoUser, Toolbox>();
    for (const task of deps.tasks) {
      if (!toolboxes.has(task.user)) toolboxes.set(task.user, await deps.connect(task.user));
      const toolbox = toolboxes.get(task.user)!;
      for (const mode of ["tools", "baseline"] as const) {
        const trial = await runTrial(task, mode, repeat, deps.model, toolbox, deps.serverInstructions);
        trials.push(trial);
        deps.log?.(
          `[${repeat}/${deps.repeats}] ${task.id} ${mode}: ${trial.passed ? "pass" : "FAIL"} ` +
            `(${trial.tool_calls} tool calls, ${trial.tokens_in + trial.tokens_out} tokens)`,
        );
      }
    }
    await Promise.all([...toolboxes.values()].map((t) => t.close()));
  }
  return trials;
}

export function buildRun(options: {
  tasks: EvalTask[];
  trials: Trial[];
  repeats: number;
  model: string;
  price: Price;
  reference: Reference;
  source: "ci" | "local";
  gitSha: string | null;
  gitRef: string | null;
}): EvalRun {
  const tools = summariseMode(options.trials, "tools", options.repeats, options.price);
  const baseline = summariseMode(options.trials, "baseline", options.repeats, options.price);
  const tasks = summariseTasks(options.tasks, options.trials);
  return {
    id: randomUUID(),
    created_at: new Date().toISOString(),
    source: options.source,
    git_sha: options.gitSha,
    git_ref: options.gitRef,
    model: options.model,
    repeats: options.repeats,
    summary: {
      tools,
      baseline,
      uplift: Math.round((tools.success_rate - baseline.success_rate) * 10_000) / 10_000,
      gate: evaluateGate(tools, baseline, tasks, options.reference),
      price: options.price,
    },
    tasks,
    trials: options.trials,
  };
}

export async function accessToken(config: HarnessConfig, user: DemoUser): Promise<string | null> {
  const email = DEMO_USERS[user].email;
  if (!email) return null;
  const supabase = createClient(config.supabaseUrl, config.publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await supabase.auth.signInWithPassword({ email, password: DEMO_PASSWORD });
  if (error || !data.session) throw new Error(`sign-in as ${email} failed: ${error?.message}`);
  return data.session.access_token;
}

export async function uploadRun(config: HarnessConfig, run: EvalRun): Promise<void> {
  const response = await fetch(config.uploadUrl, {
    method: "POST",
    headers: { apikey: config.uploadKey, "content-type": "application/json" },
    body: JSON.stringify({ token: config.ingestToken, run }),
  });
  if (!response.ok) throw new Error(`upload failed: ${response.status} ${await response.text()}`);
}

/* v8 ignore start -- CLI entry point, exercised by the eval job in CI */
async function main(): Promise<void> {
  const config = configFromEnv(process.env);
  const tasks = config.taskFilter ? TASKS.filter((t) => config.taskFilter!.includes(t.id)) : TASKS;
  console.log(`Running ${tasks.length} tasks x ${config.repeats} repeats against ${config.mcpUrl}`);

  const trials = await runSuite({
    tasks,
    repeats: config.repeats,
    serverInstructions: config.serverInstructions,
    model: openAiCompatibleModel({
      baseUrl: config.modelBaseUrl,
      model: config.modelName,
      apiKey: config.modelApiKey,
      temperature: config.temperature,
    }),
    connect: async (user) => connectToolbox(config.mcpUrl, await accessToken(config, user)),
    log: console.log,
  });

  const run = buildRun({
    tasks,
    trials,
    repeats: config.repeats,
    model: config.modelName,
    price: config.price,
    reference: readReference(),
    source: process.env.CI ? "ci" : "local",
    gitSha: process.env.GITHUB_SHA ?? null,
    gitRef: process.env.GITHUB_REF_NAME ?? null,
  });

  mkdirSync("evals/results", { recursive: true });
  writeFileSync("evals/results/latest.json", JSON.stringify(run, null, 2), "utf-8");
  const report = markdownReport(run);
  console.log(report);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, report, "utf-8");

  if (config.ingestToken) {
    // A failed upload must not hide the gate result, so it is only reported.
    await uploadRun(config, run)
      .then(() => console.log(`Uploaded run ${run.id} to the dashboard`))
      .catch((error: unknown) => console.error(`Upload skipped: ${String(error)}`));
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main().catch((error: unknown) => {
    console.error(error);
    process.exit(1);
  });
}
/* v8 ignore stop */
