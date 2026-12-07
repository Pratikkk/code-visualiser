// ---------------------------------------------------------------------------
// Base AI Provider Implementation
// ---------------------------------------------------------------------------

import OpenAI from "openai";
import {
  AIProvider,
  AIProviderConfig,
  AIModel,
  AIChatOptions,
  AIMessage,
} from "./types";
import { extractBalancedJsonSpan } from "../ai-json";
import { isAbortLike } from "../ai-client";

export abstract class BaseAIProvider implements AIProvider {
  protected config: AIProviderConfig;
  protected client: OpenAI | null = null;

  constructor(config: AIProviderConfig) {
    this.config = config;
  }

  abstract getModels(): AIModel[];
  abstract getDefaultModel(): string;
  abstract getProviderType(): string;

  get id(): string {
    return this.config.id;
  }

  get name(): string {
    return this.config.name;
  }

  get type(): string {
    return this.getProviderType();
  }

  protected getClient(): OpenAI {
    if (!this.client) {
      this.client = new OpenAI({
        apiKey: this.config.apiKey || process.env.OPENAI_API_KEY,
        baseURL: this.config.baseUrl,
        organization: this.config.organizationId,
        // No client-level timeout - per-call AbortControllers handle deadlines
      });
    }
    return this.client;
  }

  protected abstract createChatCompletion(
    model: string,
    options: AIChatOptions,
    controller: AbortController
  ): Promise<OpenAI.Chat.Completions.ChatCompletion>;

  protected extractAnswer(content: string, reasoning?: string): string {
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

  async chatCompletion(options: AIChatOptions): Promise<string> {
    this.validateConfigOrThrow();
    const modelId = options.taskType ? this.selectModelForTask(options) : this.getDefaultModel();
    const model = this.getModels().find(m => m.id === modelId);

    const timeoutMs = options.timeoutMs ?? (model?.speedTier === "fast" || model?.speedTier === "fastest" ? 60_000 : 120_000);
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const completion = await this.createChatCompletion(modelId, {
        ...options,
        modelId,
      }, controller);

      clearTimeout(timeoutId);

      const choice = completion.choices[0];
      const content = choice?.message?.content ?? "";
      const reasoning = (choice?.message as unknown as { reasoning_content?: string })?.reasoning_content ?? "";

      const answer = this.extractAnswer(content, reasoning);

      if (!answer) {
        throw new Error("Empty response from AI");
      }
      return answer;
    } catch (err) {
      clearTimeout(timeoutId);
      if (isAbortLike(err)) {
        throw new Error(`AI request timed out after ${timeoutMs}ms (model: ${modelId})`);
      }
      throw err;
    }
  }

  async chatCompletionWithModel(modelId: string, options: AIChatOptions): Promise<string> {
    this.validateConfigOrThrow();
    const model = this.getModels().find(m => m.id === modelId);
    if (!model) {
      throw new Error(`Model ${modelId} not found in provider ${this.config.id}`);
    }

    const timeoutMs = options.timeoutMs ?? (model?.speedTier === "fast" || model?.speedTier === "fastest" ? 60_000 : 120_000);
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const completion = await this.createChatCompletion(modelId, {
        ...options,
        modelId,
      }, controller);

      clearTimeout(timeoutId);

      const choice = completion.choices[0];
      const content = choice?.message?.content ?? "";
      const reasoning = (choice?.message as unknown as { reasoning_content?: string })?.reasoning_content ?? "";

      const answer = this.extractAnswer(content, reasoning);

      if (!answer) {
        throw new Error("Empty response from AI");
      }
      return answer;
    } catch (err) {
      clearTimeout(timeoutId);
      if (isAbortLike(err)) {
        throw new Error(`AI request timed out after ${timeoutMs}ms (model: ${modelId})`);
      }
      throw err;
    }
  }

  async *streamChatCompletion(options: AIChatOptions): AsyncGenerator<string> {
    this.validateConfigOrThrow();
    const modelId = options.taskType ? this.selectModelForTask(options) : this.getDefaultModel();
    const client = this.getClient();

    const stream = await client.chat.completions.create({
      model: modelId,
      messages: options.messages as unknown as OpenAI.Chat.Completions.ChatCompletionMessageParam[],
      temperature: options.temperature ?? 1,
      top_p: options.top_p ?? 0.95,
      max_tokens: options.max_tokens ?? 16384,
      seed: options.seed ?? 42,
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

  protected abstract selectModelForTask(options: AIChatOptions): string;

  validateConfig(): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    if (!this.config.apiKey && !process.env.OPENAI_API_KEY && !process.env.NVIDIA_API_KEY && !process.env.ANTHROPIC_API_KEY) {
      errors.push("No API key configured for provider");
    }

    if (this.config.models.length === 0) {
      errors.push("No models configured for provider");
    }

    if (this.config.enabled === false) {
      errors.push("Provider is disabled");
    }

    return { valid: errors.length === 0, errors };
  }

  protected validateConfigOrThrow(): void {
    const { valid, errors } = this.validateConfig();
    if (!valid) {
      throw new Error(`Provider ${this.config.id} configuration invalid: ${errors.join(", ")}`);
    }
  }

  isAvailable(): boolean {
    return this.validateConfig().valid;
  }

  async chatCompletionWithFallback(
    options: AIChatOptions,
    maxRetries = 2,
    baseDelayMs = 1000
  ): Promise<string> {
    const primaryModel = this.selectModelForTask(options);
    const fallbackModels = this.getFallbackChain(options).filter(m => m !== primaryModel);

    let lastErr: Error | null = null;

    // Try primary model first
    try {
      return await this.chatCompletionWithModel(primaryModel, options);
    } catch (err) {
      if (isAbortLike(err)) {
        // fall through to fallback
      } else if (err instanceof Error && err.message.includes("Empty response")) {
        // try once more
        try {
          return await this.chatCompletionWithModel(primaryModel, options);
        } catch {
          // fall through
        }
      } else {
        // other errors, proceed to fallback
      }
    }

    // Try fallback models
    for (const modelKey of fallbackModels) {
      try {
        return await this.chatCompletionWithModel(modelKey, {
          ...options,
          timeoutMs: 60_000,
        });
      } catch (err) {
        if (isAbortLike(err)) {
          break; // Try next model
        }
        if (err instanceof Error && err.message.includes("Empty response")) {
          continue; // Try next model
        }
        // Other errors, try next model
      }
    }

    throw lastErr ?? new Error("All models failed");
  }

  protected getFallbackChain(options: AIChatOptions): string[] {
    // Default fallback - can be overridden by subclasses
    return this.getModels()
      .filter(m => m.id !== this.selectModelForTask({ ...options, taskType: undefined }))
      .map(m => m.id);
  }
}