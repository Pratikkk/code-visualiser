// ---------------------------------------------------------------------------
// Anthropic Provider Implementation
// ---------------------------------------------------------------------------

import Anthropic from "@anthropic-ai/sdk";
import { BaseAIProvider } from "./base";
import { AIProviderConfig, AIModel, AIChatOptions } from "./types";

export class AnthropicProvider extends BaseAIProvider {
  private anthropic: Anthropic | null = null;

  constructor(config: AIProviderConfig) {
    super({ ...config, type: "anthropic", baseUrl: config.baseUrl || "https://api.anthropic.com" });
  }

  getProviderType(): string { return "anthropic"; }

  getModels(): AIModel[] {
    return this.config.models.length > 0 ? this.config.models : [
      { id: "claude-3-5-haiku-20241022", name: "Claude 3.5 Haiku", contextWindow: 200_000, supportsJsonMode: true, speedTier: "fast", maxTokens: 8_192, inputCostPer1k: 0.25, outputCostPer1k: 1.25 },
      { id: "claude-3-5-sonnet-20241022", name: "Claude 3.5 Sonnet", contextWindow: 200_000, supportsJsonMode: true, speedTier: "balanced", maxTokens: 8_192, inputCostPer1k: 3.00, outputCostPer1k: 15.00 },
      { id: "claude-3-opus-20240229", name: "Claude 3 Opus", contextWindow: 200_000, supportsJsonMode: true, speedTier: "slow", maxTokens: 4_096, inputCostPer1k: 15.00, outputCostPer1k: 75.00 },
    ];
  }

  getDefaultModel(): string { return this.config.defaultModel || "claude-3-5-haiku-20241022"; }

  protected getClient(): Anthropic {
    if (!this.anthropic) {
      this.anthropic = new Anthropic({
        apiKey: this.config.apiKey,
        baseURL: this.config.baseUrl,
      });
    }
    return this.anthropic;
  }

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
    return fastModels[0]?.id || models[0]?.id || "claude-3-5-haiku-20241022";
  }

  protected async createChatCompletion(
    model: string,
    options: AIChatOptions,
    controller: AbortController
  ): Promise<{ choices: { message: { content: string; reasoning_content?: string } }[] }> {
    const client = this.getClient();
    const systemMsg = options.messages.find(m => m.role === "system");
    const userMsgs = options.messages.filter(m => m.role !== "system");

    const response = await client.messages.create({
      model,
      system: systemMsg?.content,
      messages: userMsgs.map(m => ({ role: m.role as "user" | "assistant", content: m.content })),
      temperature: options.temperature ?? 0,
      max_tokens: options.max_tokens ?? (options.taskType === "analyze" ? 12_288 : 4_096),
      stream: false,
    }, { signal: controller.signal });

    return {
      choices: [{
        message: {
          content: response.content[0]?.type === "text" ? response.content[0].text : "",
          reasoning_content: undefined,
        }
      }]
    };
  }
}

export function createAnthropicProvider(config: { apiKey: string } & Partial<AIProviderConfig>): AnthropicProvider {
  return new AnthropicProvider({
    id: config.id || "anthropic",
    name: config.name || "Anthropic",
    type: "anthropic",
    apiKey: config.apiKey,
    baseUrl: config.baseUrl,
    models: config.models || [],
    defaultModel: config.defaultModel,
    enabled: config.enabled !== false,
  });
}