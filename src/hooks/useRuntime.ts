// ---------------------------------------------------------------------------
// Runtime Hook
// Manages language runtime state and provides execution interface
// ---------------------------------------------------------------------------

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  RuntimeProvider,
  RuntimeStatus,
  RuntimeConfig,
  ExecutionRequest,
  ExecutionResult,
  SupportedLanguage,
  LanguageRuntimeConfig,
} from "@/lib/runtime/types";
import { getRuntimeRegistry } from "@/lib/runtime";

interface UseRuntimeReturn {
  // Status
  statuses: RuntimeStatus[];
  getStatus: (language: SupportedLanguage) => RuntimeStatus | undefined;
  isAvailable: (language: SupportedLanguage) => boolean;
  availableLanguages: SupportedLanguage[];
  
  // Initialization
  initialize: (language: SupportedLanguage) => Promise<RuntimeProvider | null>;
  preload: (languages?: SupportedLanguage[]) => Promise<void>;
  
  // Execution
  execute: (request: ExecutionRequest) => Promise<ExecutionResult>;
  terminate: (language: SupportedLanguage, traceId: string) => Promise<void>;
  
  // Configuration
  configureLanguage: (language: SupportedLanguage, config: LanguageRuntimeConfig) => void;
  
  // State
  loading: Record<SupportedLanguage, boolean>;
  errors: Record<SupportedLanguage, string | undefined>;
}

export function useRuntime(config?: RuntimeConfig): UseRuntimeReturn {
  const registryRef = useRef(getRuntimeRegistry(config));
  const [statuses, setStatuses] = useState<RuntimeStatus[]>([]);
  const [loading, setLoading] = useState<Record<SupportedLanguage, boolean>>({} as any);
  const [errors, setErrors] = useState<Record<SupportedLanguage, string | undefined>>({} as any);

  // Sync statuses from registry
  const syncStatuses = useCallback(() => {
    const registry = registryRef.current;
    setStatuses(registry.getAllStatuses());
  }, []);

  useEffect(() => {
    syncStatuses();
    // Poll for status updates
    const interval = setInterval(syncStatuses, 1000);
    return () => clearInterval(interval);
  }, [syncStatuses]);

  const initialize = useCallback(async (language: SupportedLanguage) => {
    setLoading(prev => ({ ...prev, [language]: true }));
    setErrors(prev => ({ ...prev, [language]: undefined }));
    
    try {
      const provider = await registryRef.current.getProvider(language);
      syncStatuses();
      return provider;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Initialization failed";
      setErrors(prev => ({ ...prev, [language]: message }));
      return null;
    } finally {
      setLoading(prev => ({ ...prev, [language]: false }));
    }
  }, [syncStatuses]);

  const preload = useCallback(async (languages?: SupportedLanguage[]) => {
    setLoading(prev => {
      const next = { ...prev };
      (languages || ["python", "cpp", "java", "go", "ruby"]).forEach(lang => {
        next[lang] = true;
      });
      return next;
    });
    
    await registryRef.current.preload(languages);
    syncStatuses();
    
    setLoading(prev => {
      const next = { ...prev };
      (languages || ["python", "cpp", "java", "go", "ruby"]).forEach(lang => {
        next[lang] = false;
      });
      return next;
    });
  }, [syncStatuses]);

  const execute = useCallback(async (request: ExecutionRequest): Promise<ExecutionResult> => {
    return registryRef.current.execute(request);
  }, []);

  const terminate = useCallback(async (language: SupportedLanguage, traceId: string) => {
    await registryRef.current.terminate(language, traceId);
  }, []);

  const configureLanguage = useCallback((language: SupportedLanguage, config: LanguageRuntimeConfig) => {
    registryRef.current.configureLanguage(language, config);
  }, []);

  const getStatus = useCallback((language: SupportedLanguage) => {
    return registryRef.current.getStatus(language);
  }, []);

  const isAvailable = useCallback((language: SupportedLanguage) => {
    return registryRef.current.isAvailable(language);
  }, []);

  const availableLanguages = registryRef.current.getAvailableLanguages();

  return {
    statuses,
    getStatus,
    isAvailable,
    availableLanguages,
    initialize,
    preload,
    execute,
    terminate,
    configureLanguage,
    loading,
    errors,
  };
}

// Provider-specific hooks
export function usePythonRuntime(config?: RuntimeConfig) {
  const runtime = useRuntime(config);
  return {
    ...runtime,
    initialize: () => runtime.initialize("python"),
    isAvailable: () => runtime.isAvailable("python"),
    execute: (request: Omit<ExecutionRequest, "language">) => 
      runtime.execute({ ...request, language: "python" }),
  };
}

export function useCppRuntime(config?: RuntimeConfig) {
  const runtime = useRuntime(config);
  return {
    ...runtime,
    initialize: () => runtime.initialize("cpp"),
    isAvailable: () => runtime.isAvailable("cpp"),
    execute: (request: Omit<ExecutionRequest, "language">) => 
      runtime.execute({ ...request, language: "cpp" }),
  };
}

export function useJavaRuntime(config?: RuntimeConfig) {
  const runtime = useRuntime(config);
  return {
    ...runtime,
    initialize: () => runtime.initialize("java"),
    isAvailable: () => runtime.isAvailable("java"),
    execute: (request: Omit<ExecutionRequest, "language">) => 
      runtime.execute({ ...request, language: "java" }),
  };
}

export function useGoRuntime(config?: RuntimeConfig) {
  const runtime = useRuntime(config);
  return {
    ...runtime,
    initialize: () => runtime.initialize("go"),
    isAvailable: () => runtime.isAvailable("go"),
    execute: (request: Omit<ExecutionRequest, "language">) => 
      runtime.execute({ ...request, language: "go" }),
  };
}

export function useRubyRuntime(config?: RuntimeConfig) {
  const runtime = useRuntime(config);
  return {
    ...runtime,
    initialize: () => runtime.initialize("ruby"),
    isAvailable: () => runtime.isAvailable("ruby"),
    execute: (request: Omit<ExecutionRequest, "language">) => 
      runtime.execute({ ...request, language: "ruby" }),
  };
}