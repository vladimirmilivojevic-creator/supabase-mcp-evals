// McpBackend backed by Supabase. It never holds the secret key: the client is built from the
// publishable key plus the caller's JWT, so Postgres runs every query as anon or as that user.

import { createClient } from "@supabase/supabase-js";
import type { DocHit, McpBackend, QueryResult, TableInfo } from "./tools.ts";

export interface SupabaseBackendOptions {
  url: string;
  publishableKey: string;
  /** The caller's Authorization header, forwarded only if it carries a JWT. */
  authorization?: string | null;
  embed: (text: string) => Promise<number[]>;
  /** Injected in tests. */
  fetch?: typeof fetch;
}

export function bearerJwt(authorization: string | null | undefined): string | null {
  const match = /^Bearer\s+(\S+)$/i.exec(authorization ?? "");
  if (!match) return null;
  const token = match[1];
  // API keys (sb_publishable_...) are not JWTs; only real user tokens change the role.
  return token.split(".").length === 3 ? token : null;
}

export function createSupabaseBackend(options: SupabaseBackendOptions): McpBackend {
  const jwt = bearerJwt(options.authorization);
  const supabase = createClient(options.url, options.publishableKey, {
    global: {
      headers: jwt ? { Authorization: `Bearer ${jwt}` } : {},
      ...(options.fetch ? { fetch: options.fetch } : {}),
    },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
    const { data, error } = await supabase.rpc(fn, args);
    if (error) throw new Error(error.message);
    return data as T;
  }

  return {
    listTables: () => rpc<TableInfo[]>("mcp_list_tables"),

    safeQuery: (sql, maxRows) => rpc<QueryResult>("mcp_safe_query", { query: sql, max_rows: maxRows }),

    async searchDocs(question, limit) {
      const embedding = await options.embed(question);
      const hits = await rpc<(DocHit & { id: number; page_slug: string })[]>("match_doc_chunks", {
        query_embedding: embedding,
        match_count: limit,
      });
      return hits.map(({ page_title, section, url, content, similarity }) => ({
        page_title,
        section,
        url,
        content,
        similarity: Math.round(similarity * 1000) / 1000,
      }));
    },
  };
}
