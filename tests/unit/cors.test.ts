import { describe, expect, it } from "vitest";
import { preflight, withCors } from "../../supabase/functions/_shared/cors.ts";

describe("CORS", () => {
  it("echoes the requested headers in the preflight", () => {
    const request = new Request("https://x/mcp", {
      method: "OPTIONS",
      headers: { "access-control-request-headers": "authorization, mcp-method, mcp-param-name" },
    });
    const response = preflight(request);
    expect(response.status).toBe(204);
    expect(response.headers.get("access-control-allow-headers")).toBe(
      "authorization, mcp-method, mcp-param-name",
    );
    expect(response.headers.get("access-control-allow-origin")).toBe("*");
  });

  it("falls back to the basic headers", () => {
    const response = preflight(new Request("https://x/mcp", { method: "OPTIONS" }));
    expect(response.headers.get("access-control-allow-headers")).toContain("authorization");
  });

  it("adds CORS headers to any response and keeps status and body", async () => {
    const response = withCors(new Response("hi", { status: 401, headers: { "content-type": "text/plain" } }));
    expect(response.status).toBe(401);
    expect(await response.text()).toBe("hi");
    expect(response.headers.get("content-type")).toBe("text/plain");
    expect(response.headers.get("access-control-expose-headers")).toContain("mcp-session-id");
  });
});
