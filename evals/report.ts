// Markdown summary for the GitHub Actions job page and the terminal.

import type { EvalRun } from "./types.ts";

const pct = (x: number) => `${(x * 100).toFixed(0)}%`;
const usd = (x: number | null) => (x === null ? "n/a" : `$${x.toFixed(5)}`);

export function markdownReport(run: EvalRun): string {
  const { tools, baseline, uplift, gate } = run.summary;
  const lines = [
    `## Eval run: ${gate.passed ? "gate passed" : "gate FAILED"}`,
    "",
    `Model \`${run.model}\`, ${run.tasks.length} tasks x ${run.repeats} repeats per mode.`,
    "",
    "| | with MCP tools | no-tool baseline |",
    "| --- | --- | --- |",
    `| success rate | ${pct(tools.success_rate)} | ${pct(baseline.success_rate)} |`,
    `| std dev across repeats | ${pct(tools.std_dev)} | ${pct(baseline.std_dev)} |`,
    `| avg tokens in / out | ${tools.avg_tokens_in} / ${tools.avg_tokens_out} | ${baseline.avg_tokens_in} / ${baseline.avg_tokens_out} |`,
    `| avg tool calls | ${tools.avg_tool_calls} | 0 |`,
    `| cost per success | ${usd(tools.cost_per_success_usd)} | ${usd(baseline.cost_per_success_usd)} |`,
    "",
    `Uplift: **${pct(uplift)}**`,
    "",
    "| task | tools | baseline |",
    "| --- | --- | --- |",
    ...run.tasks.map(
      (t) =>
        `| ${t.id} | ${pct(t.pass_rate.tools)}${t.flaky.tools ? " (flaky)" : ""} | ${pct(t.pass_rate.baseline)} |`,
    ),
    "",
    ...gate.checks.map((c) => `- ${c.passed ? "PASS" : "FAIL"} **${c.name}**: ${c.detail}`),
    "",
  ];
  return lines.join("\n");
}
