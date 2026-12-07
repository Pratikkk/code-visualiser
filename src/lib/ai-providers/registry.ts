// ---------------------------------------------------------------------------
// Provider Registry
// Manages all AI providers and allows user configuration
// ---------------------------------------------------------------------------

import { AIProvider, AIProviderConfig, AIProviderConfig, AIModel, UserAIConfig, DEFAULT_AI_CONFIG, ProviderRegistry } from "./types";
import { OpenAIProvider, createOpenAIProvider } from "./openai";
import { AnthropicProvider, createAnthropicProvider } from "./anthropic";
import { NvidiaProvider, createNvidiaProvider } from "./nvidia";

type ProviderFactory = (config: AIProviderConfig) => AIProvider;

const PROVIDER_FACTORIES: Record<string, ProviderFactory> = {
  openai: (config) => new (require("./openai").OpenAIProvider)(config),
  anthropic: (config) => new (require("./anthropic").AnthropicProvider)(config),
  nvidia: (config) => new (require("./nvidia").NvidiaProvider)(config),
  custom: (config) => {
    // Default to OpenAI-compatible for custom providers
    return new (require("./openai").OpenAIProvider)(config);
  },
};

export class ProviderRegistryImpl implements ProviderRegistry {
  private providers: Map<string, AIProvider> = new Map();
  private configs: Map<string, AIProviderConfig> = new Map();
  private defaultProviderId: string | undefined;
  private userConfig: UserAIConfig;

  constructor(initialConfig?: UserAIConfig) {
    this.userConfig = { ...DEFAULT_AI_CONFIG, ...initialConfig };
    this.defaultProviderId = this.userConfig.defaultProviderId;
    this.loadUserConfig();
  }

  private loadUserConfig(): void {
    // Load providers from user config
    for (const [id, config] of Object.entries(this.userConfig.providers)) {
      this.registerProviderConfig(config);
    }
    this.defaultProviderId = this.userConfig.defaultProviderId;
  }

  private saveUserConfig(): void {
    this.userConfig.providers = Object.fromEntries(
      Array.from(this.configs.entries()).map(([id, config]) => [id, config])
    );
    this.userConfig.defaultProviderId = this.defaultProviderId;
    
    // Persist to localStorage on client side
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem("ai-config", JSON.stringify(this.userConfig));
      } catch (e) {
        console.warn("Failed to save AI config to localStorage:", e);
      }
    }
  }

  registerProviderConfig(config: AIProviderConfig): AIProvider {
    // Validate config
    if (!config.id) throw new Error("Provider config must have an id");
    if (!config.name) throw new Error("Provider config must have a name");
    if (!config.type) throw new Error("Provider config must have a type");

    const factory = PROVIDER_FACTORIES[config.type];
    if (!factory) {
      throw new Error(`Unknown provider type: ${config.type}`);
    }

    const provider = factory(config);
    this.providers.set(config.id, provider);
    this.configs.set(config.id, config);
    this.saveUserConfig();
    return provider;
  }

  unregister(providerId: string): void {
    this.providers.delete(providerId);
    this.configs.delete(providerId);
    if (this.defaultProviderId === providerId) {
      this.defaultProviderId = this.providers.keys().next().value;
    }
    this.saveUserConfig();
  }

  getProvider(providerId: string): AIProvider | undefined {
    return this.providers.get(providerId);
  }

  getAllProviders(): AIProvider[] {
    return Array.from(this.providers.values());
  }

  getEnabledProviders(): AIProvider[] {
    return Array.from(this.providers.values()).filter(p => p.isAvailable());
  }

  getDefaultProvider(): AIProvider | undefined {
    if (this.defaultProviderId) {
      return this.providers.get(this.defaultProviderId);
    }
    // Return first available provider
    return this.getEnabledProviders()[0];
  }

  setDefaultProvider(providerId: string): void {
    if (!this.providers.has(providerId)) {
      throw new Error(`Provider ${providerId} not found`);
    }
    this.defaultProviderId = providerId;
    this.saveUserConfig();
  }

  // Register a provider instance directly (for programmatic use)
  register(provider: AIProvider): void {
    this.providers.set(provider.id, provider);
    this.configs.set(provider.id, {
      id: provider.id,
      name: provider.name,
      type: provider.type,
      models: provider.getModels(),
      defaultModel: provider.getDefaultModel(),
      enabled: true,
    });
    this.saveUserConfig();
  }

  // Get configuration for a provider
  getConfig(providerId: string): AIProviderConfig | undefined {
    return this.configs.get(providerId);
  }

  // Update provider configuration
  updateConfig(providerId: string, updates: Partial<AIProviderConfig>): void {
    const existing = this.configs.get(providerId);
    if (!existing) throw new Error(`Provider ${providerId} not found`);

    const updated = { ...existing, ...updates };
    this.configs.set(providerId, updated);

    // Recreate provider with new config
    const factory = PROVIDER_FACTORIES[updated.type];
    if (!factory) throw new Error(`Unknown provider type: ${updated.type}`);

    const newProvider = factory(updated);
    this.providers.set(providerId, newProvider);
    this.saveUserConfig();
  }

  // Get all provider configs
  getAllConfigs(): AIProviderConfig[] {
    return Array.from(this.configs.values());
  }

  // Get the full user config
  getUserConfig(): UserAIConfig {
    return { ...this.userConfig };
  }

  // Update user preferences
  updatePreferences(preferences: Partial<UserAIConfig["preferences"]>): void {
    this.userConfig.preferences = { ...this.userConfig.preferences, ...preferences };
  }

  // Smart model selection across all providers
  async selectBestModel(options: {
    taskType?: "analyze" | "explain" | "quiz" | "complexity" | "chat";
    preferSpeed?: boolean;
    preferQuality?: boolean;
    maxCost?: number;
    requiredContextWindow?: number;
    requiredJsonMode?: boolean;
  }): Promise<{ providerId: string; modelId: string } | null> {
    const providers = this.getEnabledProviders();
    let bestModel: { providerId: string; model: AIModel; score: number } | null = null;

    for (const provider of providers) {
      const models = provider.getModels();
      for (const model of models) {
        // Filter by requirements
        if (options.requiredContextWindow && model.contextWindow < options.requiredContextWindow) continue;
        if (options.requiredJsonMode && !model.supportsJsonMode) continue;
        if (options.maxCost && model.inputCostPer1k && model.outputCostPer1k) {
          const estCost = (model.inputCostPer1k + model.outputCostPer1k) / 1000 * 1000; // rough estimate
          if (estCost > options.maxCost) continue;
        }

        let score = 0;
        if (options.preferSpeed) {
          score += model.speedTier === "fastest" ? 10 : model.speedTier === "fast" ? 5 : 0;
        }
        if (options.preferQuality) {
          score += model.speedTier === "slow" ? 10 : model.speedTier === "balanced" ? 5 : 0;
        }
        if (model.contextWindow >= 100000) score += 5; // Large context bonus
        if (model.supportsJsonMode) score += 3;

        if (!bestModel || score > bestModel.score) {
          bestModel = { providerId: provider.id, model, score };
        }
      }
    }

    return bestModel ? { providerId: bestModel.providerId, modelId: bestModel.model.id } : null;
  }
}

