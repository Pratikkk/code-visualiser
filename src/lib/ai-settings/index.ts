// ---------------------------------------------------------------------------
// AI settings: localStorage-backed BYOK config + headers helper.
// ---------------------------------------------------------------------------

"use client";

export interface AISettings {
  apiKey: string;
  baseUrl: string;
  model: string;
}

export const DEFAULT_AI_BASE_URL = "https://integrate.api.nvidia.com/v1";

const STORAGE_KEY = "code-visualiser.ai-settings";

function getDefaults(): AISettings {
  return { apiKey: "", baseUrl: DEFAULT_AI_BASE_URL, model: "" };
}

export function loadAISettings(): AISettings {
  if (typeof window === "undefined") return getDefaults();
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return getDefaults();
    const parsed = JSON.parse(stored);
    return { apiKey: parsed.apiKey ?? "", baseUrl: parsed.baseUrl ?? DEFAULT_AI_BASE_URL, model: parsed.model ?? "" };
  } catch { return getDefaults(); }
}

export function saveAISettings(settings: AISettings): void {
  if (typeof window === "undefined") return;
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(settings)); } catch {}
}

export function clearAISettings(): void {
  if (typeof window === "undefined") return;
  try { localStorage.removeItem(STORAGE_KEY); } catch {}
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