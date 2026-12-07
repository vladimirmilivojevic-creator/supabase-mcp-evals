// Public configuration. The publishable key is meant to be shipped to browsers:
// it only grants the anon role, and RLS protects the data.
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
export const MCP_URL =
  process.env.NEXT_PUBLIC_MCP_URL ?? (SUPABASE_URL ? `${SUPABASE_URL}/functions/v1/mcp` : "");
export const REPO_URL = "https://github.com/vladimirmilivojevic-creator/supabase-mcp-evals";
export const DEMO_PASSWORD = "demo1234";
