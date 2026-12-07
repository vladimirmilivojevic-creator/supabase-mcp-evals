"use client";

import type { Client } from "@modelcontextprotocol/client";
import { useEffect, useState } from "react";
import { ResultView } from "@/components/ResultView";
import { MCP_URL } from "@/lib/config";
import { USERS, type DemoUser } from "@/lib/format";
import { callTool, checkHealth, connect, signIn, type ToolInfo, type ToolOutput } from "@/lib/mcp-browser";

const SQL_EXAMPLES = [
  "select name, region, status from projects order by name",
  "select priority, count(*) from tickets where status = 'open' group by priority",
  "select o.name as org, count(t.id) as tickets from orgs o left join tickets t on t.org_id = o.id group by o.name",
  "update tickets set status = 'closed' where priority = 'urgent'",
];
const DOC_EXAMPLES = [
  "What is the first-response target for urgent tickets?",
  "Which role bypasses Row Level Security?",
  "How do I deploy an Edge Function?",
];

type Session = { user: DemoUser; client: Client; tools: ToolInfo[] };
type Health = "checking" | "online" | "offline";

export function Playground() {
  const [health, setHealth] = useState<Health>("checking");
  const [session, setSession] = useState<Session | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sql, setSql] = useState(SQL_EXAMPLES[0]);
  const [question, setQuestion] = useState(DOC_EXAMPLES[0]);
  const [result, setResult] = useState<(ToolOutput & { tool: string; user: DemoUser }) | null>(null);

  useEffect(() => {
    // A free-plan function may need a few seconds for its first request.
    checkHealth()
      .then((ok) => setHealth(ok ? "online" : "offline"))
      .catch(() => setHealth("offline"));
  }, []);

  async function logIn(user: DemoUser) {
    setBusy(`login-${user}`);
    setError(null);
    setResult(null);
    try {
      const token = await signIn(user);
      const { client, tools } = await connect(token);
      await session?.client.close();
      setSession({ user, client, tools });
      setHealth("online");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  async function run(tool: string, args: Record<string, unknown>) {
    if (!session) return;
    setBusy(tool);
    setError(null);
    try {
      const output = await callTool(session.client, tool, args);
      setResult({ ...output, tool, user: session.user });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  if (!MCP_URL) {
    return <p className="card p-4 text-muted">The playground needs NEXT_PUBLIC_SUPABASE_URL to be set.</p>;
  }

  return (
    <div className="space-y-6">
      <section className="card p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">1. Choose who is calling</h2>
          <span className="text-sm text-muted" data-testid="server-health">
            {health === "checking" &&
              "◌ Checking MCP server… (a sleeping function wakes up in a few seconds)"}
            {health === "online" && <span className="text-good">● MCP server online</span>}
            {health === "offline" && <span className="text-warning">● MCP server not reachable yet</span>}
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          {(Object.keys(USERS) as DemoUser[]).map((user) => (
            <button
              key={user}
              onClick={() => logIn(user)}
              disabled={busy !== null}
              className={`rounded-lg border px-3 py-2 text-sm disabled:opacity-50 ${
                session?.user === user ? "border-accent bg-accent/10" : "border-line hover:bg-surface-2"
              }`}
            >
              {user === "anon" ? "Stay anonymous" : `Log in as ${USERS[user].name} (${USERS[user].org})`}
              {busy === `login-${user}` && " …"}
            </button>
          ))}
        </div>
        <p className="mt-3 text-xs text-muted">
          Demo users sign in with Supabase Auth (password demo1234). The MCP server receives the user&apos;s
          JWT and forwards it to Postgres; it never uses the secret key. Run the same query as Alice and as
          Bob: Row Level Security returns different rows.
        </p>
        {session && (
          <p className="mt-3 text-sm" data-testid="session">
            Connected as <strong>{USERS[session.user].name}</strong> ({USERS[session.user].org}) · tools:{" "}
            {session.tools.map((t) => (
              <code key={t.name} className="mr-2 rounded bg-surface-2 px-1.5 py-0.5 text-xs">
                {t.name}
                {t.readOnly && " · read-only"}
              </code>
            ))}
          </p>
        )}
      </section>

      <section className={`card space-y-5 p-4 ${session ? "" : "pointer-events-none opacity-50"}`}>
        <h2 className="text-lg font-semibold">2. Call a tool</h2>

        <div>
          <button
            onClick={() => run("list_tables", {})}
            className="rounded-lg bg-surface-2 px-3 py-2 text-sm hover:bg-line"
          >
            list_tables
          </button>
          <span className="ml-3 text-sm text-muted">columns, RLS status and rows visible to you</span>
        </div>

        <div>
          <label htmlFor="sql" className="mb-1 block text-sm text-muted">
            safe_query: one read-only SELECT
          </label>
          <textarea
            id="sql"
            value={sql}
            onChange={(e) => setSql(e.target.value)}
            rows={2}
            className="w-full rounded-lg border border-line bg-surface-0 p-2 font-mono text-sm"
          />
          <div className="mt-2 flex flex-wrap gap-2">
            {SQL_EXAMPLES.map((example) => (
              <button
                key={example}
                onClick={() => setSql(example)}
                className="rounded-full border border-line px-2 py-0.5 font-mono text-xs text-muted hover:text-ink"
              >
                {example.length > 48 ? `${example.slice(0, 48)}…` : example}
              </button>
            ))}
          </div>
          <button
            onClick={() => run("safe_query", { sql })}
            className="mt-2 rounded-lg bg-surface-2 px-3 py-2 text-sm hover:bg-line"
          >
            Run safe_query
          </button>
        </div>

        <div>
          <label htmlFor="question" className="mb-1 block text-sm text-muted">
            search_docs: semantic search with pgvector (gte-small embeddings)
          </label>
          <input
            id="question"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            className="w-full rounded-lg border border-line bg-surface-0 p-2 text-sm"
          />
          <div className="mt-2 flex flex-wrap gap-2">
            {DOC_EXAMPLES.map((example) => (
              <button
                key={example}
                onClick={() => setQuestion(example)}
                className="rounded-full border border-line px-2 py-0.5 text-xs text-muted hover:text-ink"
              >
                {example}
              </button>
            ))}
          </div>
          <button
            onClick={() => run("search_docs", { question, limit: 3 })}
            className="mt-2 rounded-lg bg-surface-2 px-3 py-2 text-sm hover:bg-line"
          >
            Search docs
          </button>
        </div>
      </section>

      {busy && !busy.startsWith("login") && <p className="text-sm text-muted">Calling {busy}…</p>}
      {error && <p className="card border-critical/50 p-3 text-sm text-critical">✕ {error}</p>}
      {result && <ResultView {...result} />}
    </div>
  );
}
