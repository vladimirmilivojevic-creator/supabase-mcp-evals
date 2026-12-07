// Supabase Edge Function: the MCP server over Streamable HTTP.
// Stateless: createMcpHandler builds a fresh server per request, bound to that request's caller.

import { createMcpHandler } from "@modelcontextprotocol/server";
import { preflight, withCors } from "../_shared/cors.ts";
import { createSupabaseBackend } from "../_shared/supabase-backend.ts";
import { createServer } from "../_shared/tools.ts";

// The Edge Runtime provides this global; only the part used here is declared.
declare const Supabase: {
  ai: {
    Session: new (model: string) => {
      run(input: string, options: { mean_pool: boolean; normalize: boolean }): Promise<unknown>;
    };
  };
};

// Built-in model of the Edge Runtime: 384-dimensional embeddings, no API key needed.
const embedder = new Supabase.ai.Session("gte-small");

async function embed(text: string): Promise<number[]> {
  const vector = await embedder.run(text, { mean_pool: true, normalize: true });
  return Array.from(vector as number[]);
}

function publishableKey(): string {
  const keys = Deno.env.get("SUPABASE_PUBLISHABLE_KEYS");
  if (keys) {
    const parsed = JSON.parse(keys) as Record<string, string>;
    const key = parsed.default ?? Object.values(parsed)[0];
    if (key) return key;
  }
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  if (anonKey) return anonKey;
  throw new Error("No publishable key in the function environment");
}

function backendFor(request: Request | undefined) {
  return createSupabaseBackend({
    url: Deno.env.get("SUPABASE_URL")!,
    publishableKey: publishableKey(),
    authorization: request?.headers.get("authorization"),
    embed,
  });
}

const mcp = createMcpHandler(({ requestInfo }) => createServer(backendFor(requestInfo)));

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return preflight(request);

  // Health check for uptime pings. It touches the database (as anon), which also keeps a
  // free-plan project from being paused for inactivity.
  if (request.method === "GET" && new URL(request.url).pathname.endsWith("/health")) {
    try {
      const tables = await backendFor(undefined).listTables();
      return withCors(Response.json({ status: "ok", tables: tables.length }));
    } catch (error) {
      return withCors(Response.json({ status: "error", message: String(error) }, { status: 503 }));
    }
  }

  return withCors(await mcp.fetch(request));
});
