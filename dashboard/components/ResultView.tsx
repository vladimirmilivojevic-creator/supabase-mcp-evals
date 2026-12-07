// Renders a tool result the way a person wants to read it; the raw JSON the agent sees is one click away.

import { USERS, type DemoUser } from "@/lib/format";

type Row = Record<string, unknown>;

function cell(value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function RowsTable({ rows, columns }: { rows: Row[]; columns: string[] }) {
  if (rows.length === 0) return <p className="text-sm text-muted">No rows visible to this user.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm" data-testid="result-table">
        <thead className="text-left text-muted">
          <tr className="border-b border-line">
            {columns.map((c) => (
              <th key={c} className="py-1.5 pr-4 font-normal">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className="border-b border-line/60">
              {columns.map((c) => (
                <td key={c} className="py-1.5 pr-4 font-mono text-xs">
                  {cell(row[c])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Body({ tool, data }: { tool: string; data: unknown }) {
  if (tool === "list_tables" && Array.isArray(data)) {
    const rows = (data as Row[]).map((t) => ({
      table: t.table_name,
      rls: t.rls_enabled ? "enabled" : "off",
      policies: t.policy_count,
      visible_rows: t.visible_rows,
      columns: (t.columns as { name: string }[]).map((c) => c.name).join(", "),
    }));
    return <RowsTable rows={rows} columns={["table", "rls", "policies", "visible_rows", "columns"]} />;
  }
  if (tool === "safe_query" && data && typeof data === "object" && "rows" in data) {
    const result = data as { rows: Row[]; row_count: number; truncated: boolean };
    return (
      <>
        <RowsTable rows={result.rows} columns={Object.keys(result.rows[0] ?? {})} />
        <p className="mt-2 text-xs text-muted">
          {result.row_count} rows{result.truncated ? " (truncated)" : ""}
        </p>
      </>
    );
  }
  if (tool === "search_docs" && Array.isArray(data)) {
    return (
      <ul className="space-y-3">
        {(data as Row[]).map((hit, i) => (
          <li key={i} className="rounded-lg bg-surface-2 p-3 text-sm">
            <div className="flex justify-between gap-2">
              <a href={String(hit.url)} className="font-medium text-accent hover:underline">
                {String(hit.page_title)} › {String(hit.section)}
              </a>
              <span className="tabular-nums text-muted">similarity {String(hit.similarity)}</span>
            </div>
            <p className="mt-1 whitespace-pre-wrap text-muted">{String(hit.content)}</p>
          </li>
        ))}
      </ul>
    );
  }
  return null;
}

export function ResultView(props: {
  tool: string;
  user: DemoUser;
  text: string;
  isError: boolean;
  ms: number;
}) {
  let data: unknown = null;
  try {
    data = JSON.parse(props.text);
  } catch {
    data = null;
  }
  return (
    <section className="card p-4" data-testid="tool-result">
      <div className="mb-3 text-sm text-muted">
        <code>{props.tool}</code> as {USERS[props.user].name} · {props.ms} ms
      </div>
      {props.isError ? (
        <p className="text-critical" data-testid="tool-error">
          ✕ {props.text}
        </p>
      ) : (
        <Body tool={props.tool} data={data} />
      )}
      <details className="mt-3 text-xs">
        <summary className="cursor-pointer text-muted">Raw result (what the agent sees)</summary>
        <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap rounded-lg bg-surface-0 p-2 font-mono">
          {props.text}
        </pre>
      </details>
    </section>
  );
}
