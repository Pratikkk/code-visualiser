// ---------------------------------------------------------------------------
// AI client: NVIDIA Nemotron via OpenAI SDK with smart model selection
// Only two models: GLM-5-3-Flash (fast, 1M context) and Nemotron 3 Ultra (best quality, 1M context)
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
  // Auto-selection hints (optional - if omitted, selector will infer)
  taskType?: "analyze" | "explain" | "quiz" | "complexity" | "chat";
  codeLength?: number;       // estimated tokens in code
  language?: string;
  complexity?: "simple" | "medium" | "complex" | "large-codebase";
  preferSpeed?: boolean;     // true = prefer fast models
  requireJsonMode?: boolean; // true = need reliable JSON output
}

export interface ModelInfo {
  id: string;
  name: string;
  activeParams: string;
  totalParams?: string;
  contextWindow: number;
  strengths: string[];
  speedTier: "fastest" | "fast" | "balanced" | "slow" | "slowest";
  jsonModeReliable: boolean;
  bestFor: string[];
  freeEndpoint: boolean;
}

// Model registry - only two models
export const MODEL_REGISTRY: Record<string, ModelInfo> = {
  // Fast general with 1M context - primary for speed
  "glm-5-3-flash": {
    id: "z-ai/glm-5-3-flash",
    name: "GLM 5 3 Flash",
    activeParams: "18B (MoE)",
    totalParams: "320B",
    contextWindow: 1_000_000,
    strengths: ["1M-context", "fast", "hybrid-attention", "reasoning", "tool-calling", "fp8-weights", "coding"],
    speedTier: "fast",
    jsonModeReliable: false,
    bestFor: ["large-codebase", "fast-reasoning", "tool-calling", "general-purpose", "long-context", "simple-traces", "quick-explanations"],
    freeEndpoint: true,
  },

  // Best quality with 1M context - primary for complex tasks
  "nemotron-3-ultra-550b-a55b": {
    id: "nvidia/nemotron-3-ultra-550b-a55b",
    name: "Nemotron 3 Ultra 550B-A55B",
    activeParams: "55B",
    totalParams: "550B",
    contextWindow: 1_000_000,
    strengths: ["1M-context", "hybrid-mamba-transformer", "coding", "agentic-reasoning", "planning", "tool-calling", "best-quality"],
    speedTier: "slow",
    jsonModeReliable: false,
    bestFor: ["large-codebase", "full-repo-analysis", "complex-recursion", "long-context", "complex-reasoning", "best-quality"],
    freeEndpoint: true,
  },
};

// Default fallback chain (fast → best quality)
export const DEFAULT_FALLBACK_CHAIN = [
  "glm-5-3-flash",
  "nemotron-3-ultra-550b-a55b",
];

// Task-specific model preferences
export const TASK_MODEL_PREFERENCES: Record<string, string[]> = {
  analyze: [
    "glm-5-3-flash",                   // fast, 1M context for large code
    "nemotron-3-ultra-550b-a55b",      // best quality for complex
  ],
  explain: [
    "glm-5-3-flash",                   // fast reasoning
    "nemotron-3-ultra-550b-a55b",      // best quality
  ],
  quiz: [
    "glm-5-3-flash",                   // fast reasoning
    "nemotron-3-ultra-550b-a55b",      // best quality
  ],
  complexity: [
    "glm-5-3-flash",                   // fast reasoning
    "nemotron-3-ultra-550b-a55b",      // best quality
  ],
  chat: [
    "glm-5-3-flash",                   // fast reasoning
    "nemotron-3-ultra-550b-a55b",      // best quality
  ],
};

// OpenAI client (single instance)
const client = new OpenAI({
  baseURL: "https://integrate.api.nvidia.com/v1",
  apiKey: process.env.NVIDIA_API_KEY,
  timeout: 60_000,
});

/**
 * Estimate token count for code (rough: ~4 chars per token for code)
 */
export function estimateCodeTokens(code: string): number {
  return Math.ceil(code.length / 4);
}

/**
 * Detect code complexity from structure
 */
export function detectCodeComplexity(code: string, language: string): "simple" | "medium" | "complex" | "large-codebase" {
  const tokens = estimateCodeTokens(code);
  
  // Large codebase threshold
  if (tokens > 15000) return "large-codebase";
  if (tokens > 5000) return "complex";
  
  // Structural complexity indicators
  const lines = code.split("\n").length;
  const hasRecursion = /\b(function|def|func)\s+\w+\s*\([^)]*\)\s*[\s\S]*\b\1\s*\(/.test(code);
  const nestedLoops = (code.match(/\b(for|while)\b/g) || []).length > 2;
  const hasClasses = /\b(class|interface|struct|impl)\b/.test(code);
  const hasGenerics = /<[A-Z][a-zA-Z]*>/.test(code);
  
  let complexityScore = 0;
  if (hasRecursion) complexityScore += 3;
  if (nestedLoops) complexityScore += 2;
  if (hasClasses) complexityScore += 1;
  if (hasGenerics) complexityScore += 1;
  if (lines > 50) complexityScore += 1;
  if (lines > 100) complexityScore += 1;
  
  if (complexityScore >= 4) return "complex";
  if (complexityScore >= 2) return "medium";
  return "simple";
}

