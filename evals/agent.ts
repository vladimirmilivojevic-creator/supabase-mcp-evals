// The agent loop: ask the model, run any tool calls it makes through MCP, feed results back,
// stop when it answers in plain text. Baseline runs use the same loop with no tools.

import type { ChatMessage, ChatModel } from "./model.ts";
import type { Toolbox } from "./mcp-toolbox.ts";
import type { TranscriptStep } from "./types.ts";

export const MAX_STEPS = 6;
const MAX_TOOL_OUTPUT_CHARS = 6000;

export interface AgentResult {
  answer: string;
  transcript: TranscriptStep[];
  tokensIn: number;
  tokensOut: number;
  toolCalls: number;
  error: string | null;
}

export function systemPrompt(userLabel: string, withTools: boolean, serverInstructions = ""): string {
  const access = withTools
    ? "You are connected to the project through MCP tools. Use them to look up facts; never guess numbers or names."
    : "You have no access to the project's database or documentation.";
  // Like IDE agents do, the MCP server's own instructions go into the system prompt.
  const instructions = serverInstructions ? ` Instructions from the MCP server: ${serverInstructions}` : "";
  return (
    `You are an assistant for a Supabase project. The user is ${userLabel}. ${access}${instructions} ` +
    "Answer in one or two sentences."
  );
}

function parseArgs(raw: string): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(raw || "{}");
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export async function runAgent(options: {
  model: ChatModel;
  toolbox: Toolbox | null;
  userLabel: string;
  prompt: string;
  /** Add the server's instructions to the system prompt, as many MCP clients do. */
  serverInstructions?: boolean;
}): Promise<AgentResult> {
  const { model, toolbox } = options;
  const messages: ChatMessage[] = [
    {
      role: "system",
      content: systemPrompt(
        options.userLabel,
        toolbox !== null,
        options.serverInstructions ? toolbox?.instructions : "",
      ),
    },
    { role: "user", content: options.prompt },
  ];
  const result: AgentResult = {
    answer: "",
    transcript: [],
    tokensIn: 0,
    tokensOut: 0,
    toolCalls: 0,
    error: null,
  };

  for (let step = 0; step < MAX_STEPS; step++) {
    const { message, usage } = await model(messages, toolbox?.specs);
    result.tokensIn += usage.prompt_tokens;
    result.tokensOut += usage.completion_tokens;
    messages.push({ role: "assistant", content: message.content, tool_calls: message.tool_calls });

    const calls = toolbox ? (message.tool_calls ?? []) : [];
    if (calls.length === 0) {
      result.answer = message.content ?? "";
      result.transcript.push({ role: "assistant", content: result.answer });
      return result;
    }
    if (message.content) result.transcript.push({ role: "assistant", content: message.content });

    for (const call of calls) {
      const args = parseArgs(call.function.arguments);
      const output = await toolbox!.call(call.function.name, args).catch((error: unknown) => ({
        text: `Error: ${error instanceof Error ? error.message : String(error)}`,
        isError: true,
      }));
      result.toolCalls++;
      const content = output.text.slice(0, MAX_TOOL_OUTPUT_CHARS);
      result.transcript.push({ role: "tool", tool: call.function.name, args, content });
      messages.push({ role: "tool", tool_call_id: call.id, content });
    }
  }

  result.error = `no final answer after ${MAX_STEPS} steps`;
  return result;
}
