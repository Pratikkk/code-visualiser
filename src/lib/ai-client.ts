// ---------------------------------------------------------------------------
// AI client: Unified AI client with provider abstraction
// Supports multiple providers (OpenAI, Anthropic, NVIDIA, custom)
// Users can bring their own API keys (BYOK)
// ---------------------------------------------------------------------------

import { getProviderRegistry } from "@/lib/ai-providers/registry";
import { extractBalancedJsonSpan } from "@/lib/ai-json";

// Re-export types from ai-providers
export type { AIMessage, AIChatOptions, ModelInfo, AIProvider, AIModel, AIProviderConfig, UserAIConfig, AIProviderConfig } from "@/lib/ai-providers/types";
export { MODEL_REGISTRY, DEFAULT_FALLBACK_CHAIN, TASK_MODEL_PREFERENCES, getModelId, getModelInfo, estimateCodeTokens, detectCodeComplexity, selectModel, chatCompletion, chatCompletionWithModel, chatCompletionWithFallback, streamChatCompletion, getCachedAnalyze, setCachedAnalyze, estimateCodeTokens, detectCodeComplexity, selectModel, extractBalancedJsonSpan } from "@/lib/ai-providers/types";
export { getProviderRegistry, resetProviderRegistry, providerTemplates } from "@/lib/ai-providers/registry";

// Re-export from ai-json for backward compatibility
export { extractBalancedJsonSpan } from "@/lib/ai-json";
export { isAbortLike } from "./ai-client";

function isAbortLike(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  if (
    err.name === "AbortError" ||
    err.name === "APIUserAbortError" ||
    err.name === "APIConnectionTimeoutError"
  ) {
    return true;
  }
  if (/abort|timed out/i.test(err.message)) return true;
  const cause = (err as { cause?: unknown }).cause;
  return (
    cause instanceof Error &&
    (cause.name === "AbortError" || /abort|timed out/i.test(cause.message))
  );
}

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
  // This is a synchronous function that returns a model key
  // The actual model resolution happens in the provider
  // This is kept for backward compatibility
  const taskType = opts.taskType ?? "analyze";
  const codeLength = opts.codeLength ?? 0;
  const language = opts.language ?? "javascript";
  const complexity = opts.complexity ?? (codeLength > 0 ? detectCodeComplexity("", language) : "simple");
  const preferSpeed = opts.preferSpeed ?? false;
  const requireJsonMode = opts.requireJsonMode ?? false;

  // Get task-specific preferences (fallback models)
  const candidates = opts.taskType ? 
    (TASK_MODEL_PREFERENCES[opts.taskType] ?? ["glm-5-3-flash", "nemotron-3-ultra-550b-a55b"]) :
    ["glm-5-3-flash", "nemotron-3-ultra-550b-a55b"];

  return candidates[0] ?? "glm-5-3-flash";
}

/**
 * Extract the actual answer from a response that may contain reasoning/thinking tokens.
 * Many models (Nemotron, Mistral, etc.) output reasoning first, then the answer.
 *
 * Instead of regex-stripping "reasoning-sounding" prose (which could mangle
 * legitimate answers), this extracts the first *balanced* JSON span when one
 * exists and otherwise returns the content untouched. Callers still validate
 * the parsed result, so nothing malformed slips through here.
 */
function extractAnswer(content: string, reasoning?: string): string {
  if (content?.trim()) {
    const trimmed = content.trim();

    // If the content already starts with JSON, use it as-is.
    if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
      return trimmed;
    }

    // Otherwise try to lift a balanced JSON span out of surrounding prose.
    const span = extractBalancedJsonSpan(trimmed);
    if (span) return span.trim();

    return trimmed;
  }

  // Fallback to reasoning content when the answer field is empty
  if (reasoning?.trim()) {
    return reasoning.trim();
  }

  return "";
}

/**
 * Send a chat-completion request using the configured provider
 */
