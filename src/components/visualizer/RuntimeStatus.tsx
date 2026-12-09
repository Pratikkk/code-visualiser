// ---------------------------------------------------------------------------
// Runtime Status Component
// Shows runtime availability, initialization progress, and limitations
// ---------------------------------------------------------------------------

"use client";

import { useEffect, useState } from "react";
import { useRuntime } from "@/hooks/useRuntime";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  Loader2,
  CheckCircle,
  AlertCircle,
  Info,
  Cpu,
  MemoryStick,
  Clock,
  Globe,
  Terminal,
  Shield,
  ChevronDown,
  ChevronUp,
  Play,
  Square,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface RuntimeStatusProps {
  language?: string;
  showDetails?: boolean;
  onInitialize?: (language: string) => void;
  onExecute?: (code: string) => void;
  code?: string;
  compact?: boolean;
}

export function RuntimeStatus({ 
  language, 
  showDetails = true, 
  onInitialize,
  onExecute,
  code,
  compact = false 
}: RuntimeStatusProps) {
  const { 
    statuses, 
    getStatus, 
    isAvailable, 
    initialize, 
    loading, 
    errors,
    preload 
  } = useRuntime();
  
  const [expanded, setExpanded] = useState(false);
  
  // If language is specified, show only that runtime
  const targetLang = language as any;
  const status = targetLang ? getStatus(targetLang) : null;
  const allStatuses = targetLang ? [status].filter(Boolean) : statuses.filter(s => s.language !== "javascript" && s.language !== "sql");
  
  const handleInitialize = async (lang: string) => {
    await initialize(lang as any);
    if (onInitialize) onInitialize(lang);
  };

  const handleExecute = async (lang: string) => {
    if (onExecute && code) {
      await onExecute(code);
    }
  };

  if (compact && targetLang) {
    return renderCompactStatus(targetLang, status);
  }

  return (
    <div className="space-y-3">
      {targetLang ? (
        status ? (
          <RuntimeCard 
            status={status}
            loading={loading[targetLang]}
            error={errors[targetLang]}
            onInitialize={() => handleInitialize(targetLang)}
            onExecute={() => handleExecute(targetLang)}
            showDetails={showDetails}
            code={code}
          />
        ) : null
      ) : (
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {allStatuses.filter((s): s is NonNullable<typeof s> => Boolean(s)).map((status) => (
            <RuntimeCard
              key={status.language}
              status={status}
              loading={loading[status.language]}
              error={errors[status.language]}
              onInitialize={() => handleInitialize(status.language)}
              onExecute={() => handleExecute(status.language)}
              showDetails={showDetails}
              code={code}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function RuntimeCard({ 
  status, 
  loading, 
  error, 
  onInitialize, 
  onExecute,
  showDetails,
  code,
}: {
  status: any;
  loading: boolean;
  error?: string;
  onInitialize: () => void;
  onExecute: () => void;
  showDetails: boolean;
  code?: string;
}) {
  const [expanded, setExpanded] = useState(false);
  
  if (!status) return null;

  const isAvailable = status.available;
  const isInitializing = status.initializing || loading;
  const hasError = !!error || !!status.error;

  return (
    <Card className={cn(
      "transition-all duration-200",
      isAvailable && "border-emerald-200 bg-emerald-50",
      hasError && "border-rose-200 bg-rose-50",
      isInitializing && "border-amber-200 bg-amber-50",
      !isAvailable && !isInitializing && !hasError && "border-zinc-200 bg-zinc-50"
    )}>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Badge 
              variant={isAvailable ? "default" : isInitializing ? "secondary" : hasError ? "destructive" : "outline"}
              className="text-xs"
            >
              {isAvailable ? (
                <> <CheckCircle className="h-3 w-3 mr-1" /> Ready </> 
              ) : isInitializing ? (
                <> <Loader2 className="h-3 w-3 mr-1 animate-spin" /> Initializing... </> 
              ) : hasError ? (
                <> <AlertCircle className="h-3 w-3 mr-1" /> Error </> 
              ) : (
                <> <Info className="h-3 w-3 mr-1" /> Not Loaded </>
              )}
            </Badge>
            <CardTitle className="text-base font-medium capitalize">{status.language}</CardTitle>
          </div>
          <div className="flex items-center gap-1">
            {status.info?.type === "wasm" && (
              <Badge variant="secondary" className="text-xs">
                <Cpu className="h-3 w-3 mr-1" /> WASM
              </Badge>
            )}
            {status.info?.type === "server" && (
              <Badge variant="secondary" className="text-xs">
                <Globe className="h-3 w-3 mr-1" /> Server
              </Badge>
            )}
            {status.info?.type === "native" && (
              <Badge variant="secondary" className="text-xs">
                <Terminal className="h-3 w-3 mr-1" /> Native
              </Badge>
            )}
          </div>
        </div>
        <CardDescription className="text-xs mt-1">
          {status.info?.name} v{status.info?.version}
          {status.info?.type === "server" && " (requires network)"}
        </CardDescription>
      </CardHeader>
      
      <CardContent className="space-y-3">
        {hasError && (
          <div className="p-3 rounded bg-rose-50 border border-rose-200">
            <div className="flex items-center gap-2 text-rose-700">
              <AlertCircle className="h-4 w-4 flex-shrink-0" />
              <span className="text-sm">{error || status.error}</span>
            </div>
            <Button 
              variant="outline" 
              size="sm" 
              className="mt-2" 
              onClick={onInitialize}
              disabled={isInitializing}
            >
              <Loader2 className="h-3 w-3 mr-1 animate-spin" />
              Retry
            </Button>
          </div>
        )}

        {!isAvailable && !isInitializing && !hasError && (
          <div className="p-3 rounded bg-zinc-50 border border-zinc-200">
            <div className="flex items-center gap-2 text-zinc-600">
              <Info className="h-4 w-4 flex-shrink-0" />
              <span className="text-sm">Click to initialize {status.info?.name} runtime</span>
            </div>
            <Button 
              className="mt-2 w-full" 
              onClick={onInitialize}
              disabled={isInitializing}
            >
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              Initialize Runtime
            </Button>
          </div>
        )}

        {isAvailable && (
          <div className="space-y-3">
            <div className="flex items-center gap-2 p-2 rounded bg-emerald-50 border border-emerald-100">
              <CheckCircle className="h-4 w-4 text-emerald-600 flex-shrink-0" />
              <span className="text-sm text-emerald-700">
                {status.info?.name} is ready to execute code
              </span>
            </div>
            
            {code && (
              <Button 
                onClick={onExecute}
                className="w-full"
                variant="default"
              >
                <Play className="h-4 w-4 mr-2" />
                Run Code
              </Button>
            )}
            
            {showDetails && status.info && (
              <details className="group">
                <summary className="flex items-center justify-between cursor-pointer text-sm text-zinc-600 hover:text-zinc-900">
                  <span>Runtime Details</span>
                  <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" />
                </summary>
                <div className="mt-3 space-y-2 text-xs text-zinc-600">
                  <div className="grid grid-cols-2 gap-2">
                    <div className="flex items-center gap-1">
                      <Cpu className="h-3 w-3" />
                      <span>Type: {status.info.type}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <MemoryStick className="h-3 w-3" />
                      <span>Memory: {status.info.capabilities.maxMemoryMB}MB</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      <span>Timeout: {status.info.capabilities.maxExecutionTimeMs / 1000}s</span>
                    </div>
                    <div className="flex items-center gap-1">
                      {status.info.capabilities.supportsBreakpoints ? (
                        <CheckCircle className="h-3 w-3 text-emerald-500" />
                      ) : (
                        <AlertCircle className="h-3 w-3 text-rose-500" />
                      )}
                      <span>Breakpoints: {status.info.capabilities.supportsBreakpoints ? "Yes" : "No"}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      {status.info.capabilities.supportsNetwork ? (
                        <CheckCircle className="h-3 w-3 text-emerald-500" />
                      ) : (
                        <AlertCircle className="h-3 w-3 text-rose-500" />
                      )}
                      <span>Network: {status.info.capabilities.supportsNetwork ? "Yes" : "No"}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      {status.info.capabilities.supportsFileSystem ? (
                        <CheckCircle className="h-3 w-3 text-emerald-500" />
                      ) : (
                        <AlertCircle className="h-3 w-3 text-rose-500" />
                      )}
                      <span>FS: {status.info.capabilities.supportsFileSystem ? "Yes" : "No"}</span>
                    </div>
                  </div>
                  
                  {status.info.limitations.length > 0 && (
                    <div className="mt-2 p-2 rounded bg-amber-50 border border-amber-200">
                      <div className="flex items-center gap-1 text-amber-800 mb-1">
                        <Shield className="h-3 w-3" />
                        <span className="font-medium">Limitations:</span>
                      </div>
                      <ul className="list-disc list-inside space-y-1">
                        {status.info.limitations.map((limitation, i) => (
                          <li key={i} className="text-amber-700">{limitation}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </details>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function renderCompactStatus(lang: string, status: any) {
  if (!status) return null;
  
  const isAvailable = status.available;
  const isInitializing = status.initializing;
  const hasError = !!status.error;
  
  return (
    <div className="flex items-center gap-2 px-2 py-1 rounded bg-zinc-50">
      <Badge 
        variant={isAvailable ? "default" : isInitializing ? "secondary" : hasError ? "destructive" : "outline"}
        className="text-xs"
      >
        {isAvailable ? (
          <> <CheckCircle className="h-3 w-3 mr-1" /> Ready </> 
        ) : isInitializing ? (
          <> <Loader2 className="h-3 w-3 mr-1 animate-spin" /> Loading... </> 
        ) : hasError ? (
          <> <AlertCircle className="h-3 w-3 mr-1" /> Error </>
        ) : (
          <> <Info className="h-3 w-3 mr-1" /> Not Loaded </>
        )}
      </Badge>
      <span className="text-sm font-medium capitalize">{lang}</span>
    </div>
  );
}