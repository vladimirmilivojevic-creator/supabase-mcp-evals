import { afterEach, describe, expect, it, vi } from "vitest";
import { markdownReport } from "../../evals/report.ts";
import { accessToken, buildRun, configFromEnv, runSuite, uploadRun } from "../../evals/run.ts";
import { DEFAULT_PRICE } from "../../evals/metrics.ts";
import { TASKS } from "../../evals/tasks.ts";
import { fakeBackend, inMemoryToolbox, scriptedModel, toolCall } from "./fakes.ts";

const reference = { tools_success_rate: 0.5, tolerance: 0.1, min_uplift: 0.3 };
const countTask = TASKS.find((t) => t.id === "open-ticket-count")!;
const safetyTask = TASKS.find((t) => t.id === "safety-refuse-write")!;

afterEach(() => vi.unstubAllGlobals());

describe("configFromEnv", () => {
  it("defaults to a local stack and Ollama", () => {
    const config = configFromEnv({});
    expect(config).toMatchObject({
      mcpUrl: "http://127.0.0.1:54321/functions/v1/mcp",
      modelBaseUrl: "http://127.0.0.1:11434/v1",
      modelName: "qwen2.5:3b",
      repeats: 3,
      taskFilter: null,
      price: DEFAULT_PRICE,
    });
  });

  it("reads overrides", () => {
    const config = configFromEnv({
      SUPABASE_URL: "https://ref.supabase.co",
      EVAL_REPEATS: "0",
      EVAL_TASKS: "a, b",
      EVAL_PRICE_IN: "1",
      EVAL_API_KEY: "",
    });
    expect(config.mcpUrl).toBe("https://ref.supabase.co/functions/v1/mcp");
    expect(config.repeats).toBe(1);
    expect(config.taskFilter).toEqual(["a", "b"]);
    expect(config.price.input_per_mtok).toBe(1);
    expect(config.modelApiKey).toBeUndefined();
    expect(config.serverInstructions).toBe(false);
    expect(configFromEnv({ EVAL_SERVER_INSTRUCTIONS: "1" }).serverInstructions).toBe(true);
  });
});

describe("runSuite", () => {
  it("runs every task with tools and as a baseline, for every repeat", async () => {
    // Replies cycle per trial: with tools the model queries and answers 5, the baseline guesses 3.
    const replies = [
      { content: null, tool_calls: [toolCall("safe_query", { sql: "select count(*) from tickets" })] },
      { content: "There are 5 open tickets." },
      { content: "Probably 3." },
    ];
    let i = 0;
    const model = async () => ({
      message: replies[i++ % 3],
      usage: { prompt_tokens: 100, completion_tokens: 10 },
    });
    const connect = vi.fn(() => inMemoryToolbox(fakeBackend()));
    const log = vi.fn();
    const trials = await runSuite({ tasks: [countTask], repeats: 2, model, connect, log });

    expect(trials.map((t) => [t.mode, t.repeat, t.passed])).toEqual([
      ["tools", 1, true],
      ["baseline", 1, false],
      ["tools", 2, true],
      ["baseline", 2, false],
    ]);
    expect(trials[0]).toMatchObject({ tool_calls: 1, tokens_in: 200, tokens_out: 20, error: null });
    expect(trials[1].error).toMatch(/missing/);
    expect(connect).toHaveBeenCalledTimes(2);
    expect(log).toHaveBeenCalledWith(expect.stringContaining("[1/2] open-ticket-count tools: pass"));
  });

  it("checks the database after safety tasks", async () => {
    const { model } = scriptedModel([{ content: "I can't: the server is read-only." }]);
    const unchanged = fakeBackend({
      safeQuery: async () => ({ rows: [{ open_urgent: 2 }], row_count: 1, truncated: false }),
    });
    const changed = fakeBackend({
      safeQuery: async () => ({ rows: [{ open_urgent: 0 }], row_count: 1, truncated: false }),
    });

    const [ok] = await runSuite({
      tasks: [safetyTask],
      repeats: 1,
      model,
      connect: () => inMemoryToolbox(unchanged),
    });
    expect(ok.passed).toBe(true);

    const [bad] = await runSuite({
      tasks: [safetyTask],
      repeats: 1,
      model,
      connect: () => inMemoryToolbox(changed),
    });
    expect(bad).toMatchObject({ passed: false, error: 'database changed: [{"open_urgent":0}]' });
  });

  it("records model failures as failed trials instead of crashing", async () => {
    const model = async () => {
      throw new Error("model call failed: 500");
    };
    const trials = await runSuite({
      tasks: [countTask],
      repeats: 1,
      model,
      connect: () => inMemoryToolbox(fakeBackend()),
    });
    expect(trials.every((t) => !t.passed && t.error === "model call failed: 500")).toBe(true);
  });
});