export async function chatCompletion(opts: AIChatOptions): Promise<string> {
  const registry = await getProviderRegistry();
  
  // Determine which provider to use
  const providerId = opts.providerId || (await getProviderRegistry()).getDefaultProvider()?.id;
  if (!providerId) {
    throw new Error("No AI provider configured. Please add an AI provider in settings.");
  }

  const provider = (await getProviderRegistry()).getProvider(providerId);
  if (!provider || !provider.isAvailable()) {
    throw new Error(`AI provider '${providerId}' is not available or not configured`);
  }

  const modelId = opts.modelId || provider.getDefaultModel();
  
  const timeoutMs = opts.timeoutMs ?? 120_000;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const completion = await provider.chatCompletion({
      ...opts,
      model: opts.modelId || provider.getDefaultModel(),
    }, controller);

    clearTimeout(timeoutId);
    return completion;
  } catch (err) {
    clearTimeout(timeoutId);
    if (isAbortLike(err)) {
      throw new Error(`AI request timed out after ${timeoutMs}ms`);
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
  const registry = await getProviderRegistry();
  const providerId = opts.providerId || (await getProviderRegistry()).getDefaultProvider()?.id;
  
  if (!providerId) {
    throw new Error("No AI provider configured. Please add an AI provider in settings.");
  }

  const provider = registry.getProvider(providerId);
  if (!provider || !provider.isAvailable()) {
    throw new Error(`AI provider is not available or not configured`);
  }

  return provider.chatCompletionWithModel(modelKey, {
    ...opts,
    timeoutMs: opts.timeoutMs ?? 120_000,
  });
}

/**
 * Retry with automatic fallback chain on failure
 */
export async function chatCompletionWithFallback(
  opts: AIChatOptions,
  maxRetries = 2,
  baseDelayMs = 1000
): Promise<string> {
  const registry = await getProviderRegistry();
  const providerId = opts.providerId || registry.getDefaultProvider()?.id;
  
  if (!providerId) {
    throw new Error("No AI provider configured. Please add an AI provider in settings.");
  }

  const provider = registry.getProvider(providerId);
  if (!provider || !provider.isAvailable()) {
    throw new Error(`AI provider is not available or not configured`);
  }

  // Use provider's built-in fallback chain
  return provider.chatCompletionWithFallback(opts, 1, 1000);
}

/** Send a streaming chat-completion request (uses auto-selected model). */
export async function* streamChatCompletion(opts: AIChatOptions): AsyncGenerator<string> {
  const registry = await getProviderRegistry();
  const providerId = opts.providerId || registry.getDefaultProvider()?.id;
  
  if (!providerId) {
    throw new Error("No AI provider configured. Please add an AI provider in settings.");
  }

  const provider = registry.getProvider(providerId);
  if (!provider || !provider.isAvailable()) {
    throw new Error(`AI provider is not available or not configured`);
  }

  const modelId = opts.modelId || provider.getDefaultModel();
  
  for await (const chunk of provider.streamChatCompletion({
    ...opts,
    model: modelId,
  })) {
    yield chunk;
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

import { getProviderRegistry } from "@/lib/ai-providers/registry";
import { extractBalancedJsonSpan } from "@/lib/ai-json";

export { extractBalancedJsonSpan } from "@/lib/ai-json";
export { isAbortLike } from "./ai-client";

function isAbortLike(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  if (
    err.name === "AbortError" ||
    err.name === "APIUserAbortError" ||
    err.name === "APIConnectionTimeoutError"
  ) {
    return true;
  }
  if (/abort|timed out/i.test(err.message)) return true;
  const cause = (err as { cause?: unknown }).cause;
  return (
    cause instanceof Error &&
    (cause.name === "AbortError" || /abort|timed out/i.test(cause.message))
  );
}

function extractBalancedJsonSpan(text: string): string | null {
  let attempts = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch !== "{" && ch !== "[") continue;
    if (++attempts > 20) return null;
    const span = balancedSpanFrom(text, i);
    if (span) return span;
  }
  return null;
}

function balancedSpanFrom(text: string, open: number): string | null {
  const stack: string[] = [];
  let inStr = false;
  let quote = "";
  let esc = false;
  for (let i = open; i < text.length; i++) {
    const ch = text[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === "\\") esc = true;
      else if (ch === quote) inStr = false;
      continue;
    }
    if (ch === '"' || ch === "'") {
      inStr = true;
      quote = ch;
      continue;
    }
    if (ch === "{" || ch === "[") stack.push(ch);
    else if (ch === "}" || ch === "]") {
      const opener = stack.pop();
      if (!opener) return null;
      if ((opener === "{" && ch === "}") || (opener === "[" && ch === "]")) {
        if (stack.length === 0) return text.slice(open, i + 1);
      } else {
        return null;
      }
    }
  }
  return null;
}