// Singleton instance
let registryInstance: ProviderRegistryImpl | null = null;

export function getProviderRegistry(): ProviderRegistryImpl {
  if (!registryInstance) {
    // Try to load from localStorage on client side
    let initialConfig: UserAIConfig | undefined;
    if (typeof window !== "undefined") {
      try {
        const stored = localStorage.getItem("ai-config");
        if (stored) initialConfig = JSON.parse(stored);
      } catch {}
    }
    registryInstance = new ProviderRegistryImpl(initialConfig);
  }
  return registryInstance;
}

export function resetProviderRegistry(): void {
  registryInstance = null;
}

// Helper to create common provider configurations
export const providerTemplates = {
  openai: (apiKey: string, options?: Partial<AIProviderConfig>): AIProviderConfig => ({
    id: "openai",
    name: "OpenAI",
    type: "openai",
    apiKey,
    baseUrl: "https://api.openai.com/v1",
    enabled: true,
    models: [],
    defaultModel: "gpt-4o-mini",
    ...options,
  }),

  anthropic: (apiKey: string, options?: Partial<AIProviderConfig>): AIProviderConfig => ({
    id: "anthropic",
    name: "Anthropic",
    type: "anthropic",
    apiKey,
    baseUrl: "https://api.anthropic.com",
    enabled: true,
    models: [],
    defaultModel: "claude-3-5-haiku-20241022",
    ...options,
  }),

  nvidia: (apiKey: string, options?: Partial<AIProviderConfig>): AIProviderConfig => ({
    id: "nvidia",
    name: "NVIDIA NIM",
    type: "nvidia",
    apiKey,
    baseUrl: "https://integrate.api.nvidia.com/v1",
    enabled: true,
    models: [],
    defaultModel: "z-ai/glm-5.3-flash",
    ...options,
  }),

  custom: (apiKey: string, baseUrl: string, name: string, options?: Partial<AIProviderConfig>): AIProviderConfig => ({
    id: options?.id || `custom-${Date.now()}`,
    name: name || "Custom OpenAI-compatible",
    type: "custom",
    apiKey,
    baseUrl,
    enabled: true,
    models: options?.models || [],
    defaultModel: options?.defaultModel,
    ...options,
  }),
};