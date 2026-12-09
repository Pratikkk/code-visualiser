// ---------------------------------------------------------------------------
// Runtime Registry
// Manages all language runtime providers and provides unified access
// ---------------------------------------------------------------------------

import type {
  RuntimeProvider,
  RuntimeInfo,
  RuntimeConfig,
  ExecutionRequest,
  ExecutionResult,
  RuntimeStatus,
  SupportedLanguage,
  LanguageRuntimeConfig,
} from "./types";
import { PythonWasmRuntime } from "./python-wasm";
import { ServerRuntime } from "./server-runtime";

class RuntimeRegistry {
  private providers: Map<SupportedLanguage, RuntimeProvider> = new Map();
  private statuses: Map<SupportedLanguage, RuntimeStatus> = new Map();
  private config: RuntimeConfig;
  private languageConfigs: LanguageRuntimeConfig = {};

  constructor(config: RuntimeConfig = {}) {
    this.config = config;
    this.initializeStatuses();
  }

  private initializeStatuses(): void {
    const languages: SupportedLanguage[] = ["javascript", "python", "cpp", "java", "go", "ruby", "sql"];
    for (const lang of languages) {
      this.statuses.set(lang, {
        language: lang,
        available: false,
        initializing: false,
      });
    }
  }

  // Get or create a runtime provider for a language
  async getProvider(language: SupportedLanguage): Promise<RuntimeProvider | null> {
    // Check if already cached
    if (this.providers.has(language)) {
      return this.providers.get(language)!;
    }

    // Check if we're currently initializing
    const status = this.statuses.get(language);
    if (status?.initializing) {
      // Wait for initialization
      await this.waitForInitialization(language);
      return this.providers.get(language) || null;
    }

    // Initialize based on language
    return this.initializeProvider(language);
  }

