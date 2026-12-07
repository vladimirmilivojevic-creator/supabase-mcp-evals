// Browser side of the playground: sign in a demo user with Supabase Auth, then talk to the MCP
// server with the official MCP client, sending the user's JWT. The server forwards that JWT to
// Postgres, so RLS decides what each user sees.

import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { createClient } from "@supabase/supabase-js";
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
  const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await supabase.auth.signInWithPassword({ email, password: DEMO_PASSWORD });
  if (error || !data.session) throw new Error(error?.message ?? "sign-in failed");
  return data.session.access_token;
}

export async function connect(accessToken: string | null): Promise<{ client: Client; tools: ToolInfo[] }> {
  const transport = new StreamableHTTPClientTransport(new URL(MCP_URL), {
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
