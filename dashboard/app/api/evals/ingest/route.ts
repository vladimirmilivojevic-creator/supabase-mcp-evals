import { getPool, hasDatabase } from "@/lib/server/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Receives finished eval runs from CI. Same body as the ingest_eval_run RPC on Supabase:
// { token, run }. The database function checks the token's SHA-256 against evals.ingest_keys.
export async function POST(request: Request): Promise<Response> {
  if (!hasDatabase()) return Response.json({ error: "database not configured" }, { status: 503 });
  const body = (await request.json().catch(() => null)) as { token?: unknown; run?: unknown } | null;
  if (typeof body?.token !== "string" || typeof body.run !== "object" || body.run === null) {
    return Response.json({ error: "token and run are required" }, { status: 400 });
  }
  const client = await getPool().connect();
  try {
    await client.query("begin");
    await client.query("set local role anon");
    const { rows } = await client.query("select public.ingest_eval_run($1, $2) as id", [
      body.token,
      JSON.stringify(body.run),
    ]);
    await client.query("commit");
    return Response.json(rows[0].id);
  } catch (error) {
    await client.query("rollback").catch(() => {});
    const message = error instanceof Error ? error.message : "ingest failed";
    return Response.json({ error: message }, { status: /ingest token/i.test(message) ? 401 : 400 });
  } finally {
    client.release();
  }
}