  private async initializeProvider(language: SupportedLanguage): Promise<RuntimeProvider | null> {
    // Mark as initializing
    this.updateStatus(language, { initializing: true, error: undefined });

    let provider: RuntimeProvider | null = null;

    try {
      switch (language) {
        case "javascript":
        case "sql":
          // These run locally, no provider needed
          this.updateStatus(language, { 
            available: true, 
            initializing: false,
            info: this.getLocalRuntimeInfo(language),
          });
          return null;

        case "python":
          provider = new PythonWasmRuntime(this.config);
          if (this.languageConfigs.python) {
            (provider as PythonWasmRuntime).configure(this.languageConfigs.python);
          }
          break;

        case "cpp":
        case "java":
        case "go":
        case "ruby":
          provider = new ServerRuntime(language, this.config);
          const langConfig = this.languageConfigs[language];
          if (langConfig) {
            (provider as ServerRuntime).configure(langConfig);
          }
          break;

        default:
          throw new Error(`Unsupported language: ${language}`);
      }

      if (provider) {
        await provider.initialize();
        this.providers.set(language, provider);
        this.updateStatus(language, { 
          available: true, 
          initializing: false,
          info: provider.info,
        });
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Failed to initialize runtime";
      this.updateStatus(language, { 
        available: false, 
        initializing: false,
        error: errorMessage,
      });
      provider = null;
    }

    return provider;
  }

  private getLocalRuntimeInfo(language: SupportedLanguage): RuntimeInfo {
    if (language === "javascript") {
      return {
        language: "javascript",
        name: "JavaScript (Native)",
        version: "ES2024",
        type: "native",
        capabilities: {
          supportsStdin: false,
          supportsStdout: true,
          supportsStderr: true,
          supportsFileSystem: false,
          supportsNetwork: false,
          maxExecutionTimeMs: 10000,
          maxMemoryMB: 64,
          supportsBreakpoints: true,
          supportsStepDebugging: true,
        },
        limitations: [
          "Runs in browser JavaScript engine",
          "No file system access",
          "No network access",
          "Limited to browser APIs",
        ],
      };
    }

    return {
      language: "sql",
      name: "SQL (In-browser)",
      version: "SQLite-compatible",
      type: "native",
      capabilities: {
        supportsStdin: false,
        supportsStdout: true,
        supportsStderr: true,
        supportsFileSystem: false,
        supportsNetwork: false,
        maxExecutionTimeMs: 5000,
        maxMemoryMB: 32,
        supportsBreakpoints: false,
        supportsStepDebugging: false,
      },
      limitations: [
        "Runs in browser using SQL.js (SQLite compiled to WASM)",
        "Subset of SQLite features",
        "No persistent storage",
        "In-memory database only",
      ],
    };
  }

  private async waitForInitialization(language: SupportedLanguage): Promise<void> {
    const maxWait = 30000; // 30 seconds
    const startTime = Date.now();
    
    while (Date.now() - startTime < maxWait) {
      const status = this.statuses.get(language);
      if (status && !status.initializing) {
        return;
      }
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    throw new Error(`Timeout waiting for ${language} runtime initialization`);
  }

  private updateStatus(language: SupportedLanguage, updates: Partial<RuntimeStatus>): void {
    const current = this.statuses.get(language) || { language, available: false, initializing: false };
    this.statuses.set(language, { ...current, ...updates });
  }

  // Get status of all runtimes
  getAllStatuses(): RuntimeStatus[] {
    return Array.from(this.statuses.values());
  }

  // Get status for a specific language
  getStatus(language: SupportedLanguage): RuntimeStatus | undefined {
    return this.statuses.get(language);
  }

  // Check if a language is available
  isAvailable(language: SupportedLanguage): boolean {
    return this.statuses.get(language)?.available ?? false;
  }

  // Configure language-specific options
  configureLanguage(language: SupportedLanguage, config: any): void {
    this.languageConfigs[language] = { ...this.languageConfigs[language], ...config };
    
    // If already initialized, reinitialize
    if (this.providers.has(language)) {
      this.providers.delete(language);
      this.statuses.set(language, { ...this.statuses.get(language)!, available: false, initializing: false });
    }
  }

  // Execute code using the appropriate runtime
  async execute(request: ExecutionRequest): Promise<ExecutionResult> {
    // For local languages, we handle them differently
    if (request.language === "javascript") {
      // Import dynamically to avoid circular dependency
      const { compileAndTrace } = await import("@/lib/interpreter");
      const result = compileAndTrace(request.code);
      
      // Convert to ExecutionResult format
      return {
        success: !result.parseError,
        steps: result.steps.map(s => ({
          line: s.line,
          nodeId: s.nodeId,
          description: s.desc,
          variables: s.vars.map(v => ({ name: v.name, value: v.value, scope: v.scope })),
          output: s.output,
          error: s.error,
        })),
        stdout: result.steps.filter(s => s.output).map(s => s.output).join("\n"),
        stderr: "",
        returnCode: result.parseError ? 1 : 0,
        executionTimeMs: 0,
        error: result.parseError?.message,
      };
    }

    if (request.language === "sql") {
      const { sqlToCompileResult } = await import("@/lib/sql-engine");
      const { result, run } = sqlToCompileResult(request.code);
      
      return {
        success: !result.parseError,
        steps: result.steps.map(s => ({
          line: s.line,
          nodeId: s.nodeId,
          description: s.desc,
          variables: s.vars.map(v => ({ name: v.name, value: v.value, scope: v.scope })),
          output: s.output,
        })),
        stdout: run?.output || "",
        stderr: "",
        returnCode: result.parseError ? 1 : 0,
        executionTimeMs: run?.executionTimeMs || 0,
        error: result.parseError?.message,
      };
    }

    // For other languages, use the runtime provider
    const provider = await this.getProvider(request.language);
    if (!provider) {
      return {
        success: false,
        steps: [],
        stdout: "",
        stderr: "",
        returnCode: -1,
        executionTimeMs: 0,
        error: `Runtime for ${request.language} not available`,
      };
    }

    return provider.execute(request);
  }

  // Terminate execution
  async terminate(language: SupportedLanguage, traceId: string): Promise<void> {
    const provider = this.providers.get(language);
    if (provider) {
      await provider.terminate(traceId);
    }
  }

  // Preload runtimes (call on app startup)
  async preload(languages?: SupportedLanguage[]): Promise<void> {
    const toPreload = languages || ["python", "cpp", "java", "go", "ruby"];
    await Promise.allSettled(
      toPreload.map(lang => this.getProvider(lang))
    );
  }

  // Get all available languages
  getAvailableLanguages(): SupportedLanguage[] {
    return Array.from(this.statuses.entries())
      .filter(([_, status]) => status.available)
      .map(([lang]) => lang);
  }
}

// Singleton instance
let registryInstance: RuntimeRegistry | null = null;

export function getRuntimeRegistry(config?: RuntimeConfig): RuntimeRegistry {
  if (!registryInstance) {
    registryInstance = new RuntimeRegistry(config);
  }
  return registryInstance;
}

export function resetRuntimeRegistry(): void {
  registryInstance = null;
}