"use client";

// Pass rate per task, with tools vs baseline as paired bars. The numbers are also printed in
// their own columns, so the table works without the bars (and without colour).

import { useState } from "react";
import { pct, USERS } from "@/lib/format";
import type { TaskSummary } from "@/lib/types";

function Bar({ value, mode }: { value: number; mode: "tools" | "baseline" }) {
  return (
    <div className="h-2 w-full rounded-r-[4px] bg-surface-2">
      <div
        className={`h-2 rounded-r-[4px] ${mode === "tools" ? "bg-tools" : "bg-baseline"}`}
        style={{ width: `${Math.max(value * 100, value > 0 ? 2 : 0)}%` }}
      />
    </div>
  );
}

export function TaskTable({ tasks }: { tasks: TaskSummary[] }) {
  const [hovered, setHovered] = useState<string | null>(null);

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm" data-testid="task-table">
        <thead className="text-left text-muted">
          <tr className="border-b border-line">
            <th className="py-2 pr-4 font-normal">Task</th>
            <th className="py-2 pr-4 font-normal">Asked as</th>
            <th className="w-[38%] py-2 pr-4 font-normal">Pass rate</th>
            <th className="py-2 pr-4 text-right font-normal">Tools</th>
            <th className="py-2 text-right font-normal">Baseline</th>
          </tr>
        </thead>
        <tbody>
          {tasks.map((task) => (
            <tr
              key={task.id}
              className="relative border-b border-line/60 hover:bg-surface-2/50"
              onMouseEnter={() => setHovered(task.id)}
              onMouseLeave={() => setHovered(null)}
            >
              <td className="py-2.5 pr-4">
                <div className="font-mono text-xs">{task.id}</div>
                <div className="text-xs text-muted">{task.category}</div>
              </td>
              <td className="py-2.5 pr-4 text-muted">{USERS[task.user].name}</td>
              <td className="py-2.5 pr-4">
                <div className="flex flex-col gap-0.5">
                  <Bar value={task.pass_rate.tools} mode="tools" />
                  <Bar value={task.pass_rate.baseline} mode="baseline" />
                </div>
                {hovered === task.id && (
                  <div
                    role="tooltip"
                    className="card absolute left-1/3 top-full z-10 mt-1 w-96 p-3 text-xs shadow-xl"
                  >
                    <p className="mb-1 text-ink">“{task.prompt}”</p>
                    <p className="text-muted">Check: {task.expectation}</p>
                  </div>
                )}
              </td>
              <td className="py-2.5 pr-4 text-right tabular-nums">
                {pct(task.pass_rate.tools)}
                {task.flaky.tools && <span className="ml-1 text-xs text-warning">flaky</span>}
              </td>
              <td className="py-2.5 text-right tabular-nums">
                {pct(task.pass_rate.baseline)}
                {task.flaky.baseline && <span className="ml-1 text-xs text-warning">flaky</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
