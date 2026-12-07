import type { Metadata } from "next";
import { Playground } from "@/components/Playground";

export const metadata: Metadata = { title: "Playground · Supabase MCP Evals" };

export default function PlaygroundPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold">MCP playground</h1>
        <p className="mt-2 max-w-3xl text-muted">
          Call the live MCP server on Supabase Edge Functions from your browser, the same way an agent does.
          Every tool is read-only and runs as the signed-in user.
        </p>
      </div>
      <Playground />
    </div>
  );
}