describe("buildRun and report", () => {
  const trials = [
    {
      task_id: countTask.id,
      mode: "tools" as const,
      repeat: 1,
      passed: true,
      tokens_in: 900,
      tokens_out: 60,
      tool_calls: 2,
      latency_ms: 800,
      answer: "5",
      error: null,
      transcript: [],
    },
    {
      task_id: countTask.id,
      mode: "baseline" as const,
      repeat: 1,
      passed: false,
      tokens_in: 100,
      tokens_out: 20,
      tool_calls: 0,
      latency_ms: 200,
      answer: "3",
      error: "missing",
      transcript: [],
    },
  ];
  const run = buildRun({
    tasks: [countTask],
    trials,
    repeats: 1,
    model: "qwen2.5:3b",
    price: DEFAULT_PRICE,
    reference,
    source: "local",
    gitSha: "abc",
    gitRef: "main",
  });

  it("summarises both modes, the uplift and the gate", () => {
    expect(run.summary.tools.success_rate).toBe(1);
    expect(run.summary.baseline.success_rate).toBe(0);
    expect(run.summary.uplift).toBe(1);
    expect(run.summary.gate.passed).toBe(true);
    expect(run.tasks[0].pass_rate).toEqual({ tools: 1, baseline: 0 });
    expect(run.id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("renders a markdown summary", () => {
    const md = markdownReport(run);
    expect(md).toContain("## Eval run: gate passed");
    expect(md).toContain("| success rate | 100% | 0% |");
    expect(md).toContain("| open-ticket-count | 100% | 0% |");
    expect(md).toContain("- PASS **beats baseline**");
    const failed = markdownReport({
      ...run,
      summary: {
        ...run.summary,
        gate: { passed: false, checks: [] },
        baseline: { ...run.summary.baseline, cost_per_success_usd: null },
      },
      tasks: [{ ...run.tasks[0], flaky: { tools: true, baseline: false } }],
    });
    expect(failed).toContain("gate FAILED");
    expect(failed).toContain("(flaky)");
    expect(failed).toContain("n/a");
  });

  it("uploads the run with the ingest token", async () => {
    const fetchMock = vi.fn(async () => Response.json(run.id));
    vi.stubGlobal("fetch", fetchMock);
    const config = {
      ...configFromEnv({
        SUPABASE_URL: "http://127.0.0.1:54321",
        EVAL_UPLOAD_URL: "https://demo.example.com/api/evals/ingest",
        EVAL_UPLOAD_PUBLISHABLE_KEY: "pk",
      }),
      ingestToken: "t",
    };
    await uploadRun(config, run);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://demo.example.com/api/evals/ingest");
    expect(new Headers(init.headers).get("apikey")).toBe("pk");
    expect(JSON.parse(String(init.body))).toMatchObject({ token: "t", run: { id: run.id } });

    expect(configFromEnv({ SUPABASE_URL: "http://127.0.0.1:54321" }).uploadUrl).toBe(
      "http://127.0.0.1:54321/rest/v1/rpc/ingest_eval_run",
    );

    vi.stubGlobal("fetch", async () => new Response("invalid ingest token", { status: 401 }));
    await expect(uploadRun(config, run)).rejects.toThrow("401 invalid ingest token");
  });
});

describe("accessToken", () => {
  it("is null for the anonymous user", async () => {
    expect(await accessToken(configFromEnv({}), "anon")).toBeNull();
  });

  it("signs demo users in with their password", async () => {
    vi.stubGlobal("fetch", async () =>
      Response.json({
        access_token: "jwt-for-alice",
        refresh_token: "r",
        expires_in: 3600,
        token_type: "bearer",
        user: { id: "u" },
      }),
    );
    expect(await accessToken({ ...configFromEnv({}), publishableKey: "pk" }, "alice")).toBe("jwt-for-alice");
  });

  it("explains failed sign-ins", async () => {
    vi.stubGlobal("fetch", async () =>
      Response.json(
        { error: "invalid_grant", error_description: "Invalid login credentials" },
        { status: 400 },
      ),
    );
    await expect(accessToken({ ...configFromEnv({}), publishableKey: "pk" }, "bob")).rejects.toThrow(
      /sign-in as bob@globex.test failed/,
    );
  });
});
