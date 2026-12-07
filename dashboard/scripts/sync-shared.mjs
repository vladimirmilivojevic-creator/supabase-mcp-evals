// Copies the MCP server definition from the Edge Function into the dashboard (runs after npm install),
// so the Vercel route serves exactly the same tools. Edit the originals in supabase/functions/_shared.

import { copyFileSync, mkdirSync } from "node:fs";

const from = new URL("../../supabase/functions/_shared/", import.meta.url);
const to = new URL("../lib/shared/", import.meta.url);

mkdirSync(to, { recursive: true });
for (const file of ["tools.ts", "sql-guard.ts", "cors.ts"]) {
  copyFileSync(new URL(file, from), new URL(file, to));
}
console.log("sync-shared: copied MCP tools from supabase/functions/_shared");
