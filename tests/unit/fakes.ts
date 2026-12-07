// Test doubles shared by the unit tests.

import { createMcpHandler } from "@modelcontextprotocol/server";
import { connectToolbox, type Toolbox } from "../../evals/mcp-toolbox.ts";
import type { ChatModel, ChatResult, ToolCall } from "../../evals/model.ts";
import { createServer, type McpBackend } from "../../supabase/functions/_shared/tools.ts";

export const fakeBackend = (overrides: Partial<McpBackend> = {}): McpBackend => ({
  listTables: async () => [
    {
      table_name: "tickets",
      description: "Support tickets",
      rls_enabled: true,
      policy_count: 1,
      visible_rows: 9,
      columns: [{ name: "status", type: "text" }],
    },
  ],
  safeQuery: async () => ({ rows: [{ count: 5 }], row_count: 1, truncated: false }),
  searchDocs: async () => [],
  ...overrides,
});

/** A real MCP client talking to a real MCP server, with HTTP replaced by a direct function call. */
export async function inMemoryToolbox(backend: McpBackend): Promise<Toolbox> {
  const handler = createMcpHandler(() => createServer(backend));
  const fetchImpl = ((url: string | URL | Request, init?: RequestInit) =>
    handler.fetch(new Request(url, init))) as typeof fetch;
  return connectToolbox("http://mcp.test/mcp", "header.payload.signature", fetchImpl);
}

export function toolCall(name: string, args: unknown, id = "call_1"): ToolCall {
  return { id, type: "function", function: { name, arguments: JSON.stringify(args) } };
}

/** A chat model that replays scripted replies in order. */
export function scriptedModel(
  replies: ChatResult["message"][],
  usage = { prompt_tokens: 100, completion_tokens: 10 },
) {
  const calls: Parameters<ChatModel>[] = [];
  let i = 0;
  const model: ChatModel = async (...args) => {
    calls.push([[...args[0]], args[1]]); // copy: the agent keeps appending to the same array
    const message = replies[Math.min(i++, replies.length - 1)];
    return { message, usage };
  };
  return { model, calls };
}
