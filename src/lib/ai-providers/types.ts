// ---------------------------------------------------------------------------
// AI Provider Abstraction Layer
// Allows users to bring their own AI keys and configure providers
// ---------------------------------------------------------------------------

export interface AIMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface AIChatOptions {
  messages: AIMessage[];
  temperature?: number;
  top_p?: number;
  max_tokens?: number;
  seed?: number;
  jsonMode?: boolean;
  timeoutMs?: number;
  taskType?: "analyze" | "explain" | "quiz" | "complexity" | "chat";
  codeLength?: number;
  language?: string;
  complexity?: "simple" | "medium" | "complex" | "large-codebase";
  preferSpeed?: boolean;
  requireJsonMode?: boolean;
}

export interface AIModel {
  id: string;
  name: string;
  contextWindow: number;
  supportsJsonMode: boolean;
  speedTier: "fastest" | "fast" | "balanced" | "slow" | "slowest";
  maxTokens: number;
  inputCostPer1k?: number;
  outputCostPer1k?: number;
}

export interface AIProviderConfig {
  id: string;
  name: string;
  type: "openai" | "anthropic" | "nvidia" | "azure" | "custom";
  apiKey: string;
  baseUrl?: string;
  organizationId?: string;
  models: AIModel[];
  defaultModel?: string;
  enabled?: boolean;
}

export interface AIProvider {
  id: string;
  name: string;
  type: string;
  getModels(): AIModel[];
  getDefaultModel(): string;
  chatCompletion(options: AIChatOptions): Promise<string>;
  chatCompletionWithModel(modelId: string, options: AIChatOptions): Promise<string>;
  streamChatCompletion(options: AIChatOptions): AsyncGenerator<string>;
  chatCompletionWithFallback(options: AIChatOptions, maxRetries?: number, baseDelayMs?: number): Promise<string>;
  isAvailable(): boolean;
  validateConfig(): { valid: boolean; errors: string[] };
}

export interface ProviderRegistry {
  register(provider: AIProvider): void;
  unregister(providerId: string): void;
  getProvider(providerId: string): AIProvider | undefined;
  getAllProviders(): AIProvider[];
  getEnabledProviders(): AIProvider[];
  getDefaultProvider(): AIProvider | undefined;
  setDefaultProvider(providerId: string): void;
}

export interface UserAIConfig {
  providers: Record<string, AIProviderConfig>;
  defaultProviderId?: string;
  preferences?: {
    preferSpeed?: boolean;
    preferQuality?: boolean;
    maxCostPerRequest?: number;
    preferredModels?: string[];
  };
}

export const DEFAULT_AI_CONFIG: UserAIConfig = {
  providers: {},
  defaultProviderId: undefined,
  preferences: {
    preferSpeed: true,
    preferQuality: false,
    maxCostPerRequest: 0.10,
    preferredModels: [],
  },
};

export interface AIMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface AIChatOptions {
  messages: AIMessage[];
  temperature?: number;
  top_p?: number;
  max_tokens?: number;
  seed?: number;
  jsonMode?: boolean;
  timeoutMs?: number;
  taskType?: "analyze" | "explain" | "quiz" | "complexity" | "chat";
  codeLength?: number;
  language?: string;
  complexity?: "simple" | "medium" | "complex" | "large-codebase";
  preferSpeed?: boolean;
  requireJsonMode?: boolean;
  providerId?: string;
  modelId?: string;
}

export interface AIMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface ModelInfo {
  id: string;
  name: string;
  activeParams: string;
  totalParams?: string;
  contextWindow: number;
  strengths: string[];
  speedTier: "fastest" | "fast" | "balanced" | "slow" | "slowest";
  jsonModeReliable: boolean;
  bestFor: string[];
  freeEndpoint: boolean;
}