/**
 * Select the best model for a given task and code characteristics
 */
export function selectModel(opts: AIChatOptions): string {
  const taskType = opts.taskType ?? "analyze";
  const codeLength = opts.codeLength ?? 0;
  const language = opts.language ?? "javascript";
  const complexity = opts.complexity ?? (codeLength > 0 ? detectCodeComplexity("", language) : "simple");
  const preferSpeed = opts.preferSpeed ?? false;
  const requireJsonMode = opts.requireJsonMode ?? false;

  // Get task-specific preferences
  let candidates = TASK_MODEL_PREFERENCES[taskType] ?? DEFAULT_FALLBACK_CHAIN;

  // Filter by requirements
  if (requireJsonMode) {
    // Neither model has reliable JSON mode, but we can still try
    // Keep both in fallback chain
  }

  // Large codebase → both have 1M context, prefer speed if requested
  if (complexity === "large-codebase" || codeLength > 30000) {
    if (preferSpeed) {
      candidates = ["glm-5-3-flash", "nemotron-3-ultra-550b-a55b"];
    } else {
      candidates = ["nemotron-3-ultra-550b-a55b", "glm-5-3-flash"];
    }
  } else if (preferSpeed) {
    candidates = ["glm-5-3-flash", "nemotron-3-ultra-550b-a55b"];
  }

  // Ensure all candidates exist in registry
  candidates = candidates.filter(m => MODEL_REGISTRY[m]);

  // Return first valid candidate, or default
  return candidates[0] ?? "glm-5-3-flash";
}

/**
 * Get the full model ID for a registry key
 */
export function getModelId(key: string): string {
  return MODEL_REGISTRY[key]?.id ?? key;
}

/**
 * Get model info for a registry key
 */
export function getModelInfo(key: string): ModelInfo | undefined {
  return MODEL_REGISTRY[key];
}

/**
 * Extract the actual answer from a response that may contain reasoning/thinking tokens.
 * Many models (Nemotron, Mistral, etc.) output reasoning first, then the answer.
 */
function extractAnswer(content: string, reasoning?: string): string {
  if (content?.trim()) {
    let cleaned = content.trim();
    
    // Remove "Here's a thinking process:" style prefixes (including multi-line)
    cleaned = cleaned.replace(/^.*?(?:thinking process|reasoning|analysis):/is, "").trim();
    
    // Remove numbered thinking steps (1. 2. 3.) at start of lines
    cleaned = cleaned.replace(/^\d+\.\s+/gm, "").trim();
    
    // Remove reasoning phrases anywhere in first 500 chars
    const reasoningPatterns = [
      /^.*?here'?s a thinking process:?/is,
      /^.*?thinking process:?/is,
      /^.*?reasoning:?/is,
      /^.*?analysis:?/is,
      /^.*?let me think.*?\n/is,
      /^.*?i need to.*?\n/is,
      /^.*?step \d+:?/is,
      /^.*?first,/is,
      /^.*?to solve this.*?\n/is,
      /^.*?\d+\..*?\n.*?\d+\..*?\n/is,
    ];
    
    for (const pattern of reasoningPatterns) {
      cleaned = cleaned.replace(pattern, "").trim();
    }
    
    // If after cleaning we have JSON or array, return it
    const jsonStart = cleaned.indexOf("{");
    const arrayStart = cleaned.indexOf("[");
    if (jsonStart >= 0 || arrayStart >= 0) {
      let start = -1;
      if (jsonStart >= 0 && arrayStart >= 0) start = Math.min(jsonStart, arrayStart);
      else if (jsonStart >= 0) start = jsonStart;
      else if (arrayStart >= 0) start = arrayStart;
      
      if (start >= 0) {
        return cleaned.slice(start).trim();
      }
    }
    
    // If content looks like pure reasoning (no code/JSON), check reasoning field
    const looksLikeReasoning = 
      /thinking process|reasoning|analysis|let me think|step \d+|first,/i.test(cleaned.slice(0, 200)) &&
      !/\{.*\}|\[.*\]/.test(cleaned);
    
    if (looksLikeReasoning && reasoning?.trim()) {
      const reasonCleaned = extractAnswer(reasoning, "");
      if (reasonCleaned) return reasonCleaned;
    }
    
    return cleaned;
  }
  
  // Fallback to reasoning content
  if (reasoning?.trim()) {
    return extractAnswer(reasoning, "");
  }
  
  return "";
}

/**
 * Send a chat-completion request with automatic model selection
 */
