// Connects to the MCP server as a given caller and turns its tools into chat-model tool specs.
// The harness talks to the server over real Streamable HTTP, exactly like an IDE agent would.

import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import type { ToolSpec } from "./model.ts";

export interface Toolbox {
  specs: ToolSpec[];
  /** The server's instructions; MCP clients add them to the model's system prompt. */
  instructions: string;
  call(name: string, args: Record<string, unknown>): Promise<{ text: string; isError: boolean }>;
  close(): Promise<void>;
}

export async function connectToolbox(
  url: string,
  accessToken: string | null,
  fetchImpl?: typeof fetch,
): Promise<Toolbox> {
  const transport = new StreamableHTTPClientTransport(new URL(url), {
    ...(fetchImpl ? { fetch: fetchImpl } : {}),
    requestInit: { headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {} },
  });
  const client = new Client({ name: "supabase-mcp-evals-harness", version: "1.0.0" });
  await client.connect(transport);

  const { tools } = await client.listTools();
  const specs: ToolSpec[] = tools.map((tool) => {
    const { $schema: _ignored, ...parameters } = tool.inputSchema as Record<string, unknown>;
    return {
      type: "function",
      function: { name: tool.name, description: tool.description ?? "", parameters },
    };
  });

  return {
    specs,
    instructions: client.getInstructions() ?? "",
    async call(name, args) {
      const result = await client.callTool({ name, arguments: args });
      const content = (result.content ?? []) as { type: string; text?: string }[];
      const text = content
        .filter((part) => part.type === "text")
        .map((part) => part.text)
        .join("\n");
      return { text, isError: Boolean(result.isError) };
    },
    close: () => client.close(),
  };
}
