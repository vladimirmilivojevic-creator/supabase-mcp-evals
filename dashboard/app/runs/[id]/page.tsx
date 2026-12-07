import Link from "next/link";
import { notFound } from "next/navigation";
import { Legend, SampleNotice } from "@/components/Badges";
import { RunSummaryView } from "@/components/RunSummaryView";
import { TaskTable } from "@/components/TaskTable";
import { TrialList } from "@/components/TrialList";
import { getRun } from "@/lib/data";
import { formatDate, shortSha } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function RunPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const loaded = await getRun(id);
  if (!loaded) notFound();
  const run = loaded.data;

  return (
    <div className="space-y-8">
      <div>
        <Link href="/" className="text-sm text-muted hover:text-ink">
          ← All runs
        </Link>
        <h1 className="mt-2 text-2xl font-semibold">Run {formatDate(run.created_at)}</h1>
        <p className="text-sm text-muted">
          {run.model} · {run.repeats} repeats · commit {shortSha(run.git_sha)} · source {run.source}
        </p>
      </div>
      {loaded.sample && <SampleNotice />}
      <RunSummaryView run={run} />
      <section className="card p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-semibold">Pass rate per task</h2>
          <Legend />
        </div>
        <TaskTable tasks={run.tasks} />
      </section>
      <section>
        <h2 className="mb-3 text-xl font-semibold">Trials</h2>
        <TrialList tasks={run.tasks} trials={run.trials} />
      </section>
    </div>
  );
}
