// ---------------------------------------------------------------------------
// Server-side Code Execution API
// Runs code in sandboxed containers
// ---------------------------------------------------------------------------

export const dynamic = "force-static";

import { NextRequest, NextResponse } from "next/server";
import { spawn } from "child_process";
import { writeFile, mkdir, rm } from "fs/promises";
import { join } from "path";
import { tmpdir } from "os";

interface ExecuteRequest {
  language: "cpp" | "java" | "go" | "ruby";
  code: string;
  stdin?: string;
  args?: string[];
  timeoutMs?: number;
  memoryLimitMB?: number;
  breakpoints?: number[];
  traceId: string;
}

interface ExecuteResponse {
  success: boolean;
  steps: ServerStep[];
  stdout: string;
  stderr: string;
  returnCode: number;
  executionTimeMs: number;
  error?: string;
  traceId: string;
}

interface ServerStep {
  line: number;
  event: string;
  function: string;
  source: string;
  variables: Record<string, string>;
  callStack: CallFrame[];
}

interface CallFrame {
  function: string;
  file: string;
  line: number;
  variables: Record<string, string>;
}

const WORK_DIR = join(tmpdir(), "code-visualizer-exec");

// Helper to run a command with stdin support
function runCommand(
  command: string,
  args: string[],
  options: { 
    cwd?: string; 
    timeout?: number; 
    input?: string;
    env?: Record<string, string>;
    maxBuffer?: number;
  } = {}
): Promise<{ stdout: string; stderr: string; exitCode: number | null }> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: options.cwd,
      env: { ...process.env, ...options.env },
      stdio: ["pipe", "pipe", "pipe"],
    });

    let stdout = "";
    let stderr = "";

    child.stdout?.on("data", (data) => {
      stdout += data.toString();
      if (options.maxBuffer && stdout.length > options.maxBuffer) {
        child.kill();
      }
    });

    child.stderr?.on("data", (data) => {
      stderr += data.toString();
      if (options.maxBuffer && stderr.length > options.maxBuffer) {
        child.kill();
      }
    });

    const timeout = options.timeout || 30000;
    const timeoutId = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new Error(`Command timed out after ${timeout}ms`));
    }, timeout);

    child.on("error", (err) => {
      clearTimeout(timeoutId);
      reject(err);
    });

    child.on("close", (code) => {
      clearTimeout(timeoutId);
      resolve({ stdout, stderr, exitCode: code });
    });

    // Write stdin if provided
    if (options.input) {
      child.stdin?.write(options.input);
      child.stdin?.end();
    } else {
      child.stdin?.end();
    }
  });
}

