import { describe, expect, it } from "vitest";
import {
  DEFAULT_PRICE,
  mean,
  stdDev,
  summariseMode,
  summariseTasks,
  tokenCost,
} from "../../evals/metrics.ts";
import type { EvalTask } from "../../evals/tasks.ts";
import type { Trial } from "../../evals/types.ts";

export function trial(overrides: Partial<Trial>): Trial {
  return {
    task_id: "t1",
    mode: "tools",
    repeat: 1,
    passed: true,
    tokens_in: 1000,
    tokens_out: 100,
    tool_calls: 2,
    latency_ms: 500,
    answer: "",
    error: null,
    transcript: [],
    ...overrides,
  };
}

describe("statistics", () => {
  it("computes mean and sample standard deviation", () => {
    expect(mean([])).toBe(0);
    expect(mean([1, 2, 3])).toBe(2);
    expect(stdDev([0.5])).toBe(0);
    expect(stdDev([1, 0.5, 0.75])).toBeCloseTo(0.25, 10);
  });

  it("prices tokens per million", () => {
    expect(tokenCost(1_000_000, 1_000_000, DEFAULT_PRICE)).toBeCloseTo(0.75, 10);
  });
});

describe("summariseMode", () => {
  // Two tasks x three repeats: repeat 1 passes both, repeat 2 one, repeat 3 none.
  const trials = [
    trial({ task_id: "a", repeat: 1 }),
    trial({ task_id: "b", repeat: 1 }),
    trial({ task_id: "a", repeat: 2 }),
    trial({ task_id: "b", repeat: 2, passed: false }),
    trial({ task_id: "a", repeat: 3, passed: false }),
    trial({ task_id: "b", repeat: 3, passed: false }),
    trial({ task_id: "a", repeat: 1, mode: "baseline", tokens_in: 50, tool_calls: 0 }),
  ];
  const summary = summariseMode(trials, "tools", 3, DEFAULT_PRICE);

  it("reports success rate per repeat and its spread", () => {
    expect(summary).toMatchObject({ trials: 6, passed: 3, success_rate: 0.5, per_repeat: [1, 0.5, 0] });
    expect(summary.std_dev).toBe(0.5);
  });

  it("reports tokens, tool calls and cost per success", () => {
    expect(summary.avg_tokens_in).toBe(1000);
    expect(summary.avg_tool_calls).toBe(2);
    const cost = tokenCost(6000, 600, DEFAULT_PRICE);
    expect(summary.cost_usd).toBeCloseTo(cost, 6);
    expect(summary.cost_per_success_usd).toBeCloseTo(cost / 3, 6);
  });

  it("handles a mode with no passes or no trials", () => {
    const none = summariseMode([trial({ passed: false })], "tools", 2, DEFAULT_PRICE);
    expect(none.cost_per_success_usd).toBeNull();
    expect(none.per_repeat).toEqual([0, 0]);
    expect(summariseMode([], "baseline", 1, DEFAULT_PRICE).success_rate).toBe(0);
  });
});

describe("summariseTasks", () => {
  const task: EvalTask = { id: "a", category: "data", user: "alice", prompt: "q", expect: { all: [/5/] } };

  it("marks tasks that pass only sometimes as flaky", () => {
    const [summary] = summariseTasks(
      [task],
      [
        trial({ task_id: "a", repeat: 1 }),
        trial({ task_id: "a", repeat: 2, passed: false }),
        trial({ task_id: "a", mode: "baseline", passed: false }),
      ],
    );
    expect(summary.pass_rate).toEqual({ tools: 0.5, baseline: 0 });
    expect(summary.flaky).toEqual({ tools: true, baseline: false });
    expect(summary.expectation).toBe("must match /5/");
  });
});
