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
}

const NVIDIA_MODEL = "nvidia/nemotron-3.5-super-vl-120b-a12b";

const client = new OpenAI({
  baseURL: "https://integrate.api.nvidia.com/v1",
  apiKey: process.env.NVIDIA_API_KEY,
});

/** Send a non-streaming chat-completion request to NVIDIA Nemotron (for JSON outputs). */
export async function chatCompletion(opts: AIChatOptions): Promise<string> {
  if (!process.env.NVIDIA_API_KEY) {
    throw new Error("NVIDIA_API_KEY is not configured on the server");
  }

  const stream = await (client.chat.completions.create as any)({
    model: NVIDIA_MODEL,
    messages: opts.messages as unknown as OpenAI.Chat.Completions.ChatCompletionMessageParam[],
    temperature: 1,
    top_p: 0.95,
    max_tokens: 16384,
    parallel_tool_calls: true,
    seed: 42,
    stream: true,
  });

  let content = "";
  for await (const chunk of stream) {
    const choice = chunk.choices[0];
    if (!choice) continue;
    const delta = choice.delta;
    if (delta.content) {
      content += delta.content;
    }
  }

  return content;
}

/** Send a streaming chat-completion request to NVIDIA Nemotron, yielding text chunks. */
export async function* streamChatCompletion(opts: AIChatOptions): AsyncGenerator<string> {
  if (!process.env.NVIDIA_API_KEY) {
    throw new Error("NVIDIA_API_KEY is not configured on the server");
  }

  const stream = await (client.chat.completions.create as any)({
    model: NVIDIA_MODEL,
    messages: opts.messages as unknown as OpenAI.Chat.Completions.ChatCompletionMessageParam[],
    temperature: 1,
    top_p: 0.95,
    max_tokens: 16384,
    parallel_tool_calls: true,
    seed: 42,
    stream: true,
  });

  for await (const chunk of stream) {
    const choice = chunk.choices[0];
    if (!choice) continue;
    const delta = choice.delta;
    if (delta.content) {
      yield delta.content;
    }
  }
}
