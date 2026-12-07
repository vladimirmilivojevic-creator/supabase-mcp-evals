import { describe, expect, it, vi } from "vitest";
import { bearerJwt, createSupabaseBackend } from "../../supabase/functions/_shared/supabase-backend.ts";

const JWT = "eyJhbGciOiJFUzI1NiJ9.eyJzdWIiOiJ4In0.sig";

function recordingFetch(body: unknown) {
  const requests: { url: string; headers: Headers; body: unknown }[] = [];
  const fetchImpl = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    requests.push({
      url: String(url),
      headers: new Headers(init?.headers),
      body: init?.body ? JSON.parse(String(init.body)) : null,
    });
    return Response.json(body);
  });
  return { fetchImpl: fetchImpl as unknown as typeof fetch, requests };
}

describe("bearerJwt", () => {
  it("forwards only real JWTs", () => {
    expect(bearerJwt(`Bearer ${JWT}`)).toBe(JWT);
    expect(bearerJwt("Bearer sb_publishable_abc")).toBeNull();
    expect(bearerJwt("Basic abc")).toBeNull();
    expect(bearerJwt(null)).toBeNull();
  });
});

describe("createSupabaseBackend", () => {
  const base = {
    url: "https://ref.supabase.co",
    publishableKey: "sb_publishable_x",
    embed: async () => [0.1],
  };

  it("calls Postgres functions as the signed-in user", async () => {
    const { fetchImpl, requests } = recordingFetch({ rows: [], row_count: 0, truncated: false });
    const backend = createSupabaseBackend({ ...base, authorization: `Bearer ${JWT}`, fetch: fetchImpl });
    await backend.safeQuery("select 1", 10);
    expect(requests[0].url).toBe("https://ref.supabase.co/rest/v1/rpc/mcp_safe_query");
    expect(requests[0].headers.get("authorization")).toBe(`Bearer ${JWT}`);
    expect(requests[0].body).toEqual({ query: "select 1", max_rows: 10 });
  });

  it("stays anonymous without a user JWT", async () => {
    const { fetchImpl, requests } = recordingFetch([]);
    await createSupabaseBackend({ ...base, fetch: fetchImpl }).listTables();
    expect(requests[0].url).toContain("/rpc/mcp_list_tables");
    expect(requests[0].headers.get("authorization")).not.toBe(`Bearer ${JWT}`);
  });

  it("embeds the question and rounds similarity", async () => {
    const hit = {
      id: 1,
      page_slug: "rls",
      page_title: "RLS",
      section: "Roles",
      url: "u",
      content: "c",
      similarity: 0.91234,
    };
    const { fetchImpl, requests } = recordingFetch([hit]);
    const embed = vi.fn(async () => [0.5, 0.5]);
    const hits = await createSupabaseBackend({ ...base, embed, fetch: fetchImpl }).searchDocs("who?", 3);
    expect(embed).toHaveBeenCalledWith("who?");
    expect(requests[0].body).toEqual({ query_embedding: [0.5, 0.5], match_count: 3 });
    expect(hits).toEqual([
      { page_title: "RLS", section: "Roles", url: "u", content: "c", similarity: 0.912 },
    ]);
  });

  it("raises Postgres errors with their message", async () => {
    const fetchImpl = (async () =>
      Response.json(
        { message: "only SELECT queries are allowed", code: "P0001" },
        { status: 400 },
      )) as typeof fetch;
    await expect(createSupabaseBackend({ ...base, fetch: fetchImpl }).safeQuery("x", 1)).rejects.toThrow(
      "only SELECT queries are allowed",
    );
  });
});
