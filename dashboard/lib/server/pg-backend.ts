import "server-only";
import type { DocHit, McpBackend, QueryResult, TableInfo } from "@/lib/shared/tools";
import { queryAsCaller, type Claims } from "./db";
import { embed } from "./embed";

// The same SQL functions the Edge Function calls through PostgREST, called directly with pg.
export function createPgBackend(claims: Claims | null): McpBackend {
  return {
    async listTables() {
      return queryAsCaller<TableInfo[]>(claims, "select * from public.mcp_list_tables()", []);
    },

    async safeQuery(sql, maxRows) {
      const rows = await queryAsCaller<{ result: QueryResult }[]>(
        claims,
        "select public.mcp_safe_query($1, $2) as result",
        [sql, maxRows],
      );
      return rows[0].result;
    },

    async searchDocs(question, limit) {
      const vector = `[${(await embed(question)).join(",")}]`;
      const hits = await queryAsCaller<DocHit[]>(
        claims,
        `select page_title, section, url, content, round(similarity::numeric, 3)::float as similarity
         from public.match_doc_chunks($1::extensions.vector, $2)`,
        [vector, limit],
      );
      return hits;
    },
  };
}
