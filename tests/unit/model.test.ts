import { describe, expect, it, vi } from "vitest";
import { openAiCompatibleModel } from "../../evals/model.ts";

describe("openAiCompatibleModel", () => {
  it("posts an OpenAI-style request and reads usage", async () => {
    const fetchImpl = vi.fn(async () =>
      Response.json({
        choices: [{ message: { content: "hi" } }],
        usage: { prompt_tokens: 12, completion_tokens: 3 },
      }),
    );
    const model = openAiCompatibleModel({
      baseUrl: "http://localhost:11434/v1/",
      model: "qwen2.5:3b",
      apiKey: "k",
      temperature: 0.7,
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    const tools = [{ type: "function" as const, function: { name: "t", description: "", parameters: {} } }];
    const result = await model([{ role: "user", content: "hello" }], tools);

    expect(result).toEqual({
      message: { content: "hi" },
      usage: { prompt_tokens: 12, completion_tokens: 3 },
    });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("http://localhost:11434/v1/chat/completions");
    expect(new Headers(init.headers).get("authorization")).toBe("Bearer k");
    expect(JSON.parse(String(init.body))).toMatchObject({ model: "qwen2.5:3b", temperature: 0.7, tools });
  });

  it("omits tools and key when not given, and defaults missing usage to 0", async () => {
    const fetchImpl = vi.fn(async () => Response.json({ choices: [{ message: { content: "x" } }] }));
    const model = openAiCompatibleModel({
      baseUrl: "http://m/v1",
      model: "m",
      temperature: 0,
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    const result = await model([{ role: "user", content: "q" }]);
    const init = (fetchImpl.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect(JSON.parse(String(init.body))).not.toHaveProperty("tools");
    expect(new Headers(init.headers).has("authorization")).toBe(false);
    expect(result.usage).toEqual({ prompt_tokens: 0, completion_tokens: 0 });
  });

  it("throws with the response body on HTTP errors", async () => {
    const fetchImpl = (async () => new Response("model not found", { status: 404 })) as typeof fetch;
    const model = openAiCompatibleModel({ baseUrl: "http://m", model: "m", temperature: 0, fetchImpl });
    await expect(model([{ role: "user", content: "q" }])).rejects.toThrow("404 model not found");
  });
});
