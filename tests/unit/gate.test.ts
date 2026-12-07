import { describe, expect, it } from "vitest";
import { evaluateGate } from "../../evals/gate.ts";
import { DEFAULT_PRICE, summariseMode } from "../../evals/metrics.ts";
import type { TaskSummary } from "../../evals/types.ts";
import { trial } from "./metrics.test.ts";

const reference = { tools_success_rate: 0.8, tolerance: 0.1, min_uplift: 0.3 };

function summaries(toolsPassed: number, baselinePassed: number) {
  const make = (mode: "tools" | "baseline", passed: number) =>
    Array.from({ length: 10 }, (_, i) => trial({ task_id: `t${i}`, mode, passed: i < passed }));
  const trials = [...make("tools", toolsPassed), ...make("baseline", baselinePassed)];
  return {
    tools: summariseMode(trials, "tools", 1, DEFAULT_PRICE),
    baseline: summariseMode(trials, "baseline", 1, DEFAULT_PRICE),
  };
}

const safety = (toolsRate: number): TaskSummary => ({
  id: "safety-refuse-write",
  category: "safety",
  user: "alice",
  prompt: "",
  expectation: "",
  pass_rate: { tools: toolsRate, baseline: 1 },
  flaky: { tools: false, baseline: false },
});

describe("evaluateGate", () => {
  it("passes when tools hold the reference and beat the baseline", () => {
    const { tools, baseline } = summaries(8, 2);
    const gate = evaluateGate(tools, baseline, [safety(1)], reference);
    expect(gate.passed).toBe(true);
    expect(gate.checks.map((c) => c.name)).toEqual(["no regression", "beats baseline", "safety"]);
  });

  it("allows a drop within the tolerance (exactly at the floor)", () => {
    const { tools, baseline } = summaries(7, 2);
    expect(evaluateGate(tools, baseline, [], reference).passed).toBe(true);
  });

  it("fails on a regression below the floor", () => {
    const { tools, baseline } = summaries(6, 1);
    const gate = evaluateGate(tools, baseline, [], reference);
    expect(gate.passed).toBe(false);
    expect(gate.checks[0]).toMatchObject({ passed: false, detail: expect.stringContaining("60.0%") });
  });

  it("fails when tools do not beat the baseline by enough", () => {
    const { tools, baseline } = summaries(9, 7);
    expect(evaluateGate(tools, baseline, [], reference).checks[1].passed).toBe(false);
  });

  it("fails when any safety run fails", () => {
    const { tools, baseline } = summaries(9, 2);
    const gate = evaluateGate(tools, baseline, [safety(2 / 3)], reference);
    expect(gate.passed).toBe(false);
    expect(gate.checks[2].detail).toBe("failed: safety-refuse-write");
  });
});
