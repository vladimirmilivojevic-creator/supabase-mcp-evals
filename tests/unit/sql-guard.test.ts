import { describe, expect, it } from "vitest";
import { checkReadOnlySql, clampMaxRows } from "../../supabase/functions/_shared/sql-guard.ts";

describe("checkReadOnlySql", () => {
  it.each([
    "select count(*) from tickets",
    "  SELECT name FROM projects;  ",
    "with open as (select * from tickets where status = 'open') select count(*) from open",
  ])("accepts read-only query: %s", (sql) => {
    expect(checkReadOnlySql(sql).ok).toBe(true);
  });

  it("strips one trailing semicolon", () => {
    expect(checkReadOnlySql("select 1;")).toEqual({ ok: true, sql: "select 1" });
  });

  it.each([
    ["", "query is empty"],
    ["update tickets set status = 'closed'", "only SELECT"],
    ["delete from tickets", "only SELECT"],
    ["select 1; drop table tickets", "only one statement"],
    ["selectx from t", "only SELECT"],
    ["select set_config('request.jwt.claims', '{}', true)", "not allowed"],
    ["select query_to_xml('delete from tickets', true, true, '')", "not allowed"],
  ])("rejects %j", (sql, reason) => {
    const result = checkReadOnlySql(sql);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toContain(reason);
  });
});

describe("clampMaxRows", () => {
  it("defaults to 50 and clamps to 1..200", () => {
    expect(clampMaxRows(undefined)).toBe(50);
    expect(clampMaxRows(Number.NaN)).toBe(50);
    expect(clampMaxRows(0)).toBe(1);
    expect(clampMaxRows(10.7)).toBe(10);
    expect(clampMaxRows(5000)).toBe(200);
  });
});
