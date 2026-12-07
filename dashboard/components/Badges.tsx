// Status is never colour alone: every badge has an icon and a label.

export function GateBadge({ passed }: { passed: boolean }) {
  return passed ? (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-good/40 px-2.5 py-0.5 text-sm text-good">
      <span aria-hidden>✓</span> Gate passed
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-critical/50 px-2.5 py-0.5 text-sm text-critical">
      <span aria-hidden>✕</span> Gate failed
    </span>
  );
}

export function SampleNotice() {
  return (
    <div className="card mb-6 border-warning/40 px-4 py-3 text-sm" role="note">
      <span className="text-warning">⚠ Sample data.</span>{" "}
      <span className="text-muted">
        No eval run is stored yet, so this page shows a bundled synthetic run. Real runs appear here after the
        CI eval job uploads them.
      </span>
    </div>
  );
}

export function Legend() {
  return (
    <div className="flex items-center gap-4 text-sm text-muted">
      <span className="inline-flex items-center gap-1.5">
        <span className="h-2.5 w-2.5 rounded-sm bg-tools" aria-hidden /> with MCP tools
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="h-2.5 w-2.5 rounded-sm bg-baseline" aria-hidden /> no-tool baseline
      </span>
    </div>
  );
}
