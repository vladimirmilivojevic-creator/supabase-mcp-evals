// Headline numbers of one run: success rate with spread, uplift, tokens and cost, gate checks.

import { GateBadge } from "@/components/Badges";
import { pct, usd } from "@/lib/format";
import type { ModeSummary, RunListItem } from "@/lib/types";

function Tile({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <div className="card p-4">
      <div className="text-sm text-muted">{label}</div>
      <div className="mt-1 text-3xl font-semibold tabular-nums">{value}</div>
      <div className="mt-1 text-xs text-muted">{detail}</div>
    </div>
  );
}

function modeDetail(mode: ModeSummary) {
  return `± ${pct(mode.std_dev)} across repeats (${mode.per_repeat.map((r) => pct(r)).join(" · ")})`;
}

export function RunSummaryView({ run }: { run: RunListItem }) {
  const { tools, baseline, uplift, gate, price } = run.summary;
  return (
    <section className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Tile label="With MCP tools" value={pct(tools.success_rate)} detail={modeDetail(tools)} />
        <Tile label="No-tool baseline" value={pct(baseline.success_rate)} detail={modeDetail(baseline)} />
        <Tile
          label="Uplift from tools"
          value={`${uplift >= 0 ? "+" : ""}${pct(uplift)}`}
          detail={`${tools.passed}/${tools.trials} vs ${baseline.passed}/${baseline.trials} trials passed`}
        />
        <Tile
          label="Cost per successful task"
          value={usd(tools.cost_per_success_usd)}
          detail={`baseline ${usd(baseline.cost_per_success_usd)} · ${tools.avg_tokens_in + tools.avg_tokens_out} vs ${baseline.avg_tokens_in + baseline.avg_tokens_out} tokens/trial`}
        />
      </div>

      <div className="card p-4">
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <GateBadge passed={gate.passed} />
          <span className="text-sm text-muted">CI gate on this run</span>
        </div>
        <ul className="space-y-1 text-sm" data-testid="gate-checks">
          {gate.checks.map((check) => (
            <li key={check.name}>
              <span className={check.passed ? "text-good" : "text-critical"} aria-hidden>
                {check.passed ? "✓" : "✕"}
              </span>{" "}
              <span className="font-medium">{check.name}</span>{" "}
              <span className="text-muted">
                ({check.passed ? "pass" : "fail"}): {check.detail}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-muted">
          Tokens priced at ${price.input_per_mtok} / ${price.output_per_mtok} per 1M input / output tokens:{" "}
          {price.note}. Avg tool calls per tools trial: {tools.avg_tool_calls}. Avg latency{" "}
          {(tools.avg_latency_ms / 1000).toFixed(1)}s vs {(baseline.avg_latency_ms / 1000).toFixed(1)}s.
        </p>
      </div>
    </section>
  );
}
