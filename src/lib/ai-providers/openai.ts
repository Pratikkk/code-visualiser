// ---------------------------------------------------------------------------
// OpenAI Provider Implementation
// Supports OpenAI, Azure OpenAI, and compatible APIs
// ---------------------------------------------------------------------------

import OpenAI from "openai";
import { BaseAIProvider } from "./base";
import { AIProviderConfig, AIModel, AIChatOptions } from "./types";

export class OpenAIProvider extends BaseAIProvider {
  constructor(config: AIProviderConfig) {
    super({
      ...config,
      type: "openai",
      baseUrl: config.baseUrl || "https://api.openai.com/v1",
    });
  }

  getProviderType(): string {
    return "openai";
  }

  getModels(): AIModel[] {
    // Default models - can be overridden by config
    return this.config.models.length > 0
      ? this.config.models
      : [
          {
            id: "gpt-4o",
            name: "GPT-4o",
            contextWindow: 128000,
            supportsJsonMode: true,
            speedTier: "fast",
            maxTokens: 4096,
            inputCostPer1k: 0.005,
            outputCostPer1k: 0.015,
          },
          {
            id: "gpt-4o-mini",
            name: "GPT-4o Mini",
            contextWindow: 128000,
            supportsJsonMode: true,
            speedTier: "fastest",
            maxTokens: 16384,
            inputCostPer1k: 0.00015,
            outputCostPer1k: 0.0006,
          },
          {
            id: "gpt-4-turbo",
            name: "GPT-4 Turbo",
            contextWindow: 128000,
            supportsJsonMode: true,
            speedTier: "balanced",
            maxTokens: 4096,
            inputCostPer1k: 0.01,
            outputCostPer1k: 0.03,
          },
          {
            id: "gpt-3.5-turbo",
            name: "GPT-3.5 Turbo",
            contextWindow: 16384,
            supportsJsonMode: true,
            speedTier: "fastest",
            maxTokens: 4096,
            inputCostPer1k: 0.0005,
            outputCostPer1k: 0.0015,
          },
        ];
  }

  getDefaultModel(): string {
    return this.config.defaultModel || "gpt-4o-mini";
  }

  protected selectModelForTask(options: AIChatOptions): string {
    const { taskType, preferSpeed, complexity, codeLength } = options;
    const models = this.getModels();

    // Speed preference
    if (preferSpeed) {
      const fastModels = models.filter(m => m.speedTier === "fastest" || m.speedTier === "fast");
      if (fastModels.length > 0) return fastModels[0].id;
    }

    // Complexity-based selection
    if (complexity === "complex" || complexity === "large-codebase" || (codeLength ?? 0) > 10000) {
      const smartModels = models.filter(m => m.contextWindow >= 128000);
      if (smartModels.length > 0) return smartModels[0].id;
    }

    // Default to cheapest fast model
    const fastModels = models.filter(m => m.speedTier === "fastest" || m.speedTier === "fast");
    return fastModels[0]?.id || models[0]?.id || "gpt-4o-mini";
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
      max_tokens: options.max_tokens ?? 4096,
      seed: options.seed ?? 42,
      response_format: options.jsonMode ? { type: "json_object" as const } : undefined,
      stream: false,
    }, { signal: controller.signal });
  }
}

// Convenience function to create OpenAI provider from config
export function createOpenAIProvider(config: Partial<AIProviderConfig> & { apiKey: string }): OpenAIProvider {
  return new OpenAIProvider({
    id: config.id || "openai",
    name: config.name || "OpenAI",
    type: "openai",
    apiKey: config.apiKey,
    baseUrl: config.baseUrl,
    organizationId: config.organizationId,
    models: config.models || [],
    defaultModel: config.defaultModel,
    enabled: config.enabled !== false,
  });
}