export async function chatCompletion(opts: AIChatOptions): Promise<string> {
  if (!process.env.NVIDIA_API_KEY) {
    throw new Error("NVIDIA_API_KEY is not configured on the server");
  }

  const modelKey = selectModel(opts);
  const modelId = getModelId(modelKey);
  const modelInfo = MODEL_REGISTRY[modelKey];

  const timeoutMs = opts.timeoutMs ?? (modelInfo?.speedTier === "fast" ? 60_000 : 120_000);
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const completion = await client.chat.completions.create({
      model: modelId,
      messages: opts.messages as unknown as OpenAI.Chat.Completions.ChatCompletionMessageParam[],
      temperature: opts.temperature ?? 0,
      top_p: opts.top_p ?? 1,
      max_tokens: opts.max_tokens ?? (modelInfo?.contextWindow && modelInfo.contextWindow > 100000 ? 12288 : 4096),
      seed: opts.seed ?? 42,
      response_format: opts.jsonMode && modelInfo?.jsonModeReliable ? { type: "json_object" } : undefined,
      stream: false,
    }, { signal: controller.signal });

    clearTimeout(timeoutId);

    const choice = completion.choices[0];
    const content = choice?.message?.content ?? "";
    const reasoning = (choice?.message as unknown as { reasoning_content?: string })?.reasoning_content ?? "";
    
    const answer = extractAnswer(content, reasoning);
    
    if (!answer) {
      throw new Error("Empty response from AI");
    }
    return answer;
  } catch (err) {
    clearTimeout(timeoutId);
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error(`AI request timed out after ${timeoutMs}ms (model: ${modelId})`);
    }
    throw err;
  }
}

/**
 * Send a chat-completion request with a specific model (bypass auto-selection)
 */
export async function chatCompletionWithModel(
  modelKey: string,
  opts: AIChatOptions
): Promise<string> {
  if (!process.env.NVIDIA_API_KEY) {
    throw new Error("NVIDIA_API_KEY is not configured on the server");
  }

  const modelId = getModelId(modelKey);
  const modelInfo = MODEL_REGISTRY[modelKey];

  const timeoutMs = opts.timeoutMs ?? (modelInfo?.speedTier === "fast" ? 60_000 : 120_000);
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const completion = await client.chat.completions.create({
      model: modelId,
      messages: opts.messages as unknown as OpenAI.Chat.Completions.ChatCompletionMessageParam[],
      temperature: opts.temperature ?? 0,
      top_p: opts.top_p ?? 1,
      max_tokens: opts.max_tokens ?? (modelInfo?.contextWindow && modelInfo.contextWindow > 100000 ? 12288 : 4096),
      seed: opts.seed ?? 42,
      response_format: opts.jsonMode && modelInfo?.jsonModeReliable ? { type: "json_object" } : undefined,
      stream: false,
    }, { signal: controller.signal });

    clearTimeout(timeoutId);

    const choice = completion.choices[0];
    const content = choice?.message?.content ?? "";
    const reasoning = (choice?.message as unknown as { reasoning_content?: string })?.reasoning_content ?? "";
    
    const answer = extractAnswer(content, reasoning);
    
    if (!answer) {
      throw new Error("Empty response from AI");
    }
    return answer;
  } catch (err) {
    clearTimeout(timeoutId);
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error(`AI request timed out after ${timeoutMs}ms (model: ${modelId})`);
    }
    throw err;
  }
}

/**
 * Retry with automatic fallback chain on failure
 */
export async function chatCompletionWithFallback(
  opts: AIChatOptions,
  maxRetries = 2,
  baseDelayMs = 1000
): Promise<string> {
  const taskType = opts.taskType ?? "analyze";
  const primaryKey = selectModel(opts);
  const fallbackChain = [
    primaryKey,
    ...(TASK_MODEL_PREFERENCES[taskType] ?? DEFAULT_FALLBACK_CHAIN).filter(m => m !== primaryKey),
  ].filter((m, i, arr) => arr.indexOf(m) === i); // deduplicate

  let lastErr: Error | null = null;

  for (const modelKey of fallbackChain) {
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        return await chatCompletionWithModel(modelKey, {
          ...opts,
          timeoutMs: opts.timeoutMs ?? (MODEL_REGISTRY[modelKey]?.speedTier === "fast" ? 60_000 : 120_000),
        });
      } catch (err) {
        lastErr = err instanceof Error ? err : new Error(String(err));
        
        // Don't retry on certain errors
        if (lastErr.message.includes("timed out") && attempt < maxRetries) {
          // Retry same model on timeout
        } else if (lastErr.message.includes("Empty response") && attempt < maxRetries) {
          // Retry same model on empty response
        } else {
          // Try next model in fallback chain
          break;
        }
        
        if (attempt < maxRetries) {
          const delay = baseDelayMs * Math.pow(2, attempt);
          await new Promise((r) => setTimeout(r, delay));
        }
      }
    }
  }

  throw lastErr ?? new Error("All models failed");
}

/** Send a streaming chat-completion request (uses auto-selected model). */
export async function* streamChatCompletion(opts: AIChatOptions): AsyncGenerator<string> {
  if (!process.env.NVIDIA_API_KEY) {
    throw new Error("NVIDIA_API_KEY is not configured on the server");
  }

  const modelKey = selectModel(opts);
  const modelId = getModelId(modelKey);

  const stream = await client.chat.completions.create({
    model: modelId,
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

// Export types for external use
export type { ModelInfo };