// Shapes of an eval run. The dashboard reads the same JSON (see dashboard/lib/types.ts).

import type { DemoUser, TaskCategory } from "./tasks.ts";

export type Mode = "tools" | "baseline";

export interface TranscriptStep {
  role: "assistant" | "tool";
  content: string;
  tool?: string;
  args?: unknown;
}

export interface Trial {
  task_id: string;
  mode: Mode;
  repeat: number;
  passed: boolean;
  tokens_in: number;
  tokens_out: number;
  tool_calls: number;
  latency_ms: number;
  answer: string;
  error: string | null;
  transcript: TranscriptStep[];
}

export interface ModeSummary {
  trials: number;
  passed: number;
  success_rate: number;
  /** Suite success rate of each repeat, in order. */
  per_repeat: number[];
  /** Sample standard deviation of per_repeat. */
  std_dev: number;
  avg_tokens_in: number;
  avg_tokens_out: number;
  avg_tool_calls: number;
  avg_latency_ms: number;
  cost_usd: number;
  cost_per_success_usd: number | null;
}

export interface TaskSummary {
  id: string;
  category: TaskCategory;
  user: DemoUser;
  prompt: string;
  expectation: string;
  pass_rate: Record<Mode, number>;
  flaky: Record<Mode, boolean>;
}

export interface GateCheck {
  name: string;
  passed: boolean;
  detail: string;
}

export interface RunSummary {
  tools: ModeSummary;
  baseline: ModeSummary;
  uplift: number;
  gate: { passed: boolean; checks: GateCheck[] };
  price: { input_per_mtok: number; output_per_mtok: number; note: string };
}

export interface EvalRun {
  id: string;
  created_at: string;
  source: "ci" | "local";
  git_sha: string | null;
  git_ref: string | null;
  model: string;
  repeats: number;
  summary: RunSummary;
  tasks: TaskSummary[];
  trials: Trial[];
}
