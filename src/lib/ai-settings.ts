"use client";

import { createOpenAIProvider } from "@/lib/ai-providers/openai";

export interface AISettings {
  apiKey: string;
  baseUrl: string;
  model: string;
}

export const DEFAULT_AI_BASE_URL = "https://integrate.api.nvidia.com/v1";

const STORAGE_KEY = "code-visualiser.ai-settings";
const REGISTRY_STORAGE_KEY = "ai-config";

function getDefaults(): AISettings {
  return {
    apiKey: "",
    baseUrl: DEFAULT_AI_BASE_URL,
    model: "",
  };
}

export function loadAISettings(): AISettings {
  if (typeof window === "undefined") {
    return getDefaults();
  }
  try {
    // First try the multi-provider registry config
    const stored = localStorage.getItem(REGISTRY_STORAGE_KEY);
    if (stored) {
      const parsed = JSON.parse(stored);
      const defaultProviderId = parsed.defaultProviderId;
      const providers = parsed.providers || {};
      if (defaultProviderId && providers[defaultProviderId]) {
        const p = providers[defaultProviderId];
        return {
          apiKey: p.apiKey ?? "",
          baseUrl: p.baseUrl ?? DEFAULT_AI_BASE_URL,
          model: p.defaultModel ?? "",
        };
      }
    }
    // Fall back to single-provider settings
    const legacy = localStorage.getItem(STORAGE_KEY);
    if (!legacy) return getDefaults();
    const parsed = JSON.parse(legacy);
    return {
      apiKey: parsed.apiKey ?? "",
      baseUrl: parsed.baseUrl ?? DEFAULT_AI_BASE_URL,
      model: parsed.model ?? "",
    };
  } catch {
    return getDefaults();
  }
}

export function saveAISettings(settings: AISettings): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore quota/privacy errors
  }
}

export function clearAISettings(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export function hasAISettings(): boolean {
  const s = loadAISettings();
  return Boolean(s.apiKey || s.baseUrl || s.model);
}

export function buildAIHeaders(): Record<string, string> {
  const s = loadAISettings();
  const headers: Record<string, string> = {};
  if (s.apiKey) headers["x-ai-key"] = s.apiKey;
  if (s.baseUrl) headers["x-ai-base-url"] = s.baseUrl;
  if (s.model) headers["x-ai-model"] = s.model;
  return headers;
}

// ---------------------------------------------------------------------------
// Server-side helpers: extract BYOK config from request headers
// ---------------------------------------------------------------------------

export interface AIConfigFromHeaders {
  apiKey: string;
  baseUrl: string;
  model: string;
}

export function getAIConfigFromHeaders(headers: Headers | Record<string, string>): AIConfigFromHeaders {
  const h = headers instanceof Headers ? Object.fromEntries(headers.entries()) : headers;
  return {
    apiKey: h["x-ai-key"] || "",
    baseUrl: h["x-ai-base-url"] || "",
    model: h["x-ai-model"] || "",
  };
}

export function createProviderFromHeaders(headers: Headers | Record<string, string>) {
  const config = getAIConfigFromHeaders(headers);
  if (!config.apiKey && !config.baseUrl) return null;
  return createOpenAIProvider({
    id: "custom-byok",
    name: "Custom (BYOK)",
    type: "custom",
    apiKey: config.apiKey || "not-required",
    baseUrl: config.baseUrl || DEFAULT_AI_BASE_URL,
    defaultModel: config.model || undefined,
    models: [],
    enabled: true,
  });
}