// ---------------------------------------------------------------------------
// Anthropic Provider Implementation
// Supports Anthropic Claude API
// ---------------------------------------------------------------------------

import Anthropic from "@anthropic-ai/sdk";
import { BaseAIProvider } from "./base";
import { AIProviderConfig, AIModel, AIChatOptions } from "./types";
import { isAbortLike } from "../ai-client";

export class AnthropicProvider extends BaseAIProvider {
  protected anthropicClient: Anthropic | null = null;

  constructor(config: AIProviderConfig) {
    super({
      ...config,
      type: "anthropic",
      baseUrl: config.baseUrl || "https://api.anthropic.com",
    });
  }

  getProviderType(): string {
    return "anthropic";
  }

  getModels(): AIModel[] {
    return this.config.models.length > 0
      ? this.config.models
      : [
          {
            id: "claude-3-5-sonnet-20241022",
            name: "Claude 3.5 Sonnet",
            contextWindow: 200000,
            supportsJsonMode: true,
            speedTier: "fast",
            maxTokens: 8192,
            inputCostPer1k: 0.003,
            outputCostPer1k: 0.015,
          },
          {
            id: "claude-3-5-haiku-20241022",
            name: "Claude 3.5 Haiku",
            contextWindow: 200000,
            supportsJsonMode: true,
            speedTier: "fastest",
            maxTokens: 8192,
            inputCostPer1k: 0.0008,
            outputCostPer1k: 0.004,
          },
          {
            id: "claude-3-opus-20240229",
            name: "Claude 3 Opus",
            contextWindow: 200000,
            supportsJsonMode: true,
            speedTier: "slow",
            maxTokens: 4096,
            inputCostPer1k: 0.015,
            outputCostPer1k: 0.075,
          },
        ];
  }

  getDefaultModel(): string {
    return this.config.defaultModel || "claude-3-5-haiku-20241022";
  }

  protected getClient(): Anthropic {
    if (!this.anthropicClient) {
      this.anthropicClient = new Anthropic({
        apiKey: this.config.apiKey || process.env.ANTHROPIC_API_KEY,
        baseURL: this.config.baseUrl,
      });
    }
    return this.anthropicClient;
  }

  protected selectModelForTask(options: AIChatOptions): string {
    const { preferSpeed, complexity, codeLength } = options;
    const models = this.getModels();

    if (preferSpeed) {
      const fastModels = models.filter(m => m.speedTier === "fastest" || m.speedTier === "fast");
      if (fastModels.length > 0) return fastModels[0].id;
    }

    if (complexity === "complex" || complexity === "large-codebase" || (codeLength ?? 0) > 10000) {
      const smartModels = models.filter(m => m.contextWindow >= 200000);
      if (smartModels.length > 0) return smartModels[0].id;
    }

    const fastModels = models.filter(m => m.speedTier === "fastest" || m.speedTier === "fast");
    return fastModels[0]?.id || models[0]?.id || "claude-3-5-haiku-20241022";
  }

  protected async createChatCompletion(
    model: string,
    options: AIChatOptions,
    controller: AbortController
  ): Promise<{ choices: Array<{ message: { content: string; reasoning_content?: string } }> }> {
    const client = this.getClient();
    
    // Convert messages to Anthropic format
    const systemMessage = options.messages.find(m => m.role === "system")?.content || "";
    const messages = options.messages
      .filter(m => m.role !== "system")
      .map(m => ({ role: m.role, content: m.content }));

    const response = await client.messages.create({
      model,
      max_tokens: options.max_tokens ?? 4096,
      temperature: options.temperature ?? 0,
      top_p: options.top_p ?? 1,
      system: systemMessage,
      messages,
      stream: false,
    }, { signal: controller.signal });

    // Convert Anthropic response to OpenAI-compatible format
    return {
      choices: [{
        message: {
          content: response.content.map(c => c.text).join(""),
          reasoning_content: undefined,
        },
      }],
    } as any;
  }

  // Override chatCompletion to use Anthropic SDK
  async chatCompletion(options: AIChatOptions): Promise<string> {
    this.validateConfigOrThrow();
    const modelId = this.selectModelForTask(options);
    const model = this.getModels().find(m => m.id === modelId);

    const timeoutMs = options.timeoutMs ?? 120_000;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const completion = await this.createChatCompletion(modelId, options, controller);
      clearTimeout(timeoutId);

      const content = completion.choices[0]?.message?.content ?? "";
      
      if (!content) {
        throw new Error("Empty response from AI");
      }
      return content;
    } catch (err) {
      clearTimeout(timeoutId);
      if (isAbortLike(err)) {
        throw new Error(`AI request timed out after ${timeoutMs}ms (model: ${modelId})`);
      }
      throw err;
    }
  }

  // Override to use Anthropic SDK for streaming
  async *streamChatCompletion(options: AIChatOptions): AsyncGenerator<string> {
    this.validateConfigOrThrow();
    const modelId = this.selectModelForTask(options);
    const client = this.getClient();

    const systemMessage = options.messages.find(m => m.role === "system")?.content || "";
    const messages = options.messages
      .filter(m => m.role !== "system")
      .map(m => ({ role: m.role, content: m.content }));

    const stream = await client.messages.create({
      model: modelId,
      max_tokens: options.max_tokens ?? 4096,
      temperature: options.temperature ?? 1,
      top_p: options.top_p ?? 0.95,
      system: systemMessage,
      messages,
      stream: true,
    });

    for await (const chunk of stream) {
      if (chunk.type === "content_block_delta" && chunk.delta.type === "text_delta") {
        yield chunk.delta.text;
      }
    }
  }
}

// Convenience function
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