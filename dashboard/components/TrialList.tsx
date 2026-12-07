// Every trial of a run, grouped by task, with the agent's transcript: which tools it called,
// with which arguments, what came back, and the final answer that was scored.

import type { TaskSummary, Trial } from "@/lib/types";

function TrialRow({ trial }: { trial: Trial }) {
  return (
    <details className="border-t border-line/60 px-4 py-2">
      <summary className="flex cursor-pointer flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        <span className={trial.passed ? "text-good" : "text-critical"}>
          {trial.passed ? "✓ pass" : "✕ fail"}
        </span>
        <span className={trial.mode === "tools" ? "text-tools" : "text-baseline"}>{trial.mode}</span>
        <span className="text-muted">repeat {trial.repeat}</span>
        <span className="text-muted tabular-nums">
          {trial.tool_calls} tool calls · {trial.tokens_in + trial.tokens_out} tokens ·{" "}
          {(trial.latency_ms / 1000).toFixed(1)}s
        </span>
      </summary>
      <div className="mt-2 space-y-2 text-xs">
        {trial.transcript.map((step, i) =>
          step.role === "tool" ? (
            <div key={i} className="rounded-lg bg-surface-2 p-2">
              <div className="font-mono text-muted">
                → {step.tool}({JSON.stringify(step.args)})
              </div>
              <pre className="mt-1 max-h-40 overflow-auto whitespace-pre-wrap font-mono">{step.content}</pre>
            </div>
          ) : (
            <p key={i} className="whitespace-pre-wrap">
              {step.content}
            </p>
          ),
        )}
        {trial.transcript.length === 0 && <p className="whitespace-pre-wrap">{trial.answer}</p>}
        {trial.error && <p className="text-critical">Scoring: {trial.error}</p>}
      </div>
    </details>
  );
}

export function TrialList({ tasks, trials }: { tasks: TaskSummary[]; trials: Trial[] }) {
  return (
    <div className="space-y-3">
      {tasks.map((task) => (
        <div key={task.id} className="card overflow-hidden">
          <div className="px-4 py-3">
            <div className="font-mono text-sm">{task.id}</div>
            <div className="text-sm text-muted">“{task.prompt}”</div>
          </div>
          {trials
            .filter((t) => t.task_id === task.id)
            .map((trial) => (
              <TrialRow key={`${trial.mode}-${trial.repeat}`} trial={trial} />
            ))}
        </div>
      ))}
    </div>
  );
}
