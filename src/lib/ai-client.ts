// ---------------------------------------------------------------------------
// AI client: NVIDIA Nemotron via OpenAI SDK (streaming enabled)
// ---------------------------------------------------------------------------

import OpenAI from "openai";

export interface AIMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface AIChatOptions {
  messages: AIMessage[];
  temperature?: number;
  top_p?: number;
  max_tokens?: number;
  seed?: number;
}

const NVIDIA_MODEL = "nvidia/nemotron-3.5-super-vl-120b-a12b";

const client = new OpenAI({
  baseURL: "https://integrate.api.nvidia.com/v1",
  apiKey: process.env.NVIDIA_API_KEY,
});

// ---------------------------------------------------------------------------
// In-memory LRU cache for analyze results (code + language -> trace JSON).
// Repeated analysis of the same program is served instantly without calling NVIDIA.
// ---------------------------------------------------------------------------
const ANALYZE_CACHE = new Map<string, string>();
const ANALYZE_CACHE_MAX = 200;

function cacheKey(code: string, language: string): string {
  return `${language}::${code}`;
}

export function getCachedAnalyze(code: string, language: string): string | undefined {
  return ANALYZE_CACHE.get(cacheKey(code, language));
}

export function setCachedAnalyze(code: string, language: string, trace: string): void {
  const key = cacheKey(code, language);
  if (ANALYZE_CACHE.size >= ANALYZE_CACHE_MAX) {
    const firstKey = ANALYZE_CACHE.keys().next().value;
    if (firstKey !== undefined) ANALYZE_CACHE.delete(firstKey);
  }
  ANALYZE_CACHE.set(key, trace);
}

/** Send a non-streaming chat-completion request to NVIDIA Nemotron (for JSON outputs). */
export async function chatCompletion(opts: AIChatOptions): Promise<string> {
  if (!process.env.NVIDIA_API_KEY) {
    throw new Error("NVIDIA_API_KEY is not configured on the server");
  }

  const stream = await (client.chat.completions.create as any)({
    model: NVIDIA_MODEL,
    messages: opts.messages as unknown as OpenAI.Chat.Completions.ChatCompletionMessageParam[],
    temperature: opts.temperature ?? 1,
    top_p: opts.top_p ?? 0.95,
    max_tokens: opts.max_tokens ?? 16384,
    seed: opts.seed ?? 42,
    stream: true,
  });

  let content = "";
  let reasoning = "";
  for await (const chunk of stream) {
    const choice = chunk.choices[0];
    if (!choice) continue;
    const delta = choice.delta;
    if (delta.content) {
      content += delta.content;
    }
    const r = (delta as unknown as { reasoning_content?: string }).reasoning_content;
    if (r) {
      reasoning += r;
    }
  }

  // Nemotron may put the answer in reasoning_content when content is empty
  return content.trim() ? content : reasoning.trim();
}

/** Send a streaming chat-completion request to NVIDIA Nemotron, yielding text chunks. */
export async function* streamChatCompletion(opts: AIChatOptions): AsyncGenerator<string> {
  if (!process.env.NVIDIA_API_KEY) {
    throw new Error("NVIDIA_API_KEY is not configured on the server");
  }

  const stream = await (client.chat.completions.create as any)({
    model: NVIDIA_MODEL,
    messages: opts.messages as unknown as OpenAI.Chat.Completions.ChatCompletionMessageParam[],
    temperature: opts.temperature ?? 1,
    top_p: opts.top_p ?? 0.95,
    max_tokens: opts.max_tokens ?? 16384,
    seed: opts.seed ?? 42,
    stream: true,
  });

  for await (const chunk of stream) {
    const choice = chunk.choices[0];
    if (!choice) continue;
    const delta = choice.delta;
    if (delta.content) {
      yield delta.content;
    } else {
      const r = (delta as unknown as { reasoning_content?: string }).reasoning_content;
      if (r) {
        yield r;
      }
    }
  }
}