export const MODEL_REGISTRY: Record<string, ModelInfo> = {
  "glm-5-3-flash": {
    id: "z-ai/glm-5.3-flash",
    name: "GLM 5 3 Flash",
    activeParams: "18B (MoE)",
    totalParams: "320B",
    contextWindow: 1_000_000,
    strengths: ["1M-context", "fast", "hybrid-attention", "reasoning", "tool-calling", "fp8-weights", "coding"],
    speedTier: "fast",
    jsonModeReliable: false,
    bestFor: ["large-codebase", "fast-reasoning", "tool-calling", "general-purpose", "long-context", "simple-traces", "quick-explanations"],
    freeEndpoint: true,
  },

  "nemotron-3-ultra-550b-a55b": {
    id: "nvidia/nemotron-3-ultra-550b-a55b",
    name: "Nemotron 3 Ultra 550B-A55B",
    activeParams: "55B",
    totalParams: "550B",
    contextWindow: 1_000_000,
    strengths: ["1M-context", "hybrid-mamba-transformer", "coding", "agentic-reasoning", "planning", "tool-calling", "best-quality"],
    speedTier: "slow",
    jsonModeReliable: false,
    bestFor: ["large-codebase", "full-repo-analysis", "complex-recursion", "long-context", "complex-reasoning", "best-quality"],
    freeEndpoint: true,
  },
};

export const DEFAULT_FALLBACK_CHAIN = [
  "glm-5-3-flash",
  "nemotron-3-ultra-550b-a55b",
];

export const TASK_MODEL_PREFERENCES: Record<string, string[]> = {
  analyze: [
    "glm-5-3-flash",
    "nemotron-3-ultra-550b-a55b",
  ],
  explain: [
    "glm-5-3-flash",
    "nemotron-3-ultra-550b-a55b",
  ],
  quiz: [
    "glm-5-3-flash",
    "nemotron-3-ultra-550b-a55b",
  ],
  complexity: [
    "glm-5-3-flash",
    "nemotron-3-ultra-550b-a55b",
  ],
  chat: [
    "glm-5-3-flash",
    "nemotron-3-ultra-550b-a55b",
  ],
};

export interface ModelInfo {
  id: string;
  name: string;
  activeParams: string;
  totalParams?: string;
  contextWindow: number;
  strengths: string[];
  speedTier: "fastest" | "fast" | "balanced" | "slow" | "slowest";
  jsonModeReliable: boolean;
  bestFor: string[];
  freeEndpoint: boolean;
}

export const MODEL_REGISTRY: Record<string, ModelInfo> = {
  "glm-5-3-flash": {
    id: "z-ai/glm-5.3-flash",
    name: "GLM 5 3 Flash",
    activeParams: "18B (MoE)",
    totalParams: "320B",
    contextWindow: 1_000_000,
    strengths: ["1M-context", "fast", "hybrid-attention", "reasoning", "tool-calling", "fp8-weights", "coding"],
    speedTier: "fast",
    jsonModeReliable: false,
    bestFor: ["large-codebase", "fast-reasoning", "tool-calling", "general-purpose", "long-context", "simple-traces", "quick-explanations"],
    freeEndpoint: true,
  },

  "nemotron-3-ultra-550b-a55b": {
    id: "nvidia/nemotron-3-ultra-550b-a55b",
    name: "Nemotron 3 Ultra 550B-A55B",
    activeParams: "55B",
    totalParams: "550B",
    contextWindow: 1_000_000,
    strengths: ["1M-context", "hybrid-mamba-transformer", "coding", "agentic-reasoning", "planning", "tool-calling", "best-quality"],
    speedTier: "slow",
    jsonModeReliable: false,
    bestFor: ["large-codebase", "full-repo-analysis", "complex-recursion", "long-context", "complex-reasoning", "best-quality"],
    freeEndpoint: true,
  },
};

export const DEFAULT_FALLBACK_CHAIN = [
  "glm-5-3-flash",
  "nemotron-3-ultra-550b-a55b",
];

