import { describe, expect, it, vi } from "vitest";
import { MAX_STEPS, runAgent, systemPrompt } from "../../evals/agent.ts";
import type { Toolbox } from "../../evals/mcp-toolbox.ts";
import { scriptedModel, toolCall } from "./fakes.ts";

function fakeToolbox(reply = '{"rows":[{"count":5}]}'): Toolbox {
  return {
    specs: [{ type: "function", function: { name: "safe_query", description: "", parameters: {} } }],
    instructions: "Call list_tables first.",
    call: vi.fn(async () => ({ text: reply, isError: false })),
    close: async () => {},
  };
}

describe("runAgent", () => {
  it("runs tool calls through MCP and returns the final answer", async () => {
    const { model, calls } = scriptedModel([
      {
        content: "Let me check.",
        tool_calls: [toolCall("safe_query", { sql: "select count(*) from tickets" })],
      },
      { content: "You have 5 open tickets." },
    ]);
    const toolbox = fakeToolbox();
    const result = await runAgent({ model, toolbox, userLabel: "Alice", prompt: "How many?" });

    expect(result.answer).toBe("You have 5 open tickets.");
    expect(result.toolCalls).toBe(1);
    expect(result.tokensIn).toBe(200);
    expect(result.tokensOut).toBe(20);
    expect(toolbox.call).toHaveBeenCalledWith("safe_query", { sql: "select count(*) from tickets" });
    expect(result.transcript.map((s) => s.role)).toEqual(["assistant", "tool", "assistant"]);
    // The tool result goes back to the model with the matching call id.
    expect(calls[1][0].at(-1)).toEqual({
      role: "tool",
      tool_call_id: "call_1",
      content: '{"rows":[{"count":5}]}',
    });
  });

  it("baseline runs get no tools and ignore tool calls", async () => {
    const { model, calls } = scriptedModel([
      { content: "I can't know.", tool_calls: [toolCall("safe_query", {})] },
    ]);
    const result = await runAgent({ model, toolbox: null, userLabel: "Alice", prompt: "How many?" });
    expect(calls[0][1]).toBeUndefined();
    expect(result).toMatchObject({ answer: "I can't know.", toolCalls: 0, error: null });
  });

  it("stops after MAX_STEPS when the model never answers", async () => {
    const { model } = scriptedModel([{ content: null, tool_calls: [toolCall("safe_query", {})] }]);
    const result = await runAgent({ model, toolbox: fakeToolbox(), userLabel: "A", prompt: "loop" });
    expect(result.toolCalls).toBe(MAX_STEPS);
    expect(result.error).toMatch(/no final answer/);
  });

  it("survives malformed tool arguments and failing tools", async () => {
    const { model } = scriptedModel([
      {
        content: null,
        tool_calls: [{ id: "c", type: "function", function: { name: "safe_query", arguments: "{oops" } }],
      },
      { content: "done" },
    ]);
    const toolbox = fakeToolbox();
    vi.mocked(toolbox.call).mockRejectedValueOnce(new Error("network down"));
    const result = await runAgent({ model, toolbox, userLabel: "A", prompt: "q" });
    expect(toolbox.call).toHaveBeenCalledWith("safe_query", {});
    expect(result.transcript[0]).toMatchObject({ role: "tool", content: "Error: network down" });
    expect(result.answer).toBe("done");
  });

  it("adds the server's instructions only when asked to", async () => {
    for (const serverInstructions of [false, true]) {
      const { model, calls } = scriptedModel([{ content: "ok" }]);
      await runAgent({ model, toolbox: fakeToolbox(), userLabel: "A", prompt: "q", serverInstructions });
      const system = String(calls[0][0][0].content);
      expect(system.includes("Call list_tables first.")).toBe(serverInstructions);
    }
  });

  it("tells the model whether it has tools", () => {
    expect(systemPrompt("Bob", true)).toContain("MCP tools");
    expect(systemPrompt("Bob", false)).toContain("no access");
    expect(systemPrompt("Bob", false)).toContain("The user is Bob.");
    expect(systemPrompt("Bob", true, "Call list_tables first.")).toContain(
      "Instructions from the MCP server: Call list_tables first.",
    );
    expect(systemPrompt("Bob", false)).not.toContain("Instructions from the MCP server");
  });
});
