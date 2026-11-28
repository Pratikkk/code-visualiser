// ---------------------------------------------------------------------------
// Shared AI model caller supporting NVIDIA NIM (OpenAI-compatible) and local Ollama
// ---------------------------------------------------------------------------

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

const PROVIDER = process.env.VISUALIZE_PROVIDER ?? "ollama";

const OLLAMA_HOST = process.env.OLLAMA_HOST ?? "http://localhost:11434";
const OLLAMA_MODEL = process.env.OLLAMA_MODEL ?? "qwen2.5-coder:3b";

const NVIDIA_BASE_URL = process.env.NVIDIA_BASE_URL ?? "https://integrate.api.nvidia.com/v1";
const NVIDIA_MODEL = process.env.NVIDIA_MODEL ?? "nvidia/nemotron-mini-4b-instruct";
const NVIDIA_API_KEY = process.env.NVIDIA_API_KEY ?? "";

async function callLocalModel(messages: ChatMessage[]): Promise<string> {
  const res = await fetch(`${OLLAMA_HOST}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: OLLAMA_MODEL,
      messages,
      stream: false,
      format: "json",
      options: { temperature: 0 },
    }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Local model at ${OLLAMA_HOST} returned ${res.status}: ${text}`);
  }
  const data = await res.json();
  return data.message?.content ?? "";
}

async function callNvidiaModel(messages: ChatMessage[]): Promise<string> {
  if (!NVIDIA_API_KEY) {
    throw new Error(
      "NVIDIA_API_KEY is not set. Get a free key at https://build.nvidia.com/ and add it to .env",
    );
  }
  const res = await fetch(`${NVIDIA_BASE_URL}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${NVIDIA_API_KEY}`,
    },
    body: JSON.stringify({
      model: NVIDIA_MODEL,
      messages,
      temperature: 0,
      stream: false,
    }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`NVIDIA API returned ${res.status}: ${text}`);
  }
  const data = await res.json();
  return data.choices?.[0]?.message?.content ?? "";
}

export async function callModel(messages: ChatMessage[]): Promise<string> {
  if (PROVIDER === "nvidia") {
    return callNvidiaModel(messages);
  }
  return callLocalModel(messages);
}