export const TASK_MODEL_PREFERENCES: Record<string, string[]> = {
  analyze: [
    "glm-5-3-flash",
    "nemotron-3-ultra-550b-a55b",
  ],
  explain: [
    "glm-5-3-flash",
    "nemotron-3-ultra-550b-a55b",
  ],
  quiz: [
    "glm-5-3-flash",
    "nemotron-3-ultra-550b-a55b",
  ],
  complexity: [
    "glm-5-3-flash",
    "nemotron-3-ultra-550b-a55b",
  ],
  chat: [
    "glm-5-3-flash",
    "nemotron-3-ultra-550b-a55b",
  ],
};

export interface ModelInfo {
  id: string;
  name: string;
  activeParams: string;
  totalParams?: string;
  contextWindow: number;
  strengths: string[];
  speedTier: "fastest" | "fast" | "balanced" | "slow" | "slowest";
  jsonModeReliable: boolean;
  bestFor: string[];
  freeEndpoint: boolean;
}

export const MODEL_REGISTRY: Record<string, ModelInfo> = {
  "glm-5-3-flash": {
    id: "z-ai/glm-5.3-flash",
    name: "GLM 5 3 Flash",
    activeParams: "18B (MoE)",
    totalParams: "320B",
    contextWindow: 1_000_000,
    strengths: ["1M-context", "fast", "hybrid-attention", "reasoning", "tool-calling", "fp8-weights", "coding"],
    speedTier: "fast",
    jsonModeReliable: false,
    bestFor: ["large-codebase", "fast-reasoning", "tool-calling", "general-purpose", "long-context", "simple-traces", "quick-explanations"],
    freeEndpoint: true,
  },

  "nemotron-3-ultra-550b-a55b": {
    id: "nvidia/nemotron-3-ultra-550b-a55b",
    name: "Nemotron 3 Ultra 550B-A55B",
    activeParams: "55B",
    totalParams: "550B",
    contextWindow: 1_000_000,
    strengths: ["1M-context", "hybrid-mamba-transformer", "coding", "agentic-reasoning", "planning", "tool-calling", "best-quality"],
    speedTier: "slow",
    jsonModeReliable: false,
    bestFor: ["large-codebase", "full-repo-analysis", "complex-recursion", "long-context", "complex-reasoning", "best-quality"],
    freeEndpoint: true,
  },
};

export const DEFAULT_FALLBACK_CHAIN = [
  "glm-5-3-flash",
  "nemotron-3-ultra-550b-a55b",
];

export const TASK_MODEL_PREFERENCES: Record<string, string[]> = {
  analyze: [
    "glm-5-3-flash",
    "nemotron-3-ultra-550b-a55b",
  ],
  explain: [
    "glm-5-3-flash",
    "nemotron-3-ultra-550b-a55b",
  ],
  quiz: [
    "glm-5-3-flash",
    "nemotron-3-ultra-550b-a55b",
  ],
  complexity: [
    "glm-5-3-flash",
    "nemotron-3-ultra-550b-a55b",
  ],
  chat: [
    "glm-5-3-flash",
    "nemotron-3-ultra-550b-a55b",
  ],
};

export interface ModelInfo {
  id: string;
  name: string;
  activeParams: string;
  totalParams?: string;
  contextWindow: number;
  strengths: string[];
  speedTier: "fastest" | "fast" | "balanced" | "slow" | "slowest";
  jsonModeReliable: boolean;
  bestFor: string[];
  freeEndpoint: boolean;
}

