// ---------------------------------------------------------------------------
// Server-side Language Runtime
// Executes code in sandboxed containers on the server
// ---------------------------------------------------------------------------

import type {
  RuntimeProvider,
  RuntimeInfo,
  RuntimeCapabilities,
  ExecutionRequest,
  ExecutionResult,
  ExecutionStep,
  VariableSnapshot,
  CallFrame,
  RuntimeConfig,
  LanguageRuntimeConfig,
} from "./types";

interface ServerExecutionResponse {
  success: boolean;
  steps: ServerExecutionStep[];
  stdout: string;
  stderr: string;
  returnCode: number;
  executionTimeMs: number;
  error?: string;
  traceId: string;
}

interface ServerExecutionStep {
  line: number;
  event: string;
  function: string;
  source: string;
  variables: Record<string, string>;
  callStack: ServerCallFrame[];
}

interface ServerCallFrame {
  function: string;
  file: string;
  line: number;
  variables: Record<string, string>;
}

interface LanguageConfig {
  image: string;
  compiler?: string;
  compileArgs?: string[];
  runArgs?: string[];
  fileExtension: string;
  timeoutMs: number;
  memoryLimitMB: number;
}

const LANGUAGE_CONFIGS: Record<string, LanguageConfig> = {
  cpp: {
    image: "gcc:latest",
    compiler: "g++",
    compileArgs: ["-std=c++17", "-g", "-O0", "-o", "/tmp/main"],
    runArgs: ["/tmp/main"],
    fileExtension: "cpp",
    timeoutMs: 30000,
    memoryLimitMB: 256,
  },
  java: {
    image: "openjdk:21-slim",
    compiler: "javac",
    compileArgs: ["-g", "/tmp/Main.java"],
    runArgs: ["java", "-cp", "/tmp", "Main"],
    fileExtension: "java",
    timeoutMs: 30000,
    memoryLimitMB: 512,
  },
  go: {
    image: "golang:latest",
    compiler: "go",
    compileArgs: ["build", "-o", "/tmp/main", "/tmp/main.go"],
    runArgs: ["/tmp/main"],
    fileExtension: "go",
    timeoutMs: 30000,
    memoryLimitMB: 256,
  },
  ruby: {
    image: "ruby:latest",
    compiler: null,
    compileArgs: [],
    runArgs: ["ruby", "/tmp/main.rb"],
    fileExtension: "rb",
    timeoutMs: 30000,
    memoryLimitMB: 256,
  },
};

export class ServerRuntime implements RuntimeProvider {
  private language: string;
  private config: LanguageConfig;
  private serverEndpoint: string;
  private serverApiKey?: string;

  public readonly info: RuntimeInfo;

  constructor(
    language: "cpp" | "java" | "go" | "ruby",
    runtimeConfig: RuntimeConfig = {}
  ) {
    this.language = language;
    this.config = LANGUAGE_CONFIGS[language];
    this.serverEndpoint = runtimeConfig.serverEndpoint || "/api/execute";
    this.serverApiKey = runtimeConfig.serverApiKey;

    this.info = {
      language: language as any,
      name: this.getLanguageName(),
      version: "latest",
      type: "server",
      capabilities: {
        supportsStdin: true,
        supportsStdout: true,
        supportsStderr: true,
        supportsFileSystem: true,
        supportsNetwork: false,
        maxExecutionTimeMs: this.config.timeoutMs,
        maxMemoryMB: this.config.memoryLimitMB,
        supportsBreakpoints: false, // Limited in server mode
        supportsStepDebugging: true, // Via debug protocol
      },
      limitations: this.getLimitations(),
    };
  }

  private getLanguageName(): string {
    const names: Record<string, string> = {
      cpp: "C++ (GCC)",
      java: "Java (OpenJDK)",
      go: "Go",
      ruby: "Ruby",
    };
    return names[this.language] || this.language;
  }

  private getLimitations(): string[] {
    const base = [
      "Runs on server - requires network connection",
      "No interactive stdin during execution",
      "Limited to 30 second execution time",
      "Limited memory (256-512MB)",
      "No GUI/audio support",
      "File system is ephemeral (cleared after execution)",
    ];

    const langSpecific: Record<string, string[]> = {
      cpp: ["C++17 standard", "No external libraries beyond standard library"],
      java: ["OpenJDK 21", "Single file compilation (Main.java)"],
      go: ["Go modules disabled", "Single package only"],
      ruby: ["Ruby 3.x", "No gem installation"],
    };

    return [...base, ...(langSpecific[this.language] || [])];
  }

