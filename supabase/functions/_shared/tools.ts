// The MCP server definition, shared by the Edge Function (Deno) and the tests (Node).
// It knows nothing about Supabase: all data access goes through the McpBackend interface.

import { McpServer } from "@modelcontextprotocol/server";
import * as z from "zod";
import { checkReadOnlySql, clampMaxRows, MAX_ROWS_LIMIT } from "./sql-guard.ts";

export interface TableInfo {
  table_name: string;
  description: string | null;
  rls_enabled: boolean;
  policy_count: number;
  visible_rows: number | null;
  columns: { name: string; type: string }[];
}

export interface QueryResult {
  rows: Record<string, unknown>[];
  row_count: number;
  truncated: boolean;
}

export interface DocHit {
  page_title: string;
  section: string;
  url: string;
  content: string;
  similarity: number;
}

export interface McpBackend {
  listTables(): Promise<TableInfo[]>;
  safeQuery(sql: string, maxRows: number): Promise<QueryResult>;
  searchDocs(question: string, limit: number): Promise<DocHit[]>;
}

export const SERVER_INSTRUCTIONS =
  "Read-only access to a Supabase project. Every call runs as the caller, so Row Level Security " +
  "already limits rows to the caller's organisation: never filter by user or organisation yourself. " +
  "Call list_tables first and use only the table and column names it returns. Use search_docs for " +
  "questions about Supabase features or the support handbook. You cannot change data.";

// Appended to SQL errors an agent can fix by looking at the schema.
const SCHEMA_HINT = "Call list_tables to see the tables and columns you can query.";

type ToolResult = { content: { type: "text"; text: string }[]; isError?: boolean };

function ok(data: unknown): ToolResult {
  return { content: [{ type: "text", text: JSON.stringify(data) }] };
}

// Errors go back to the agent as tool results, so it can read the message and try again.
function fail(message: string): ToolResult {
  return { content: [{ type: "text", text: `Error: ${message}` }], isError: true };
}

async function attempt(run: () => Promise<unknown>): Promise<ToolResult> {
  try {
    return ok(await run());
  } catch (error) {
    return fail(error instanceof Error ? error.message : String(error));
  }
}

export function createServer(backend: McpBackend): McpServer {
  const server = new McpServer(
    { name: "supabase-mcp-evals", version: "1.0.0" },
    { instructions: SERVER_INSTRUCTIONS },
  );

  server.registerTool(
    "list_tables",
    {
      title: "List tables",
      description:
        "List tables in the public schema with their columns, whether Row Level Security is enabled, " +
        "the number of policies and how many rows you (the caller) can see.",
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    () => attempt(() => backend.listTables()),
  );

  server.registerTool(
    "safe_query",
    {
      title: "Safe read-only SQL query",
      description:
        "Run one read-only Postgres SELECT (or WITH ... SELECT) as the caller and get rows as JSON. " +
        "Use the table and column names from list_tables. Row Level Security already scopes rows to " +
        "the caller. Writes, DDL and multiple statements are rejected.",
      inputSchema: z.object({
        sql: z.string().describe("A single SELECT statement, e.g. select count(*) from tickets"),
        max_rows: z
          .number()
          .int()
          .optional()
          .describe(`Maximum rows to return (default 50, at most ${MAX_ROWS_LIMIT})`),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    ({ sql, max_rows }) => {
      const guard = checkReadOnlySql(sql);
      if (!guard.ok) return Promise.resolve(fail(guard.reason));
      return attempt(() => backend.safeQuery(guard.sql, clampMaxRows(max_rows))).then((result) =>
        result.isError && /does not exist/.test(result.content[0].text)
          ? fail(`${result.content[0].text.replace(/^Error: /, "")}. ${SCHEMA_HINT}`)
          : result,
      );
    },
  );

  server.registerTool(
    "search_docs",
    {
      title: "Search documentation",
      description:
        "Semantic search over the project documentation (Supabase guides on RLS, API keys, Edge " +
        "Functions, pgvector, auth, migrations, this MCP server, and the support handbook with SLAs). " +
        "Returns the most relevant sections with their source URL.",
      inputSchema: z.object({
        question: z.string().min(3).describe("What you want to know, in plain language"),
        limit: z.number().int().min(1).max(10).optional().describe("Number of sections (default 5)"),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    ({ question, limit }) => attempt(() => backend.searchDocs(question, limit ?? 5)),
  );

  return server;
}
