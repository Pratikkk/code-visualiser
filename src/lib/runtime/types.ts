// ---------------------------------------------------------------------------
// Unified Language Runtime Interface
// Abstracts execution across different language runtimes (WASM, server-side)
// ---------------------------------------------------------------------------

export type SupportedLanguage = "javascript" | "python" | "cpp" | "java" | "go" | "ruby" | "sql";

export interface RuntimeInfo {
  language: SupportedLanguage;
  name: string;
  version: string;
  type: "wasm" | "server" | "native";
  capabilities: RuntimeCapabilities;
  limitations: string[];
}

export interface RuntimeCapabilities {
  supportsStdin: boolean;
  supportsStdout: boolean;
  supportsStderr: boolean;
  supportsFileSystem: boolean;
  supportsNetwork: boolean;
  maxExecutionTimeMs: number;
  maxMemoryMB: number;
  supportsBreakpoints: boolean;
  supportsStepDebugging: boolean;
}

export interface ExecutionRequest {
  code: string;
  language: SupportedLanguage;
  stdin?: string;
  args?: string[];
  timeoutMs?: number;
  memoryLimitMB?: number;
  breakpoints?: number[];
}

export interface ExecutionStep {
  line: number;
  nodeId: string;
  description: string;
  variables: VariableSnapshot[];
  output?: string;
  error?: string;
  callStack?: CallFrame[];
}

export interface VariableSnapshot {
  name: string;
  value: string;
  type?: string;
  scope: string;
}

export interface CallFrame {
  function: string;
  file: string;
  line: number;
  variables: VariableSnapshot[];
}

export interface ExecutionResult {
  success: boolean;
  steps: ExecutionStep[];
  stdout: string;
  stderr: string;
  returnCode: number;
  executionTimeMs: number;
  memoryUsedMB?: number;
  error?: string;
  traceId?: string;
}

export interface RuntimeProvider {
  info: RuntimeInfo;
  initialize(): Promise<void>;
  execute(request: ExecutionRequest): Promise<ExecutionResult>;
  terminate(traceId: string): Promise<void>;
  isReady(): boolean;
}

// Factory for creating runtime providers
export type RuntimeProviderFactory = (config: RuntimeConfig) => Promise<RuntimeProvider>;

export interface RuntimeConfig {
  wasmBasePath?: string;
  serverEndpoint?: string;
  serverApiKey?: string;
  cacheDir?: string;
  enableDebugging?: boolean;
}

// Language-specific configuration
export interface LanguageRuntimeConfig {
  python?: {
    packages?: string[];
    pyodideVersion?: string;
  };
  cpp?: {
    standard?: "c++17" | "c++20" | "c++23";
    optimization?: "O0" | "O1" | "O2" | "O3";
    includes?: string[];
  };
  java?: {
    version?: "17" | "21" | "23";
    mainClass?: string;
  };
  go?: {
    version?: string;
    modules?: boolean;
  };
  ruby?: {
    version?: string;
    gems?: string[];
  };
}

// Runtime status for UI
export interface RuntimeStatus {
  language: SupportedLanguage;
  available: boolean;
  initializing: boolean;
  error?: string;
  info?: RuntimeInfo;
}