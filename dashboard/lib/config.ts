// Public configuration. Two deployments share this code:
//  - Supabase: the MCP server is the Edge Function and sign-in goes to Supabase Auth
//    (NEXT_PUBLIC_SUPABASE_URL set; the publishable key only grants the anon role, RLS protects data);
//  - self-hosted (the live demo on Vercel + Neon): the MCP server is this app's /api/mcp route.
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
export const MCP_URL =
  process.env.NEXT_PUBLIC_MCP_URL ?? (SUPABASE_URL ? `${SUPABASE_URL}/functions/v1/mcp` : "/api/mcp");
export const REPO_URL = "https://github.com/vladimirmilivojevic-creator/supabase-mcp-evals";
export const DEMO_PASSWORD = "demo1234";

/** Where this deployment's MCP server runs, for the page copy. */
export const SERVER_HOST = SUPABASE_URL
  ? "a Supabase Edge Function"
  : "this app's API route on Vercel, with Neon Postgres (the same tools as the Edge Function)";
