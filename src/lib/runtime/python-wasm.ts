// ---------------------------------------------------------------------------
// Python WASM Runtime using Pyodide
// Runs CPython in the browser via WebAssembly
// ---------------------------------------------------------------------------

import type {
  RuntimeProvider,
  RuntimeInfo,
  RuntimeCapabilities,
  ExecutionRequest,
  ExecutionResult,
  ExecutionStep,
  VariableSnapshot,
  RuntimeConfig,
  LanguageRuntimeConfig,
} from "./types";

// Pyodide types (loaded from global or CDN)
interface PyodideInterface {
  loadPackage: (name: string) => Promise<void>;
  runPython: (code: string) => any;
  runPythonAsync: (code: string) => Promise<any>;
  globals: {
    get: (name: string) => any;
    set: (name: string, value: any) => void;
    delete: (name: string) => void;
    keys: () => string[];
  };
  pyimport: (name: string) => any;
  sys: {
    version: string;
    stdout: { write: (s: string) => void };
    stderr: { write: (s: string) => void };
    stdin: { read: () => string };
    argv: string[];
    exit: (code: number) => never;
    settrace: (fn: (frame: any, event: string, arg: any) => any) => void;
    gettrace: () => any;
  };
  builtins: any;
  FS: {
    writeFile: (path: string, data: string | Uint8Array) => void;
    readFile: (path: string, opts?: { encoding: string }) => string | Uint8Array;
    unlink: (path: string) => void;
    mkdir: (path: string) => void;
  };
}

// Global variable to hold Pyodide instance
let pyodideInstance: PyodideInterface | null = null;
let pyodideLoadingPromise: Promise<PyodideInterface> | null = null;

// Tracer function for step-by-step execution
const tracerCode = `
import sys
import linecache

class StepTracer:
    def __init__(self, breakpoints=None):
        self.breakpoints = set(breakpoints or [])
        self.steps = []
        self.current_line = 0
        self.last_event = None
        self.step_count = 0
        self.max_steps = 10000
        
    def trace_func(self, frame, event, arg):
        if self.step_count >= self.max_steps:
            raise Exception("Maximum step limit reached")
            
        self.step_count += 1
        
        filename = frame.f_code.co_filename
        lineno = frame.f_lineno
        func_name = frame.f_code.co_name
        
        # Skip internal frames
        if filename.startswith('<') or filename == '<string>':
            pass
        else:
            # Get source line
            line_text = linecache.getline(filename, lineno).strip()
            
            # Collect local variables
            vars_dict = {}
            for name, value in frame.f_locals.items():
                if not name.startswith('_'):
                    try:
                        vars_dict[name] = repr(value)
                    except:
                        vars_dict[name] = '<unprintable>'
            
            # Collect global variables (only user-defined)
            globals_dict = {}
            for name, value in frame.f_globals.items():
                if not name.startswith('_') and name not in ('__builtins__', '__name__', '__doc__', '__package__', '__loader__', '__spec__'):
                    try:
                        globals_dict[name] = repr(value)
                    except:
                        pass
            
            step = {
                'line': lineno,
                'event': event,
                'function': func_name,
                'filename': filename,
                'source': line_text,
                'locals': vars_dict,
                'globals': globals_dict,
            }
            self.steps.append(step)
            
            # Check breakpoint
            if lineno in self.breakpoints:
                return self.trace_func  # Continue tracing
                
        return self.trace_func

def create_tracer(breakpoints=None):
    return StepTracer(breakpoints)
`;

export class PythonWasmRuntime implements RuntimeProvider {
  public readonly info: RuntimeInfo = {
    language: "python",
    name: "Python (Pyodide/WASM)",
    version: "3.12+",
    type: "wasm",
    capabilities: {
      supportsStdin: true,
      supportsStdout: true,
      supportsStderr: true,
      supportsFileSystem: true,
      supportsNetwork: false, // Limited in browser
      maxExecutionTimeMs: 30000,
      maxMemoryMB: 128,
      supportsBreakpoints: true,
      supportsStepDebugging: true,
    },
    limitations: [
      "No native network access (fetch requires proxy)",
      "No threading/multiprocessing support",
      "Limited to 128MB memory",
      "Some C extensions not available (numpy, pandas work via micropip)",
      "File system is virtual (in-memory)",
      "Maximum 30 second execution time",
      "No audio/video/GUI libraries",
    ],
  };

  private config: LanguageRuntimeConfig["python"] = {};
  private initialized = false;
  private initializationError: string | null = null;
  private tracer: any = null;

  constructor(private runtimeConfig: RuntimeConfig = {}) {}

  async initialize(): Promise<void> {
    if (this.initialized) return;
    if (pyodileLoadingPromise) {
      pyodideInstance = await pyodileLoadingPromise;
      await this.setupTracer();
      this.initialized = true;
      return;
    }

    try {
      pyodileLoadingPromise = this.loadPyodide();
      pyodideInstance = await pyodileLoadingPromise;
      
      // Install additional packages if requested
      if (this.config.packages && this.config.packages.length > 0) {
        for (const pkg of this.config.packages) {
          await pyodideInstance.loadPackage(pkg);
        }
      }

      await this.setupTracer();
      this.initialized = true;
    } catch (error) {
      this.initializationError = error instanceof Error ? error.message : "Failed to initialize Pyodide";
      throw error;
    }
  }