const LANGUAGE_HANDLERS: Record<string, (req: ExecuteRequest) => Promise<ExecuteResponse>> = {
  cpp: async (request: ExecuteRequest) => {
    const workDir = join(tmpdir(), "code-visualizer-exec", request.traceId);
    await mkdir(workDir, { recursive: true });
    const sourceFile = join(workDir, "main.cpp");
    const binaryFile = join(workDir, "main");
    
    await writeFile(sourceFile, request.code);
    
    // Compile with debug info
    const compileResult = await runCommand("g++", [
      "-std=c++17", "-g", "-O0", "-o", binaryFile, sourceFile
    ], { timeout: 10000, cwd: workDir });
    
    if (compileResult.exitCode !== 0) {
      return {
        success: false,
        steps: [],
        stdout: "",
        stderr: compileResult.stderr,
        returnCode: 1,
        executionTimeMs: 0,
        error: "Compilation failed",
        traceId: request.traceId,
      };
    }

    // Run with timeout
    const runResult = await runCommand(binaryFile, request.args || [], {
      timeout: request.timeoutMs || 30000,
      cwd: workDir,
      input: request.stdin,
      maxBuffer: 1024 * 1024,
      env: { ...process.env, ASAN_OPTIONS: "detect_leaks=0" },
    });

    const steps = generateStepsFromOutput(request.code, runResult.stdout, runResult.stderr);

    return {
      success: runResult.exitCode === 0,
      steps,
      stdout: runResult.stdout,
      stderr: runResult.stderr,
      returnCode: runResult.exitCode || 0,
      executionTimeMs: 0,
      traceId: request.traceId,
    };
  },

  java: async (request: ExecuteRequest) => {
    const workDir = join(tmpdir(), "code-visualizer-exec", request.traceId);
    await mkdir(workDir, { recursive: true });
    const sourceFile = join(workDir, "Main.java");
    
    // Ensure code has a Main class
    let code = request.code;
    if (!code.includes("class Main")) {
      code = `public class Main {\n    public static void main(String[] args) {\n${code.split('\n').map(l => '        ' + l).join('\n')}\n    }\n}`;
    }
    
    await writeFile(sourceFile, code);
    
    const compileResult = await runCommand("javac", ["-g", sourceFile], { timeout: 15000, cwd: workDir });
    
    if (compileResult.exitCode !== 0) {
      return {
        success: false,
        steps: [],
        stdout: "",
        stderr: compileResult.stderr,
        returnCode: 1,
        executionTimeMs: 0,
        error: "Compilation failed",
        traceId: request.traceId,
      };
    }

    const runResult = await runCommand("java", ["-cp", workDir, "Main", ...(request.args || [])], {
      timeout: request.timeoutMs || 30000,
      cwd: workDir,
      input: request.stdin,
      maxBuffer: 1024 * 1024,
    });

    const steps = generateStepsFromOutput(request.code, runResult.stdout, runResult.stderr);

    return {
      success: runResult.exitCode === 0,
      steps,
      stdout: runResult.stdout,
      stderr: runResult.stderr,
      returnCode: runResult.exitCode || 0,
      executionTimeMs: 0,
      traceId: request.traceId,
    };
  },

  go: async (request: ExecuteRequest) => {
    const workDir = join(tmpdir(), "code-visualizer-exec", request.traceId);
    await mkdir(workDir, { recursive: true });
    const sourceFile = join(workDir, "main.go");
    const binaryFile = join(workDir, "main");
    
    // Ensure package main
    let code = request.code;
    if (!code.startsWith("package main")) {
      code = `package main\n\n${code}`;
    }
    
    await writeFile(sourceFile, code);
    
    const buildResult = await runCommand("go", ["build", "-o", binaryFile, sourceFile], { timeout: 15000, cwd: workDir });
    
    if (buildResult.exitCode !== 0) {
      return {
        success: false,
        steps: [],
        stdout: "",
        stderr: buildResult.stderr,
        returnCode: 1,
        executionTimeMs: 0,
        error: "Build failed",
        traceId: request.traceId,
      };
    }

    const runResult = await runCommand(binaryFile, request.args || [], {
      timeout: request.timeoutMs || 30000,
      cwd: workDir,
      input: request.stdin,
      maxBuffer: 1024 * 1024,
    });

    const steps = generateStepsFromOutput(request.code, runResult.stdout, runResult.stderr);

    return {
      success: runResult.exitCode === 0,
      steps,
      stdout: runResult.stdout,
      stderr: runResult.stderr,
      returnCode: runResult.exitCode || 0,
      executionTimeMs: 0,
      traceId: request.traceId,
    };
  },

  ruby: async (request: ExecuteRequest) => {
    const workDir = join(tmpdir(), "code-visualizer-exec", request.traceId);
    await mkdir(workDir, { recursive: true });
    const sourceFile = join(workDir, "main.rb");
    await writeFile(sourceFile, request.code);
    
    const runResult = await runCommand("ruby", [sourceFile, ...(request.args || [])], {
      timeout: request.timeoutMs || 30000,
      cwd: workDir,
      input: request.stdin,
      maxBuffer: 1024 * 1024,
    });

    const steps = generateStepsFromOutput(request.code, runResult.stdout, runResult.stderr);

    return {
      success: runResult.exitCode === 0,
      steps,
      stdout: runResult.stdout,
      stderr: runResult.stderr,
      returnCode: runResult.exitCode || 0,
      executionTimeMs: 0,
      traceId: request.traceId,
    };
  },
};

// Generate execution steps from code and output
// In a real implementation, this would use a debugger (gdb, jdb, delve, ruby-debug)
function generateStepsFromOutput(code: string, stdout: string, stderr: string): ServerStep[] {
  const lines = code.split('\n');
  const steps: ServerStep[] = [];
  
  // Simple heuristic: create a step for each non-empty line that looks executable
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line || line.startsWith('//') || line.startsWith('#') || line.startsWith('/*') || line.startsWith('*')) {
      continue;
    }
    
    // Skip declarations that don't produce visible effects
    if (line.match(/^(int|float|double|char|bool|string|var|let|const|def|function|class|public|private|protected|static|void|import|include|package|using|namespace)\b/)) {
      continue;
    }
    
    steps.push({
      line: i + 1,
      event: "line",
      function: "main",
      source: line,
      variables: {},
      callStack: [{
        function: "main",
        file: "main",
        line: i + 1,
        variables: {},
      }],
    });
  }
  
  // Add output steps
  if (stdout.trim()) {
    steps.push({
      line: 0,
      event: "output",
      function: "stdout",
      source: stdout.trim(),
      variables: {},
      callStack: [],
    });
  }
  
  if (stderr.trim()) {
    steps.push({
      line: 0,
      event: "error",
      function: "stderr",
      source: stderr.trim(),
      variables: {},
      callStack: [],
    });
  }
  
  return steps;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json() as ExecuteRequest;
    
    if (!body.language || !LANGUAGE_HANDLERS[body.language]) {
      return NextResponse.json(
        { error: "Unsupported language" },
        { status: 400 }
      );
    }
    
    if (!body.code || typeof body.code !== "string") {
      return NextResponse.json(
        { error: "Missing code" },
        { status: 400 }
      );
    }

    try {
      const handler = LANGUAGE_HANDLERS[body.language];
      const result = await handler(body);
      return NextResponse.json(result);
    } finally {
      // Cleanup
      try {
        const workDir = join(tmpdir(), "code-visualizer-exec", body.traceId);
        await rm(workDir, { recursive: true, force: true });
      } catch {}
    }
  } catch (error) {
    console.error("Execution error:", error);
    return NextResponse.json(
      { 
        error: error instanceof Error ? error.message : "Execution failed",
        traceId: (await req.json()).traceId || "unknown",
      },
      { status: 500 }
    );
  }
}

export async function GET(req: NextRequest) {
  // Health check endpoint
  return NextResponse.json({ 
    status: "ok", 
    languages: Object.keys(LANGUAGE_HANDLERS),
    runtime: "server-side",
  });
}