export const MODEL_REGISTRY: Record<string, ModelInfo> = {
  "glm-5-3-flash": {
    id: "z-ai/glm-5.3-flash",
    name: "GLM 5 3 Flash",
    activeParams: "18B (MoE)",
    totalParams: "320B",
    contextWindow: 1_000_000,
    strengths: ["1M-context", "fast", "hybrid-attention", "reasoning", "tool-calling", "fp8-weights", "coding"],
    speedTier: "fast",
    jsonModeReliable: false,
    bestFor: ["large-codebase", "fast-reasoning", "tool-calling", "general-purpose", "long-context", "simple-traces", "quick-explanations"],
    freeEndpoint: true,
  },

  "nemotron-3-ultra-550b-a55b": {
    id: "nvidia/nemotron-3-ultra-550b-a55b",
    name: "Nemotron 3 Ultra 550B-A55B",
    activeParams: "55B",
    totalParams: "550B",
    contextWindow: 1_000_000,
    strengths: ["1M-context", "hybrid-mamba-transformer", "coding", "agentic-reasoning", "planning", "tool-calling", "best-quality"],
    speedTier: "slow",
    jsonModeReliable: false,
    bestFor: ["large-codebase", "full-repo-analysis", "complex-recursion", "long-context", "complex-reasoning", "best-quality"],
    freeEndpoint: true,
  },
};

export const DEFAULT_FALLBACK_CHAIN = [
  "glm-5-3-flash",
  "nemotron-3-ultra-550b-a55b",
];

export const TASK_MODEL_PREFERENCES: Record<string, string[]> = {
  analyze: [
    "glm-5-3-flash",
    "nemotron-3-ultra-550b-a55b",
  ],
  explain: [
    "glm-5-3-flash",
    "nemotron-3-ultra-550b-a55b",
  ],
  quiz: [
    "glm-5-3-flash",
    "nemotron-3-ultra-550b-a55b",
  ],
  complexity: [
    "glm-5-3-flash",
    "nemotron-3-ultra-550b-a55b",
  ],
  chat: [
    "glm-5-3-flash",
    "nemotron-3-ultra-550b-a55b",
  ],
};

export interface ModelInfo {
  id: string;
  name: string;
  activeParams: string;
  totalParams?: string;
  contextWindow: number;
  strengths: string[];
  speedTier: "fastest" | "fast" | "balanced" | "slow" | "slowest";
  jsonModeReliable: boolean;
  bestFor: string[];
  freeEndpoint: boolean;
}

export interface AIProviderConfig {
  id: string;
  name: string;
  type: "openai" | "anthropic" | "nvidia" | "azure" | "custom";
  apiKey: string;
  baseUrl?: string;
  organizationId?: string;
  models: AIModel[];
  defaultModel?: string;
  enabled?: boolean;
}

export interface AIProvider {
  id: string;
  name: string;
  type: string;
  getModels(): AIModel[];
  getDefaultModel(): string;
  chatCompletion(options: AIChatOptions): Promise<string>;
  chatCompletionWithModel(modelId: string, options: AIChatOptions): Promise<string>;
  streamChatCompletion(options: AIChatOptions): AsyncGenerator<string>;
  chatCompletionWithFallback(options: AIChatOptions, maxRetries?: number, baseDelayMs?: number): Promise<string>;
  isAvailable(): boolean;
  validateConfig(): { valid: boolean; errors: string[] };
}

export interface ProviderRegistry {
  register(provider: AIProvider): void;
  unregister(providerId: string): void;
  getProvider(providerId: string): AIProvider | undefined;
  getAllProviders(): AIProvider[];
  getEnabledProviders(): AIProvider[];
  getDefaultProvider(): AIProvider | undefined;
  setDefaultProvider(providerId: string): void;
}

export interface UserAIConfig {
  providers: Record<string, AIProviderConfig>;
  defaultProviderId?: string;
  preferences?: {
    preferSpeed?: boolean;
    preferQuality?: boolean;
    maxCostPerRequest?: number;
    preferredModels?: string[];
  };
}

export const DEFAULT_AI_CONFIG: UserAIConfig = {
  providers: {},
  defaultProviderId: undefined,
  preferences: {
    preferSpeed: true,
    preferQuality: false,
    maxCostPerRequest: 0.10,
    preferredModels: [],
  },
};