  async initialize(): Promise<void> {
    // Verify server endpoint is reachable
    try {
      const response = await fetch(`${this.serverEndpoint}/health`, {
        method: "GET",
        headers: this.getHeaders(),
      });
      if (!response.ok) {
        throw new Error(`Server health check failed: ${response.status}`);
      }
    } catch (error) {
      // Server might not have health endpoint, that's okay
      console.warn("Server health check skipped:", error);
    }
  }

  isReady(): boolean {
    return true; // Server runtime is always ready if endpoint is configured
  }

  async execute(request: ExecutionRequest): Promise<ExecutionResult> {
    const startTime = performance.now();
    const traceId = `${this.language}-${Date.now()}-${Math.random().toString(36).slice(2)}`;

    try {
      const response = await fetch(this.serverEndpoint, {
        method: "POST",
        headers: this.getHeaders(),
        body: JSON.stringify({
          language: this.language,
          code: request.code,
          stdin: request.stdin,
          args: request.args,
          timeoutMs: request.timeoutMs || this.config.timeoutMs,
          memoryLimitMB: request.memoryLimitMB || this.config.memoryLimitMB,
          breakpoints: request.breakpoints,
          traceId,
        }),
      });

      const data: ServerExecutionResponse = await response.json();

      if (!response.ok) {
        throw new Error(data.error || `Server error: ${response.status}`);
      }

      // Convert server steps to our format
      const steps: ExecutionStep[] = data.steps.map((step, index) => {
        const variables: VariableSnapshot[] = [];
        
        for (const [name, value] of Object.entries(step.variables)) {
          variables.push({
            name,
            value,
            scope: step.function || "global",
          });
        }

        // Add call stack variables
        for (const frame of step.callStack || []) {
          for (const [name, value] of Object.entries(frame.variables)) {
            variables.push({
              name,
              value,
              scope: frame.function,
            });
          }
        }

        return {
          line: step.line,
          nodeId: `step-${index}`,
          description: `${step.event}: ${step.source || step.function}`,
          variables,
          output: step.event === "output" ? step.source : undefined,
        };
      });

      return {
        success: data.success,
        steps,
        stdout: data.stdout,
        stderr: data.stderr,
        returnCode: data.returnCode,
        executionTimeMs: data.executionTimeMs,
        error: data.error,
        traceId: data.traceId,
      };
    } catch (error) {
      const executionTimeMs = performance.now() - startTime;
      const errorMessage = error instanceof Error ? error.message : String(error);
      
      return {
        success: false,
        steps: [],
        stdout: "",
        stderr: "",
        returnCode: -1,
        executionTimeMs,
        error: errorMessage,
        traceId,
      };
    }
  }

  async terminate(traceId: string): Promise<void> {
    try {
      await fetch(`${this.serverEndpoint}/terminate`, {
        method: "POST",
        headers: this.getHeaders(),
        body: JSON.stringify({ traceId }),
      });
    } catch (error) {
      console.warn("Failed to terminate execution:", error);
    }
  }

  private getHeaders(): Record<string, string> {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (this.serverApiKey) {
      headers["Authorization"] = `Bearer ${this.serverApiKey}`;
    }
    return headers;
  }

  // Configure language-specific options
  configure(config: LanguageRuntimeConfig["cpp"] | LanguageRuntimeConfig["java"] | LanguageRuntimeConfig["go"] | LanguageRuntimeConfig["ruby"]): void {
    // Update config based on language-specific options
    if (this.language === "cpp" && config) {
      const cppConfig = config as LanguageRuntimeConfig["cpp"];
      if (cppConfig?.standard) {
        const standardMap: Record<string, string> = {
          "c++17": "-std=c++17",
          "c++20": "-std=c++20",
          "c++23": "-std=c++23",
        };
        this.config.compileArgs = this.config.compileArgs.map(arg => 
          arg.startsWith("-std=") ? standardMap[cppConfig.standard!] : arg
        );
      }
      if (cppConfig?.optimization) {
        this.config.compileArgs = this.config.compileArgs.map(arg => 
          arg.startsWith("-O") ? cppConfig.optimization! : arg
        );
      }
    }
    // Add similar configuration for other languages as needed
  }
}