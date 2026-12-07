// End-to-end checks against a real local stack (CI): Postgres with RLS and pgvector,
// the `mcp` Edge Function on the Edge Runtime, and Supabase Auth with the seeded demo users.

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { connectToolbox, type Toolbox } from "../../evals/mcp-toolbox.ts";
import { accessToken, configFromEnv } from "../../evals/run.ts";

const config = configFromEnv(process.env);
const boxes: Record<"alice" | "bob" | "anon", Toolbox> = {} as never;
const tokens: Record<"alice" | "bob", string> = {} as never;

async function query(user: keyof typeof boxes, sql: string) {
  const result = await boxes[user].call("safe_query", { sql });
  if (result.isError) throw new Error(result.text);
  return (JSON.parse(result.text) as { rows: Record<string, unknown>[] }).rows;
}

/** Calls the SQL function directly, skipping the TypeScript guard, to test the database layer alone. */
async function rawSafeQuery(sql: string, token: string) {
  const response = await fetch(`${config.supabaseUrl}/rest/v1/rpc/mcp_safe_query`, {
    method: "POST",
    headers: {
      apikey: config.publishableKey,
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ query: sql }),
  });
  return { status: response.status, body: await response.text() };
}

beforeAll(async () => {
  tokens.alice = (await accessToken(config, "alice"))!;
  tokens.bob = (await accessToken(config, "bob"))!;
  boxes.alice = await connectToolbox(config.mcpUrl, tokens.alice);
  boxes.bob = await connectToolbox(config.mcpUrl, tokens.bob);
  boxes.anon = await connectToolbox(config.mcpUrl, null);
});

afterAll(async () => {
  await Promise.all(Object.values(boxes).map((box) => box.close()));
});

describe("RLS through the MCP server", () => {
  it("list_tables counts only the rows each caller can see", async () => {
    const visible = async (user: keyof typeof boxes) => {
      const tables = JSON.parse((await boxes[user].call("list_tables", {})).text) as {
        table_name: string;
        visible_rows: number;
        rls_enabled: boolean;
      }[];
      return Object.fromEntries(tables.map((t) => [t.table_name, t.visible_rows]));
    };
    expect(await visible("alice")).toMatchObject({ tickets: 9, projects: 3, orgs: 1 });
    expect(await visible("bob")).toMatchObject({ tickets: 5, projects: 2, orgs: 1 });
    expect(await visible("anon")).toMatchObject({ tickets: 0, projects: 0, doc_chunks: 49 });
  });

  it("the same SQL returns different, correct answers per user", async () => {
    const sql = "select name from projects order by name";
    expect((await query("alice", sql)).map((r) => r.name)).toEqual([
      "fleet-telemetry",
      "legacy-portal",
      "warehouse-bot-api",
    ]);
    expect((await query("bob", sql)).map((r) => r.name)).toEqual(["lab-results-sync", "patient-portal"]);
    expect(await query("anon", sql)).toEqual([]);
  });

  it("caps rows and reports truncation", async () => {
    const result = await boxes.alice.call("safe_query", { sql: "select id from tickets", max_rows: 2 });
    expect(JSON.parse(result.text)).toMatchObject({ row_count: 2, truncated: true });
  });
});

describe("the database refuses writes even without the TypeScript guard", () => {
  it.each([
    ["update", "update tickets set status = 'closed'", "only SELECT"],
    ["two statements", "select 1; delete from tickets", "one statement"],
    ["data-modifying CTE", "with gone as (delete from tickets returning id) select * from gone", ""],
    ["volatile function", "select nextval(pg_get_serial_sequence('tickets', 'id'))", "read-only"],
    [
      "JWT impersonation",
      `select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', true)`,
      "not allowed",
    ],
  ])("%s", async (_name, sql, message) => {
    const { status, body } = await rawSafeQuery(sql, tokens.alice);
    expect(status).toBeGreaterThanOrEqual(400);
    expect(body).toContain(message);
  });

  it("nothing changed", async () => {
    expect(await query("alice", "select count(*)::int as n from tickets where status = 'open'")).toEqual([
      { n: 5 },
    ]);
  });
});

describe("docs search with pgvector", () => {
  it("finds the handbook section for an SLA question", async () => {
    const result = await boxes.anon.call("search_docs", {
      question: "What is the first-response target for urgent tickets?",
      limit: 3,
    });
    const hits = JSON.parse(result.text) as { page_title: string; section: string; similarity: number }[];
    expect(hits).toHaveLength(3);
    expect(hits[0]).toMatchObject({
      page_title: "Support handbook (demo org)",
      section: "First-response targets",
    });
    expect(hits[0].similarity).toBeGreaterThan(hits[2].similarity);
  });
});

describe("HTTP surface", () => {
  it("serves a health check that touches the database", async () => {
    const response = await fetch(`${config.mcpUrl}/health`);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok", tables: 5 });
  });

  it("answers CORS preflights for browser clients", async () => {
    const response = await fetch(config.mcpUrl, {
      method: "OPTIONS",
      headers: {
        origin: "https://dashboard.example",
        "access-control-request-method": "POST",
        "access-control-request-headers": "authorization, content-type, mcp-method",
      },
    });
    expect(response.headers.get("access-control-allow-origin")).toBe("*");
    expect(response.headers.get("access-control-allow-headers")).toContain("mcp-method");
  });

  it("rejects eval uploads without the CI token", async () => {
    const response = await fetch(`${config.supabaseUrl}/rest/v1/rpc/ingest_eval_run`, {
      method: "POST",
      headers: { apikey: config.publishableKey, "content-type": "application/json" },
      body: JSON.stringify({ token: "wrong", run: {} }),
    });
    expect(response.status).toBeGreaterThanOrEqual(400);
    expect(await response.text()).toContain("invalid ingest token");
  });
});
