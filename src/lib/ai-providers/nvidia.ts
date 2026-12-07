// ---------------------------------------------------------------------------
// NVIDIA NIM Provider Implementation
// Supports NVIDIA Nemotron models via NIM API
// ---------------------------------------------------------------------------

import OpenAI from "openai";
import { BaseAIProvider } from "./base";
import { AIProviderConfig, AIModel, AIChatOptions } from "./types";
import { extractBalancedJsonSpan } from "../ai-json";
import { isAbortLike } from "../ai-client";

export class NvidiaProvider extends BaseAIProvider {
  constructor(config: AIProviderConfig) {
    super({
      ...config,
      type: "nvidia",
      baseUrl: config.baseUrl || "https://integrate.api.nvidia.com/v1",
    });
  }

  getProviderType(): string {
    return "nvidia";
  }

  getModels(): AIModel[] {
    return this.config.models.length > 0
      ? this.config.models
      : [
          {
            id: "z-ai/glm-5.3-flash",
            name: "GLM 5 3 Flash",
            contextWindow: 1_000_000,
            supportsJsonMode: false,
            speedTier: "fast",
            maxTokens: 12288,
            inputCostPer1k: 0,
            outputCostPer1k: 0,
          },
          {
            id: "nvidia/nemotron-3-ultra-550b-a55b",
            name: "Nemotron 3 Ultra 550B-A55B",
            contextWindow: 1_000_000,
            supportsJsonMode: false,
            speedTier: "slow",
            maxTokens: 12288,
            inputCostPer1k: 0,
            outputCostPer1k: 0,
          },
        ];
  }

  getDefaultModel(): string {
    return this.config.defaultModel || "z-ai/glm-5.3-flash";
  }

  protected selectModelForTask(options: AIChatOptions): string {
    const { preferSpeed, complexity, codeLength } = options;
    const models = this.getModels();

    if (preferSpeed) {
      const fastModels = models.filter(m => m.speedTier === "fast");
      if (fastModels.length > 0) return fastModels[0].id;
    }

    if (complexity === "complex" || complexity === "large-codebase" || (codeLength ?? 0) > 10000) {
      const smartModels = models.filter(m => m.contextWindow >= 1_000_000);
      if (smartModels.length > 0) return smartModels[0].id;
    }

    const fastModels = models.filter(m => m.speedTier === "fast");
    return fastModels[0]?.id || models[0]?.id || "z-ai/glm-5.3-flash";
  }

  protected async createChatCompletion(
    model: string,
    options: AIChatOptions,
    controller: AbortController
  ): Promise<OpenAI.Chat.Completions.ChatCompletion> {
    const client = this.getClient();
    return client.chat.completions.create({
      model,
      messages: options.messages as unknown as OpenAI.Chat.Completions.ChatCompletionMessageParam[],
      temperature: options.temperature ?? 0,
      top_p: options.top_p ?? 1,
      max_tokens: options.max_tokens ?? (options.taskType === "analyze" ? 12288 : 4096),
      seed: options.seed ?? 42,
      response_format: options.jsonMode ? { type: "json_object" as const } : undefined,
      stream: false,
    }, { signal: controller.signal });
  }

  // Override to use NVIDIA-specific extraction
  protected extractAnswer(content: string, reasoning?: string): string {
    if (content?.trim()) {
      const trimmed = content.trim();

      if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
        return trimmed;
      }

      const span = extractBalancedJsonSpan(trimmed);
      if (span) return span.trim();

      return trimmed;
    }

    if (reasoning?.trim()) {
      return reasoning.trim();
    }

    return "";
  }
}

// Convenience function
export function createNvidiaProvider(config: { apiKey: string } & Partial<AIProviderConfig>): NvidiaProvider {
  return new NvidiaProvider({
    id: config.id || "nvidia",
    name: config.name || "NVIDIA NIM",
    type: "nvidia",
    apiKey: config.apiKey,
    baseUrl: config.baseUrl,
    models: config.models || [],
    defaultModel: config.defaultModel,
    enabled: config.enabled !== false,
  });
}