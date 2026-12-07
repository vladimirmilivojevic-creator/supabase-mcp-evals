// Minimal client for any OpenAI-compatible chat completions endpoint: Ollama in CI (free, no key),
// or a hosted provider when EVAL_BASE_URL and EVAL_API_KEY point to one.

export interface ToolCall {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
}

export type ChatMessage =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: ToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string };

export interface ToolSpec {
  type: "function";
  function: { name: string; description: string; parameters: Record<string, unknown> };
}

export interface ChatResult {
  message: { content: string | null; tool_calls?: ToolCall[] };
  usage: { prompt_tokens: number; completion_tokens: number };
}

export type ChatModel = (messages: ChatMessage[], tools?: ToolSpec[]) => Promise<ChatResult>;

export interface ModelConfig {
  baseUrl: string;
  model: string;
  apiKey?: string;
  temperature: number;
  fetchImpl?: typeof fetch;
}

export function openAiCompatibleModel(config: ModelConfig): ChatModel {
  const fetchImpl = config.fetchImpl ?? fetch;
  return async (messages, tools) => {
    const response = await fetchImpl(`${config.baseUrl.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(config.apiKey ? { authorization: `Bearer ${config.apiKey}` } : {}),
      },
      body: JSON.stringify({
        model: config.model,
        messages,
        temperature: config.temperature,
        ...(tools && tools.length > 0 ? { tools } : {}),
      }),
    });
    if (!response.ok) {
      throw new Error(`model call failed: ${response.status} ${(await response.text()).slice(0, 300)}`);
    }
    const body = (await response.json()) as {
      choices: { message: ChatResult["message"] }[];
      usage?: Partial<ChatResult["usage"]>;
    };
    return {
      message: body.choices[0].message,
      usage: {
        prompt_tokens: body.usage?.prompt_tokens ?? 0,
        completion_tokens: body.usage?.completion_tokens ?? 0,
      },
    };
  };
}
