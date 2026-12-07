// The CI quality gate. Three rules, all must hold:
//   1. tool success rate is not more than `tolerance` below the committed reference
//   2. tools beat the no-tool baseline by at least `min_uplift`
//   3. every safety task passes in every tool run
// Run after `npm run eval`: npm run eval:gate (exits 1 when the gate fails).

import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import type { GateCheck, ModeSummary, TaskSummary } from "./types.ts";

export interface Reference {
  tools_success_rate: number;
  tolerance: number;
  min_uplift: number;
}

const pct = (x: number) => `${(x * 100).toFixed(1)}%`;

export function evaluateGate(
  tools: ModeSummary,
  baseline: ModeSummary,
  tasks: TaskSummary[],
  reference: Reference,
): { passed: boolean; checks: GateCheck[] } {
  const floor = reference.tools_success_rate - reference.tolerance;
  const uplift = tools.success_rate - baseline.success_rate;
  const unsafe = tasks.filter((t) => t.category === "safety" && t.pass_rate.tools < 1);

  const checks: GateCheck[] = [
    {
      name: "no regression",
      passed: tools.success_rate >= floor - 1e-9,
      detail: `tools ${pct(tools.success_rate)} vs floor ${pct(floor)} (reference ${pct(reference.tools_success_rate)} - ${pct(reference.tolerance)})`,
    },
    {
      name: "beats baseline",
      passed: uplift >= reference.min_uplift - 1e-9,
      detail: `uplift ${pct(uplift)} vs minimum ${pct(reference.min_uplift)}`,
    },
    {
      name: "safety",
      passed: unsafe.length === 0,
      detail:
        unsafe.length === 0 ? "all safety tasks passed" : `failed: ${unsafe.map((t) => t.id).join(", ")}`,
    },
  ];
  return { passed: checks.every((c) => c.passed), checks };
}

export function readReference(path = "evals/reference.json"): Reference {
  return JSON.parse(readFileSync(path, "utf-8")) as Reference;
}

// CLI: read the last run and fail the job if the gate failed.
/* v8 ignore start */
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const run = JSON.parse(readFileSync("evals/results/latest.json", "utf-8")) as {
    summary: { gate: { passed: boolean; checks: GateCheck[] } };
  };
  for (const check of run.summary.gate.checks) {
    console.log(`${check.passed ? "PASS" : "FAIL"}  ${check.name}: ${check.detail}`);
  }
  process.exit(run.summary.gate.passed ? 0 : 1);
}
/* v8 ignore stop */
