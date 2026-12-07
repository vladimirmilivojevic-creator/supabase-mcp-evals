import type { Metadata } from "next";
import { Playground } from "@/components/Playground";
import { SERVER_HOST } from "@/lib/config";

export const metadata: Metadata = { title: "Playground · Supabase MCP Evals" };

export default function PlaygroundPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold">MCP playground</h1>
        <p className="mt-2 max-w-3xl text-muted">
          Call the live MCP server from your browser, the same way an agent does. Here it runs on{" "}
          {SERVER_HOST}. Every tool is read-only and runs as the signed-in user.
        </p>
      </div>
      <Playground />
    </div>
  );
}
