// ---------------------------------------------------------------------------
// OpenAI Provider Implementation
// ---------------------------------------------------------------------------

import { BaseAIProvider } from "./base";
import { AIProviderConfig, AIModel, AIChatOptions } from "./types";

export class OpenAIProvider extends BaseAIProvider {
  constructor(config: AIProviderConfig) {
    super({ ...config, type: "openai", baseUrl: config.baseUrl || "https://api.openai.com/v1" });
  }

  getProviderType(): string { return "openai"; }

  getModels(): AIModel[] {
    return this.config.models.length > 0 ? this.config.models : [
      { id: "gpt-4o-mini", name: "GPT-4o Mini", contextWindow: 128_000, supportsJsonMode: true, speedTier: "fast", maxTokens: 16_384, inputCostPer1k: 0.15, outputCostPer1k: 0.60 },
      { id: "gpt-4o", name: "GPT-4o", contextWindow: 128_000, supportsJsonMode: true, speedTier: "balanced", maxTokens: 16_384, inputCostPer1k: 2.50, outputCostPer1k: 10.00 },
      { id: "gpt-3.5-turbo", name: "GPT-3.5 Turbo", contextWindow: 16_384, supportsJsonMode: true, speedTier: "fast", maxTokens: 4_096, inputCostPer1k: 0.50, outputCostPer1k: 1.50 },
    ];
  }

  getDefaultModel(): string { return this.config.defaultModel || "gpt-4o-mini"; }

  protected selectModelForTask(options: AIChatOptions): string {
    const { preferSpeed, complexity, codeLength } = options;
    const models = this.getModels();

    if (preferSpeed) {
      const fastModels = models.filter(m => m.speedTier === "fast");
      if (fastModels.length > 0) return fastModels[0].id;
    }

    if (complexity === "complex" || complexity === "large-codebase" || (codeLength ?? 0) > 10000) {
      const smartModels = models.filter(m => m.contextWindow >= 100_000);
      if (smartModels.length > 0) return smartModels[0].id;
    }

    const fastModels = models.filter(m => m.speedTier === "fast");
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
      max_tokens: options.max_tokens ?? (options.taskType === "analyze" ? 12_288 : 4_096),
      seed: options.seed ?? 42,
      response_format: options.jsonMode ? { type: "json_object" as const } : undefined,
      stream: false,
    }, { signal: controller.signal });
  }
}

export function createOpenAIProvider(config: { apiKey: string } & Partial<AIProviderConfig>): OpenAIProvider {
  return new OpenAIProvider({
    id: config.id || "openai",
    name: config.name || "OpenAI",
    type: "openai",
    apiKey: config.apiKey,
    baseUrl: config.baseUrl,
    models: config.models || [],
    defaultModel: config.defaultModel,
    enabled: config.enabled !== false,
  });
}