// The MCP server as a Next.js route: the same tools as the Supabase Edge Function
// (lib/shared is copied from supabase/functions/_shared), backed by Postgres over pg.
import { createMcpHandler } from "@modelcontextprotocol/server";
import { claimsFrom, Unauthorized } from "@/lib/server/auth";
import { createPgBackend } from "@/lib/server/pg-backend";
import { preflight, withCors } from "@/lib/shared/cors";
import { createServer } from "@/lib/shared/tools";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const mcp = createMcpHandler(async ({ requestInfo }) => {
  const claims = await claimsFrom(requestInfo?.headers.get("authorization"));
  return createServer(createPgBackend(claims));
});

async function handle(request: Request): Promise<Response> {
  try {
    // Reject a bad token before the MCP layer, with a plain 401 like the Edge Function's gateway.
    await claimsFrom(request.headers.get("authorization"));
  } catch (error) {
    if (error instanceof Unauthorized) {
      return withCors(Response.json({ error: error.message }, { status: 401 }));
    }
    throw error;
  }
  return withCors(await mcp.fetch(request));
}

export const GET = handle;
export const POST = handle;
export const DELETE = handle;
export const OPTIONS = (request: Request) => preflight(request);
