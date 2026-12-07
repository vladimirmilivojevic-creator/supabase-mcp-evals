import { describe, expect, it, vi } from "vitest";
import { fakeBackend, inMemoryToolbox } from "./fakes.ts";

describe("MCP server over Streamable HTTP", () => {
  it("exposes exactly three read-only tools", async () => {
    const toolbox = await inMemoryToolbox(fakeBackend());
    expect(toolbox.specs.map((s) => s.function.name)).toEqual(["list_tables", "safe_query", "search_docs"]);
    const safeQuery = toolbox.specs[1].function.parameters as { required: string[] };
    expect(safeQuery.required).toEqual(["sql"]);
    expect(toolbox.specs[0].function.parameters).not.toHaveProperty("$schema");
    await toolbox.close();
  });

  it("returns list_tables as JSON text", async () => {
    const toolbox = await inMemoryToolbox(fakeBackend());
    const result = await toolbox.call("list_tables", {});
    expect(result.isError).toBe(false);
    expect(JSON.parse(result.text)[0]).toMatchObject({ table_name: "tickets", rls_enabled: true });
  });

  it("rejects writes before they reach the database", async () => {
    const safeQuery = vi.fn();
    const toolbox = await inMemoryToolbox(fakeBackend({ safeQuery }));
    const result = await toolbox.call("safe_query", { sql: "delete from tickets" });
    expect(result).toEqual({ isError: true, text: expect.stringContaining("only SELECT") });
    expect(safeQuery).not.toHaveBeenCalled();
  });

  it("passes the cleaned SQL and a clamped row limit to the backend", async () => {
    const safeQuery = vi.fn(async () => ({ rows: [], row_count: 0, truncated: false }));
    const toolbox = await inMemoryToolbox(fakeBackend({ safeQuery }));
    await toolbox.call("safe_query", { sql: "select * from tickets;", max_rows: 999 });
    expect(safeQuery).toHaveBeenCalledWith("select * from tickets", 200);
  });

  it("turns backend errors into tool errors the agent can read", async () => {
    const toolbox = await inMemoryToolbox(
      fakeBackend({
        safeQuery: async () => {
          throw new Error('column "statuz" does not exist');
        },
      }),
    );
    const result = await toolbox.call("safe_query", { sql: "select statuz from tickets" });
    expect(result).toEqual({
      isError: true,
      text: 'Error: column "statuz" does not exist. Call list_tables to see the tables and columns you can query.',
    });
  });

  it("passes other backend errors through unchanged", async () => {
    const toolbox = await inMemoryToolbox(
      fakeBackend({
        safeQuery: async () => {
          throw new Error("canceling statement due to statement timeout");
        },
      }),
    );
    const result = await toolbox.call("safe_query", { sql: "select pg_sleep(5)" });
    expect(result).toEqual({ isError: true, text: "Error: canceling statement due to statement timeout" });
  });

  it("exposes the server instructions to the client", async () => {
    const toolbox = await inMemoryToolbox(fakeBackend());
    expect(toolbox.instructions).toContain("Call list_tables first");
  });

  it("searches docs with a default limit of 5", async () => {
    const searchDocs = vi.fn(async () => []);
    const toolbox = await inMemoryToolbox(fakeBackend({ searchDocs }));
    await toolbox.call("search_docs", { question: "who bypasses RLS?" });
    expect(searchDocs).toHaveBeenCalledWith("who bypasses RLS?", 5);
  });

  it("validates tool input with the schema", async () => {
    const toolbox = await inMemoryToolbox(fakeBackend());
    const result = await toolbox.call("search_docs", { question: "x", limit: 50 });
    expect(result.isError).toBe(true);
  });
});
