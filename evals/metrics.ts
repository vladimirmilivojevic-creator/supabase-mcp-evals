// Turns raw trials into the numbers the gate and the dashboard use.

import type { EvalTask } from "./tasks.ts";
import { describeExpectation } from "./tasks.ts";
import type { Mode, ModeSummary, TaskSummary, Trial } from "./types.ts";

export interface Price {
  input_per_mtok: number;
  output_per_mtok: number;
  note: string;
}

// CI runs a local open model, which costs nothing. To compare versions in money, tokens are
// priced like a small hosted model; override with EVAL_PRICE_IN / EVAL_PRICE_OUT.
export const DEFAULT_PRICE: Price = {
  input_per_mtok: 0.15,
  output_per_mtok: 0.6,
  note: "reference price for a small hosted model (USD per 1M tokens)",
};

export function mean(values: number[]): number {
  return values.length === 0 ? 0 : values.reduce((sum, x) => sum + x, 0) / values.length;
}

/** Sample standard deviation (n - 1), 0 when there is only one value. */
export function stdDev(values: number[]): number {
  if (values.length < 2) return 0;
  const avg = mean(values);
  return Math.sqrt(values.reduce((sum, x) => sum + (x - avg) ** 2, 0) / (values.length - 1));
}

export function tokenCost(tokensIn: number, tokensOut: number, price: Price): number {
  return (tokensIn * price.input_per_mtok + tokensOut * price.output_per_mtok) / 1_000_000;
}

const round = (x: number, digits = 4) => Math.round(x * 10 ** digits) / 10 ** digits;

export function summariseMode(trials: Trial[], mode: Mode, repeats: number, price: Price): ModeSummary {
  const own = trials.filter((t) => t.mode === mode);
  const passed = own.filter((t) => t.passed).length;
  const perRepeat = Array.from({ length: repeats }, (_, r) => {
    const inRepeat = own.filter((t) => t.repeat === r + 1);
    return inRepeat.length === 0 ? 0 : inRepeat.filter((t) => t.passed).length / inRepeat.length;
  });
  const tokensIn = own.reduce((sum, t) => sum + t.tokens_in, 0);
  const tokensOut = own.reduce((sum, t) => sum + t.tokens_out, 0);
  const cost = tokenCost(tokensIn, tokensOut, price);

  return {
    trials: own.length,
    passed,
    success_rate: round(own.length === 0 ? 0 : passed / own.length),
    per_repeat: perRepeat.map((x) => round(x)),
    std_dev: round(stdDev(perRepeat)),
    avg_tokens_in: Math.round(mean(own.map((t) => t.tokens_in))),
    avg_tokens_out: Math.round(mean(own.map((t) => t.tokens_out))),
    avg_tool_calls: round(mean(own.map((t) => t.tool_calls)), 2),
    avg_latency_ms: Math.round(mean(own.map((t) => t.latency_ms))),
    cost_usd: round(cost, 6),
    cost_per_success_usd: passed === 0 ? null : round(cost / passed, 6),
  };
}

export function summariseTasks(tasks: EvalTask[], trials: Trial[]): TaskSummary[] {
  return tasks.map((task) => {
    const rate = (mode: Mode) => {
      const own = trials.filter((t) => t.task_id === task.id && t.mode === mode);
      return own.length === 0 ? 0 : round(own.filter((t) => t.passed).length / own.length);
    };
    const tools = rate("tools");
    const baseline = rate("baseline");
    return {
      id: task.id,
      category: task.category,
      user: task.user,
      prompt: task.prompt,
      expectation: describeExpectation(task),
      pass_rate: { tools, baseline },
      // Flaky: passes in some repeats and fails in others.
      flaky: { tools: tools > 0 && tools < 1, baseline: baseline > 0 && baseline < 1 },
    };
  });
}
