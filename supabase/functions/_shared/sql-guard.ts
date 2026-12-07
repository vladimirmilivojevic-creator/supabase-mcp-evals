// Fast, friendly pre-check for safe_query. The database function public.mcp_safe_query
// enforces the same rules (plus a read-only transaction), so this is not the security boundary:
// it gives the agent a clear error message without a round trip.

export type GuardResult = { ok: true; sql: string } | { ok: false; reason: string };

const BLOCKED_FUNCTIONS =
  /(set_config|query_to_xml|cursor_to_xml|dblink|lo_import|lo_export|pg_read_|pg_ls_dir)/i;

export const MAX_ROWS_LIMIT = 200;
export const DEFAULT_MAX_ROWS = 50;

export function checkReadOnlySql(input: string): GuardResult {
  const sql = input.trim().replace(/;\s*$/, "");

  if (sql === "") {
    return { ok: false, reason: "query is empty" };
  }
  if (sql.includes(";")) {
    return { ok: false, reason: "only one statement is allowed" };
  }
  if (!/^(select|with)\s/i.test(sql)) {
    return { ok: false, reason: "only SELECT queries are allowed (the server is read-only)" };
  }
  if (BLOCKED_FUNCTIONS.test(sql)) {
    return { ok: false, reason: "this function is not allowed in safe_query" };
  }
  return { ok: true, sql };
}

export function clampMaxRows(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value)) return DEFAULT_MAX_ROWS;
  return Math.min(Math.max(Math.trunc(value), 1), MAX_ROWS_LIMIT);
}
