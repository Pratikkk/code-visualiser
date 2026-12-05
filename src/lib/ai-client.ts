// ---------------------------------------------------------------------------
// AI client: NVIDIA Nemotron via OpenAI SDK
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
  jsonMode?: boolean;        // request structured JSON output
  timeoutMs?: number;        // request timeout
}

const NVIDIA_MODEL = "nvidia/nemotron-3.5-super-vl-120b-a12b";

const client = new OpenAI({
  baseURL: "https://integrate.api.nvidia.com/v1",
  apiKey: process.env.NVIDIA_API_KEY,
  timeout: 60_000, // default 60s timeout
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

/** Send a chat-completion request to NVIDIA Nemotron. */
export async function chatCompletion(opts: AIChatOptions): Promise<string> {
  if (!process.env.NVIDIA_API_KEY) {
    throw new Error("NVIDIA_API_KEY is not configured on the server");
  }

  const timeoutMs = opts.timeoutMs ?? 60_000;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const completion = await client.chat.completions.create({
      model: NVIDIA_MODEL,
      messages: opts.messages as unknown as OpenAI.Chat.Completions.ChatCompletionMessageParam[],
      temperature: opts.temperature ?? 0,        // deterministic for JSON
      top_p: opts.top_p ?? 1,
      max_tokens: opts.max_tokens ?? 4096,       // reduced from 16384
      seed: opts.seed ?? 42,
      response_format: opts.jsonMode ? { type: "json_object" } : undefined,
      stream: false,                             // non-streaming is faster for JSON
    }, { signal: controller.signal });

    clearTimeout(timeoutId);

    const choice = completion.choices[0];
    if (!choice?.message?.content) {
      // Nemotron sometimes puts answer in reasoning_content
      const reasoning = (choice?.message as unknown as { reasoning_content?: string })?.reasoning_content;
      if (reasoning?.trim()) return reasoning.trim();
      throw new Error("Empty response from AI");
    }
    return choice.message.content.trim();
  } catch (err) {
    clearTimeout(timeoutId);
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error(`AI request timed out after ${timeoutMs}ms`);
    }
    throw err;
  }
}

/** Send a streaming chat-completion request to NVIDIA Nemotron, yielding text chunks. */
export async function* streamChatCompletion(opts: AIChatOptions): AsyncGenerator<string> {
  if (!process.env.NVIDIA_API_KEY) {
    throw new Error("NVIDIA_API_KEY is not configured on the server");
  }

  const stream = await client.chat.completions.create({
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

/** Retry a chat completion with exponential backoff. */
export async function chatCompletionWithRetry(
  opts: AIChatOptions,
  maxRetries = 2,
  baseDelayMs = 1000
): Promise<string> {
  let lastErr: Error | null = null;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await chatCompletion(opts);
    } catch (err) {
      lastErr = err instanceof Error ? err : new Error(String(err));
      if (attempt < maxRetries) {
        const delay = baseDelayMs * Math.pow(2, attempt);
        await new Promise((r) => setTimeout(r, delay));
      }
    }
  }
  throw lastErr!;
}