  private async loadPyodide(): Promise<PyodideInterface> {
    // Load Pyodide from CDN using script tag approach
    if (typeof window !== "undefined" && !(window as any).loadPyodide) {
      await this.loadPyodideScript();
    }

    // @ts-ignore - loadPyodide is added to window by the script
    const loadPyodide = (window as any).loadPyodide;
    if (!loadPyodide) {
      throw new Error("Failed to load Pyodide - loadPyodide not available on window");
    }

    const pyodide = await loadPyodide({
      indexURL: this.runtimeConfig.wasmBasePath 
        ? `${this.runtimeConfig.wasmBasePath}/pyodide/`
        : "https://cdn.jsdelivr.net/pyodide/v0.26.2/full/",
    });

    return pyodide as unknown as PyodideInterface;
  }

  private loadPyodideScript(): Promise<void> {
    return new Promise((resolve, reject) => {
      if (typeof window === "undefined") {
        reject(new Error("Pyodide can only be loaded in browser environment"));
        return;
      }

      if ((window as any).loadPyodide) {
        resolve();
        return;
      }

      const script = document.createElement("script");
      script.src = "https://cdn.jsdelivr.net/pyodide/v0.26.2/full/pyodide.js";
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error("Failed to load Pyodide script"));
      document.head.appendChild(script);
    });
  }

  private async setupTracer(): Promise<void> {
    if (!pyodideInstance) throw new Error("Pyodide not loaded");
    
    await pyodideInstance.runPythonAsync(tracerCode);
    this.tracer = pyodideInstance.globals.get("create_tracer");
  }

  isReady(): boolean {
    return this.initialized && pyodideInstance !== null;
  }

  async execute(request: ExecutionRequest): Promise<ExecutionResult> {
    if (!this.isReady()) {
      throw new Error("Python runtime not initialized");
    }

    const startTime = performance.now();
    const traceId = `python-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    
    // Capture stdout/stderr
    let stdout = "";
    let stderr = "";
    
    const originalStdoutWrite = pyodideInstance!.sys.stdout.write;
    const originalStderrWrite = pyodideInstance!.sys.stderr.write;
    
    pyodideInstance!.sys.stdout.write = (s: string) => { stdout += s; };
    pyodideInstance!.sys.stderr.write = (s: string) => { stderr += s; };

    // Set up stdin if provided
    if (request.stdin) {
      pyodideInstance!.FS.writeFile("/tmp/stdin.txt", request.stdin);
      pyodideInstance!.sys.stdin.read = () => request.stdin!;
    }

    // Set argv
    pyodideInstance!.sys.argv = ["python", ...(request.args || [])];

    try {
      // Create tracer with breakpoints
      const tracer = this.tracer(request.breakpoints || []);
      
      // Set the trace function
      pyodideInstance!.sys.settrace(tracer.trace_func);
      
      // Execute the code
      await pyodideInstance!.runPythonAsync(request.code);
      
      // Disable tracing
      pyodideInstance!.sys.settrace(null);
      
      // Get steps from tracer
      const steps = tracer.steps;
      
      // Convert steps to our format
      const executionSteps: ExecutionStep[] = steps.map((step: any, index: number) => {
        const variables: VariableSnapshot[] = [];
        
        // Add locals
        for (const [name, value] of Object.entries(step.locals || {})) {
          variables.push({
            name,
            value: String(value),
            scope: step.function || "global",
          });
        }
        
        // Add globals
        for (const [name, value] of Object.entries(step.globals || {})) {
          variables.push({
            name,
            value: String(value),
            scope: "global",
          });
        }

        return {
          line: step.line,
          nodeId: `step-${index}`,
          description: `${step.event}: ${step.source || step.function}`,
          variables,
          output: step.event === "line" ? undefined : undefined,
        };
      });

      const executionTimeMs = performance.now() - startTime;

      return {
        success: true,
        steps: executionSteps,
        stdout,
        stderr,
        returnCode: 0,
        executionTimeMs,
        traceId,
      };
    } catch (error) {
      // Disable tracing on error
      try {
        pyodideInstance!.sys.settrace(null);
      } catch {}

      const executionTimeMs = performance.now() - startTime;
      const errorMessage = error instanceof Error ? error.message : String(error);
      
      return {
        success: false,
        steps: [],
        stdout,
        stderr,
        returnCode: 1,
        executionTimeMs,
        error: errorMessage,
        traceId,
      };
    } finally {
      // Restore stdout/stderr
      pyodideInstance!.sys.stdout.write = originalStdoutWrite;
      pyodideInstance!.sys.stderr.write = originalStderrWrite;
    }
  }

  async terminate(traceId: string): Promise<void> {
    // Pyodide doesn't support true preemption, but we can reset state
    if (pyodideInstance) {
      pyodideInstance.sys.settrace(null);
    }
  }

  // Configure Python-specific options
  configure(config: LanguageRuntimeConfig["python"]): void {
    this.config = { ...this.config, ...config };
  }

  // Get runtime info with actual version
  async getInfo(): Promise<RuntimeInfo> {
    if (pyodideInstance) {
      const version = await pyodideInstance.runPythonAsync("import sys; sys.version");
      return { ...this.info, version: String(version) };
    }
    return this.info;
  }
}

// Lazy loading function for pyodide
let pyodileLoadingPromise: Promise<PyodideInterface> | null = null;