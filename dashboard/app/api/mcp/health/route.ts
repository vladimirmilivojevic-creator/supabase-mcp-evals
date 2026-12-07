import { hasDatabase } from "@/lib/server/db";
import { createPgBackend } from "@/lib/server/pg-backend";
import { withCors } from "@/lib/shared/cors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Same contract as the Edge Function's /health: lists tables as the anonymous caller.
export async function GET(): Promise<Response> {
  if (!hasDatabase()) return withCors(Response.json({ status: "unconfigured" }, { status: 503 }));
  try {
    const tables = await createPgBackend(null).listTables();
    return withCors(Response.json({ status: "ok", tables: tables.length }));
  } catch (error) {
    console.error(error);
    return withCors(Response.json({ status: "error" }, { status: 503 }));
  }
}
