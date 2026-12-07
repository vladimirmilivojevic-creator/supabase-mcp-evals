import Link from "next/link";
import { Legend, SampleNotice } from "@/components/Badges";
import { HistoryChart } from "@/components/HistoryChart";
import { RunSummaryView } from "@/components/RunSummaryView";
import { getRun, getRuns } from "@/lib/data";
import { formatDate, pct, shortSha } from "@/lib/format";
import { TaskTable } from "@/components/TaskTable";

export const dynamic = "force-dynamic";

export default async function Home() {
  const runs = await getRuns();
  const latest = runs.data[0];
  const detail = await getRun(latest.id);

  return (
    <div className="space-y-8">
      <section>
        <h1 className="text-3xl font-semibold">Does the MCP server make agents better?</h1>
        <p className="mt-2 max-w-3xl text-muted">
          An agent answers the same task suite twice: once with this project&apos;s read-only, RLS-aware MCP
          tools and once with no tools. In CI the tools run on Supabase Edge Functions. Every task repeats to
          measure variance, every model call is counted in tokens, and CI fails if the tools regress.{" "}
          <Link href="/playground" className="text-accent hover:underline">
            Try the tools yourself →
          </Link>
        </p>
      </section>

      {runs.sample && <SampleNotice />}

      <section>
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-xl font-semibold">Latest run</h2>
          <span className="text-sm text-muted">
            {formatDate(latest.created_at)} · {latest.model} · {latest.repeats} repeats ·{" "}
            <Link href={`/runs/${latest.id}`} className="text-accent hover:underline">
              transcripts →
            </Link>
          </span>
        </div>
        <RunSummaryView run={latest} />
      </section>

      {detail && (
        <section className="card p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-semibold">Pass rate per task</h2>
            <Legend />
          </div>
          <TaskTable tasks={detail.data.tasks} />
        </section>
      )}

      <section className="card p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-semibold">History</h2>
          <Legend />
        </div>
        <HistoryChart runs={runs.data} />
        <table className="mt-4 w-full text-sm" data-testid="runs-table">
          <thead className="text-left text-muted">
            <tr className="border-b border-line">
              <th className="py-2 font-normal">Run</th>
              <th className="py-2 font-normal">Commit</th>
              <th className="py-2 text-right font-normal">Tools</th>
              <th className="py-2 text-right font-normal">Baseline</th>
              <th className="py-2 text-right font-normal">Gate</th>
            </tr>
          </thead>
          <tbody>
            {runs.data.map((run) => (
              <tr key={run.id} className="border-b border-line/60">
                <td className="py-2">
                  <Link href={`/runs/${run.id}`} className="text-accent hover:underline">
                    {formatDate(run.created_at)}
                  </Link>
                </td>
                <td className="py-2 font-mono text-xs text-muted">
                  {shortSha(run.git_sha)} {run.git_ref ?? ""}
                </td>
                <td className="py-2 text-right tabular-nums">{pct(run.summary.tools.success_rate)}</td>
                <td className="py-2 text-right tabular-nums">{pct(run.summary.baseline.success_rate)}</td>
                <td className="py-2 text-right">{run.summary.gate.passed ? "✓ pass" : "✕ fail"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
