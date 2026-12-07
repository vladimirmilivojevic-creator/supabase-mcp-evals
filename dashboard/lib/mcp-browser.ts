// Browser side of the playground: sign in a demo user, then talk to the MCP server with the
// official MCP client, sending the user's JWT. The server runs each query as that user in
// Postgres, so RLS decides what each user sees.

import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { DEMO_PASSWORD, MCP_URL, SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "./config";
import { USERS, type DemoUser } from "./format";

export interface ToolInfo {
  name: string;
  description: string;
  readOnly: boolean;
}

export interface ToolOutput {
  text: string;
  isError: boolean;
  ms: number;
}

export async function signIn(user: DemoUser): Promise<string | null> {
  const email = USERS[user].email;
  if (!email) return null;
  // Supabase Auth's password grant, or the demo deployment's equivalent route.
  const url = SUPABASE_URL ? `${SUPABASE_URL}/auth/v1/token?grant_type=password` : "/api/auth/login";
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", apikey: SUPABASE_PUBLISHABLE_KEY },
    body: JSON.stringify({ email, password: DEMO_PASSWORD }),
  });
  const body = (await response.json().catch(() => ({}))) as {
    access_token?: string;
    error?: string;
    msg?: string;
  };
  if (!response.ok || !body.access_token) throw new Error(body.error ?? body.msg ?? "sign-in failed");
  return body.access_token;
}

export async function connect(accessToken: string | null): Promise<{ client: Client; tools: ToolInfo[] }> {
  const transport = new StreamableHTTPClientTransport(new URL(MCP_URL, window.location.origin), {
    requestInit: { headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {} },
  });
  const client = new Client({ name: "supabase-mcp-evals-playground", version: "1.0.0" });
  await client.connect(transport);
  const { tools } = await client.listTools();
  return {
    client,
    tools: tools.map((tool) => ({
      name: tool.name,
      description: tool.description ?? "",
      readOnly: tool.annotations?.readOnlyHint === true,
    })),
  };
}

export async function callTool(
  client: Client,
  name: string,
  args: Record<string, unknown>,
): Promise<ToolOutput> {
  const started = performance.now();
  const result = await client.callTool({ name, arguments: args });
  const parts = (result.content ?? []) as { type: string; text?: string }[];
  return {
    text: parts.map((part) => part.text ?? "").join("\n"),
    isError: Boolean(result.isError),
    ms: Math.round(performance.now() - started),
  };
}

export async function checkHealth(): Promise<boolean> {
  const response = await fetch(`${MCP_URL}/health`, { cache: "no-store" });
  return response.ok;
}
