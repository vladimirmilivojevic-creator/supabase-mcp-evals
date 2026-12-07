import { login } from "@/lib/server/auth";
import { hasDatabase } from "@/lib/server/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Password sign-in for the demo users, returning a short-lived JWT for the MCP endpoint.
export async function POST(request: Request): Promise<Response> {
  if (!hasDatabase()) return Response.json({ error: "database not configured" }, { status: 503 });
  const body = (await request.json().catch(() => null)) as { email?: unknown; password?: unknown } | null;
  if (typeof body?.email !== "string" || typeof body.password !== "string") {
    return Response.json({ error: "email and password are required" }, { status: 400 });
  }
  const token = await login(body.email, body.password);
  if (!token) return Response.json({ error: "invalid email or password" }, { status: 401 });
  return Response.json({ access_token: token, token_type: "bearer", expires_in: 3600 });
}