// Re-export from ai-json for backward compatibility
export { extractBalancedJsonSpan } from "@/lib/ai-json";
export { isAbortLike } from "./ai-client";

function isAbortLike(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  if (
    err.name === "AbortError" ||
    err.name === "APIUserAbortError" ||
    err.name === "APIConnectionTimeoutError"
  ) {
    return true;
  }
  if (/abort|timed out/i.test(err.message)) return true;
  const cause = (err as { cause?: unknown }).cause;
  return (
    cause instanceof Error &&
    (cause.name === "AbortError" || /abort|timed out/i.test(cause.message))
  );
}

function extractBalancedJsonSpan(text: string): string | null {
  let attempts = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch !== "{" && ch !== "[") continue;
    if (++attempts > 20) return null;
    const span = balancedSpanFrom(text, i);
    if (span) return span;
  }
  return null;
}

function balancedSpanFrom(text: string, open: number): string | null {
  const stack: string[] = [];
  let inStr = false;
  let quote = "";
  let esc = false;
  for (let i = open; i < text.length; i++) {
    const ch = text[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === "\\") esc = true;
      else if (ch === quote) inStr = false;
      continue;
    }
    if (ch === '"' || ch === "'") {
      inStr = true;
      quote = ch;
      continue;
    }
    if (ch === "{" || ch === "[") stack.push(ch);
    else if (ch === "}" || ch === "]") {
      const opener = stack.pop();
      if (!opener) return null;
      if ((opener === "{" && ch === "}") || (opener === "[" && ch === "]")) {
        if (stack.length === 0) return text.slice(open, i + 1);
      } else {
        return null;
      }
    }
  }
  return null;
}

// Re-export from ai-json for backward compatibility
export { extractBalancedJsonSpan } from "@/lib/ai-json";
export { isAbortLike } from "./ai-client";

// Re-export types
export type { AIMessage, AIChatOptions, ModelInfo } from "@/lib/ai-providers/types";
export { MODEL_REGISTRY, DEFAULT_FALLBACK_CHAIN, TASK_MODEL_PREFERENCES, getModelId, getModelInfo, estimateCodeTokens, detectCodeComplexity, selectModel, chatCompletion, chatCompletionWithModel, chatCompletionWithFallback, streamChatCompletion, getCachedAnalyze, setCachedAnalyze, estimateCodeTokens, detectCodeComplexity, selectModel, extractBalancedJsonSpan } from "@/lib/ai-providers/types";
export { getProviderRegistry, resetProviderRegistry, providerTemplates } from "@/lib/ai-providers/registry";
export type { AIProvider, AIModel, AIProviderConfig, UserAIConfig, AIChatOptions, AIMessage, ModelInfo, AIProviderConfig } from "@/lib/ai-providers/types";
export { getProviderRegistry, resetProviderRegistry, providerTemplates } from "@/lib/ai-providers/registry";
export type { AIProvider, AIModel, AIProviderConfig, UserAIConfig, AIChatOptions, AIMessage, ModelInfo, AIProviderConfig } from "@/lib/ai-providers/types";