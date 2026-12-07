"use client";

// Success rate per run over time, tools vs baseline. One y-axis (0-100%), 2px lines,
// a crosshair with a tooltip on hover, and direct labels at the newest point.

import { useState } from "react";
import { formatDate, pct, shortSha } from "@/lib/format";
import type { RunListItem } from "@/lib/types";

const W = 1040;
const H = 240;
const PAD = { top: 16, right: 110, bottom: 28, left: 40 };

export function HistoryChart({ runs }: { runs: RunListItem[] }) {
  const [active, setActive] = useState<number | null>(null);
  const ordered = [...runs].reverse(); // oldest first
  const n = ordered.length;
  const x = (i: number) =>
    PAD.left + (n === 1 ? (W - PAD.left - PAD.right) / 2 : (i * (W - PAD.left - PAD.right)) / (n - 1));
  const y = (v: number) => PAD.top + (1 - v) * (H - PAD.top - PAD.bottom);
  const line = (key: "tools" | "baseline") =>
    ordered.map((r, i) => `${i === 0 ? "M" : "L"}${x(i)},${y(r.summary[key].success_rate)}`).join(" ");
  const last = ordered[n - 1];

  function onMove(event: React.MouseEvent<SVGRectElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    const px = ((event.clientX - box.left) / box.width) * W;
    let nearest = 0;
    ordered.forEach((_, i) => {
      if (Math.abs(x(i) - px) < Math.abs(x(nearest) - px)) nearest = i;
    });
    setActive(nearest);
  }

  const hovered = active === null ? null : ordered[active];

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Success rate per run">
        {[0, 0.25, 0.5, 0.75, 1].map((v) => (
          <g key={v}>
            <line
              x1={PAD.left}
              x2={W - PAD.right}
              y1={y(v)}
              y2={y(v)}
              stroke="var(--border)"
              strokeWidth={1}
            />
            <text x={PAD.left - 8} y={y(v) + 4} textAnchor="end" fontSize={11} fill="var(--text-secondary)">
              {pct(v)}
            </text>
          </g>
        ))}
        {hovered && active !== null && (
          <line
            x1={x(active)}
            x2={x(active)}
            y1={PAD.top}
            y2={H - PAD.bottom}
            stroke="var(--text-secondary)"
            strokeDasharray="3 3"
          />
        )}
        {(["baseline", "tools"] as const).map((key) => (
          <g key={key}>
            <path d={line(key)} fill="none" stroke={`var(--series-${key})`} strokeWidth={2} />
            {ordered.map((r, i) => (
              <circle
                key={r.id}
                cx={x(i)}
                cy={y(r.summary[key].success_rate)}
                r={4}
                fill={`var(--series-${key})`}
                stroke="var(--surface-1)"
                strokeWidth={2}
              />
            ))}
            <text
              x={x(n - 1) + 10}
              y={y(last.summary[key].success_rate) + 4}
              fontSize={12}
              fill="var(--text-primary)"
            >
              {key === "tools" ? "tools" : "baseline"} {pct(last.summary[key].success_rate)}
            </text>
          </g>
        ))}
        <rect
          x={PAD.left}
          y={PAD.top}
          width={W - PAD.left - PAD.right}
          height={H - PAD.top - PAD.bottom}
          fill="transparent"
          onMouseMove={onMove}
          onMouseLeave={() => setActive(null)}
        />
        <text x={PAD.left} y={H - 6} fontSize={11} fill="var(--text-secondary)">
          oldest
        </text>
        <text x={W - PAD.right} y={H - 6} fontSize={11} textAnchor="end" fill="var(--text-secondary)">
          newest
        </text>
      </svg>
      {hovered && (
        <div role="tooltip" className="card pointer-events-none absolute right-2 top-2 p-3 text-xs">
          <div className="mb-1 text-muted">
            {formatDate(hovered.created_at)} · {shortSha(hovered.git_sha)}
          </div>
          <div>tools {pct(hovered.summary.tools.success_rate)}</div>
          <div>baseline {pct(hovered.summary.baseline.success_rate)}</div>
          <div className="text-muted">uplift {pct(hovered.summary.uplift)}</div>
        </div>
      )}
    </div>
  );
}
