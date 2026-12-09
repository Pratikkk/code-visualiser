import { NextRequest, NextResponse } from "next/server";
export const dynamic = "force-static";
import {
  chatCompletionWithFallback,
  getCachedAnalyze,
  setCachedAnalyze,
  estimateCodeTokens,
  detectCodeComplexity
} from "@/lib/ai-client";
import { parseAiJson, validateAiTrace, type ParseTier } from "@/lib/ai-json";
import { getProviderRegistry, providerTemplates } from "@/lib/ai-providers";
import { getAIConfigFromHeaders, createProviderFromHeaders } from "@/lib/ai-settings";
import type { AIProvider } from "@/lib/ai-providers/types";

export const runtime = "nodejs";
export const maxDuration = 120;

const LANGUAGES: Record<string, string> = {
  python: "Python",
  cpp: "C++",
  java: "Java",
  go: "Go",
  ruby: "Ruby",
};

const SYSTEM_PROMPT = `You are a JSON API. Output only valid JSON. No text. No markdown. No explanations.`;

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { code?: string; language?: string; providerId?: string; modelId?: string };
    const lang = body?.language ?? "";
    if (!body?.code || typeof body.code !== "string") {
      return NextResponse.json({ error: "Missing code" }, { status: 400 });
    }
    if (!LANGUAGES[lang]) {
      return NextResponse.json({ error: "Unsupported language" }, { status: 400 });
    }

    // Extract AI config from request headers (BYOK)
    const byokConfig = getAIConfigFromHeaders(req.headers);
    const byokProvider = createProviderFromHeaders(req.headers);

    // Determine which provider to use: BYOK headers take precedence,
    // then body.providerId, then registry default
    let provider: AIProvider | undefined;
    let resolvedModelId: string | undefined;

    if (byokProvider) {
      provider = byokProvider;
      resolvedModelId = byokConfig.model || undefined;
    } else {
      const registry = getProviderRegistry();
      const resolvedProviderId = body.providerId || registry.getDefaultProvider()?.id;
      if (!resolvedProviderId) {
        return NextResponse.json({ error: "No AI provider configured. Please add an AI provider in settings." }, { status: 400 });
      }
      const registry2 = getProviderRegistry();
      provider = registry2.getProvider(resolvedProviderId);
      if (!provider || !provider.isAvailable()) {
        return NextResponse.json({ error: `AI provider '${resolvedProviderId}' is not available or not configured` }, { status: 400 });
      }
      resolvedModelId = body.modelId || undefined;
    }

    // Few-shot examples to force JSON-only output
    const exampleLoop = {
      nodes: [
        { id: "n1", kind: "start", label: "START", line: 1, col: 0, row: 0, section: "main" },
        { id: "n2", kind: "process", label: "let i = 1", line: 1, col: 0, row: 1, section: "main" },
        { id: "n3", kind: "decision", label: "i <= 3", line: 1, col: 0, row: 2, section: "main" },
        { id: "n4", kind: "io", label: "console.log(i)", line: 2, col: 1, row: 3, section: "main" },
        { id: "n5", kind: "process", label: "i++", line: 1, col: 0, row: 4, section: "main" },
        { id: "n6", kind: "end", label: "END", line: 1, col: 0, row: 5, section: "main" },
      ],
      edges: [
        { id: "e1", from: "n1", to: "n2", kind: "main" },
        { id: "e2", from: "n2", to: "n3", kind: "main" },
        { id: "e3", from: "n3", to: "n4", kind: "main", label: "true" },
        { id: "e4", from: "n3", to: "n6", kind: "false", label: "false" },
        { id: "e5", from: "n4", to: "n5", kind: "main" },
        { id: "e6", from: "n5", to: "n3", kind: "loop" },
      ],
      steps: [
        { nodeId: "n2", desc: "let i = 1", line: 1, vars: [{ name: "i", value: "1", scope: "global" }] },
        { nodeId: "n3", desc: "i <= 3 -> true", line: 1, vars: [] },
        { nodeId: "n4", desc: "console.log(i) -> 1", line: 2, vars: [], output: "1" },
        { nodeId: "n5", desc: "i++ -> 2", line: 1, vars: [{ name: "i", value: "2", scope: "global" }] },
        { nodeId: "n3", desc: "i <= 3 -> true", line: 1, vars: [] },
        { nodeId: "n4", desc: "console.log(i) -> 2", line: 2, vars: [], output: "2" },
        { nodeId: "n5", desc: "i++ -> 3", line: 1, vars: [{ name: "i", value: "3", scope: "global" }] },
        { nodeId: "n3", desc: "i <= 3 -> true", line: 1, vars: [] },
        { nodeId: "n4", desc: "console.log(i) -> 3", line: 2, vars: [], output: "3" },
        { nodeId: "n5", desc: "i++ -> 4", line: 1, vars: [{ name: "i", value: "4", scope: "global" }] },
        { nodeId: "n3", desc: "i <= 3 -> false", line: 1, vars: [] },
        { nodeId: "n6", desc: "END", line: 1, vars: [] },
      ],
    };

    const exampleRecursion = {
      nodes: [
        { id: "n1", kind: "start", label: "START", line: 1, col: 0, row: 0, section: "main" },
        { id: "n2", kind: "process", label: "define factorial", line: 1, col: 0, row: 1, section: "main" },
        { id: "n3", kind: "io", label: "call factorial(4)", line: 4, col: 0, row: 2, section: "main" },
        { id: "n4", kind: "end", label: "END", line: 4, col: 0, row: 3, section: "main" },
        { id: "n5", kind: "start", label: "call factorial(n)", line: 1, col: 0, row: 0, section: "fn:factorial" },
        { id: "n6", kind: "decision", label: "n <= 1", line: 2, col: 0, row: 1, section: "fn:factorial" },
        { id: "n7", kind: "return", label: "return 1", line: 3, col: 1, row: 2, section: "fn:factorial" },
        { id: "n8", kind: "process", label: "return n * factorial(n-1)", line: 4, col: 1, row: 2, section: "fn:factorial" },
        { id: "n9", kind: "io", label: "call factorial(n-1)", line: 4, col: 2, row: 2, section: "fn:factorial" },
        { id: "n10", kind: "end", label: "return factorial", line: 4, col: 0, row: 3, section: "fn:factorial" },
      ],
      edges: [
        { id: "e1", from: "n1", to: "n2", kind: "main" },
        { id: "e2", from: "n2", to: "n3", kind: "main" },
        { id: "e3", from: "n3", to: "n4", kind: "main" },
        { id: "e4", from: "n5", to: "n6", kind: "main" },
        { id: "e5", from: "n6", to: "n7", kind: "main", label: "true" },
        { id: "e6", from: "n6", to: "n8", kind: "false", label: "false" },
        { id: "e7", from: "n7", to: "n10", kind: "main" },
        { id: "e8", from: "n8", to: "n9", kind: "main" },
        { id: "e9", from: "n9", to: "n5", kind: "main" },
      ],
      steps: [
        { nodeId: "n2", desc: "define factorial", line: 1, vars: [] },
        { nodeId: "n3", desc: "call factorial(4)", line: 4, vars: [] },
        { nodeId: "n5", desc: "enter factorial(4)", line: 1, vars: [{ name: "n", value: "4", scope: "fn:factorial" }] },
        { nodeId: "n6", desc: "n <= 1 -> false", line: 2, vars: [] },
        { nodeId: "n8", desc: "return 4 * factorial(3)", line: 4, vars: [] },
        { nodeId: "n9", desc: "call factorial(3)", line: 4, vars: [] },
        { nodeId: "n5", desc: "enter factorial(3)", line: 1, vars: [{ name: "n", value: "3", scope: "fn:factorial" }] },
        { nodeId: "n6", desc: "n <= 1 -> false", line: 2, vars: [] },
        { nodeId: "n8", desc: "return 3 * factorial(2)", line: 4, vars: [] },
        { nodeId: "n9", desc: "call factorial(2)", line: 4, vars: [] },
        { nodeId: "n5", desc: "enter factorial(2)", line: 1, vars: [{ name: "n", value: "2", scope: "fn:factorial" }] },
        { nodeId: "n6", desc: "n <= 1 -> false", line: 2, vars: [] },
        { nodeId: "n8", desc: "return 2 * factorial(1)", line: 4, vars: [] },
        { nodeId: "n9", desc: "call factorial(1)", line: 4, vars: [] },
        { nodeId: "n5", desc: "enter factorial(1)", line: 1, vars: [{ name: "n", value: "1", scope: "fn:factorial" }] },
        { nodeId: "n6", desc: "n <= 1 -> true", line: 2, vars: [] },
        { nodeId: "n7", desc: "return 1", line: 3, vars: [] },
        { nodeId: "n10", desc: "exit factorial -> 1", line: 4, vars: [] },
        { nodeId: "n10", desc: "exit factorial -> 2", line: 4, vars: [] },
        { nodeId: "n10", desc: "exit factorial -> 6", line: 4, vars: [] },
        { nodeId: "n10", desc: "exit factorial -> 24", line: 4, vars: [] },
        { nodeId: "n3", desc: "print(24) -> 24", line: 4, vars: [], output: "24" },
        { nodeId: "n4", desc: "END", line: 4, vars: [] },
      ],
    };

    // C++ example with multiple functions and STL
    const exampleCpp = {
      nodes: [
        { id: "n1", kind: "start", label: "START", line: 10, col: 0, row: 0, section: "main" },
        { id: "n2", kind: "process", label: "vector<int> fibs", line: 16, col: 0, row: 1, section: "main" },
        { id: "n3", kind: "decision", label: "i < 8", line: 17, col: 0, row: 2, section: "main" },
        { id: "n4", kind: "io", label: "fibs.push_back(fibonacci(i))", line: 18, col: 1, row: 3, section: "main" },
        { id: "n5", kind: "process", label: "i++", line: 17, col: 0, row: 4, section: "main" },
        { id: "n6", kind: "io", label: "printVector(fibs)", line: 20, col: 0, row: 5, section: "main" },
        { id: "n7", kind: "end", label: "END", line: 21, col: 0, row: 6, section: "main" },
        { id: "n8", kind: "start", label: "call fibonacci(n)", line: 3, col: 0, row: 0, section: "fn:fibonacci" },
        { id: "n9", kind: "decision", label: "n <= 1", line: 4, col: 0, row: 1, section: "fn:fibonacci" },
        { id: "n10", kind: "return", label: "return n", line: 5, col: 1, row: 2, section: "fn:fibonacci" },
        { id: "n11", kind: "process", label: "return fib(n-1)+fib(n-2)", line: 6, col: 1, row: 2, section: "fn:fibonacci" },
        { id: "n12", kind: "io", label: "call fibonacci(n-1)", line: 6, col: 2, row: 2, section: "fn:fibonacci" },
        { id: "n13", kind: "io", label: "call fibonacci(n-2)", line: 6, col: 2, row: 3, section: "fn:fibonacci" },
        { id: "n14", kind: "end", label: "return fibonacci", line: 6, col: 0, row: 3, section: "fn:fibonacci" },
        { id: "n15", kind: "start", label: "call printVector(v)", line: 10, col: 0, row: 0, section: "fn:printVector" },
        { id: "n16", kind: "process", label: "for (int x : v)", line: 11, col: 0, row: 1, section: "fn:printVector" },
        { id: "n17", kind: "io", label: "cout << x", line: 11, col: 1, row: 2, section: "fn:printVector" },
        { id: "n18", kind: "end", label: "return printVector", line: 12, col: 0, row: 3, section: "fn:printVector" },
      ],
      edges: [
        { id: "e1", from: "n1", to: "n2", kind: "main" },
        { id: "e2", from: "n2", to: "n3", kind: "main" },
        { id: "e3", from: "n3", to: "n4", kind: "main", label: "true" },
        { id: "e4", from: "n3", to: "n6", kind: "false", label: "false" },
        { id: "e5", from: "n4", to: "n5", kind: "main" },
        { id: "e6", from: "n5", to: "n3", kind: "loop" },
        { id: "e7", from: "n3", to: "n6", kind: "main" },
        { id: "e8", from: "n6", to: "n7", kind: "main" },
        { id: "e9", from: "n8", to: "n9", kind: "main" },
        { id: "e10", from: "n9", to: "n10", kind: "main", label: "true" },
        { id: "e11", from: "n9", to: "n11", kind: "false", label: "false" },
        { id: "e12", from: "n10", to: "n14", kind: "main" },
        { id: "e13", from: "n11", to: "n12", kind: "main" },
        { id: "e14", from: "n12", to: "n8", kind: "main" },
        { id: "e15", from: "n11", to: "n13", kind: "main" },
        { id: "e15", from: "n13", to: "n8", kind: "main" },
        { id: "e17", from: "n15", to: "n16", kind: "main" },
        { id: "e18", from: "n16", to: "n17", kind: "main", label: "true" },
        { id: "e19", from: "n16", to: "n18", kind: "false", label: "false" },
        { id: "e20", from: "n17", to: "n16", kind: "loop" },
      ],
      steps: [
        { nodeId: "n2", desc: "vector<int> fibs", line: 16, vars: [{ name: "fibs", value: "[]", scope: "main" }] },
        { nodeId: "n3", desc: "i < 8 -> true", line: 17, vars: [{ name: "i", value: "0", scope: "main" }] },
        { nodeId: "n4", desc: "fibs.push_back(fibonacci(0)) -> 0", line: 18, vars: [{ name: "fibs", value: "[0]", scope: "main" }] },
        { nodeId: "n5", desc: "i++ -> 1", line: 17, vars: [{ name: "i", value: "1", scope: "main" }] },
        { nodeId: "n3", desc: "i < 8 -> true", line: 17, vars: [] },
        { nodeId: "n4", desc: "fibs.push_back(fibonacci(1)) -> 1", line: 18, vars: [{ name: "fibs", value: "[0, 1]", scope: "main" }] },
        { nodeId: "n3", desc: "i < 8 -> false", line: 17, vars: [{ name: "i", value: "8", scope: "main" }] },
        { nodeId: "n6", desc: "printVector([0,1,1,2,3,5,8,13])", line: 20, vars: [], output: "0 1 1 2 3 5 8 13" },
        { nodeId: "n7", desc: "END", line: 21, vars: [] },
      ],
    };

    const userContent = [
      `Language: ${LANGUAGES[lang]}`,
      "",
      "Example 1 - loop: for (let i=1;i<=3;i++) console.log(i)",
      JSON.stringify(exampleLoop),
      "",
      "Example 2 - recursion: def factorial(n): if n<=1: return 1; return n*factorial(n-1); print(factorial(4))",
      JSON.stringify(exampleRecursion),
      "",
      "Example 3 - C++ with STL & multiple functions: fibonacci + vector + range-for",
      JSON.stringify(exampleCpp),
      "",
      "Code to simulate:",
      "```",
      body.code,
      "```",
      "",
      "OUTPUT ONLY A VALID JSON OBJECT. NO TEXT. NO MARKDOWN. NO EXPLANATIONS.",
    ].join("\n");

    // Check cache first — same code + language returns instantly.
    // The cache holds the *validated* trace, so cached hits skip re-validation.
    const cached = getCachedAnalyze(body.code, lang);
    if (cached) {
      return NextResponse.json({ trace: JSON.parse(cached) });
    }

    // Detect complexity for model selection
    const codeTokens = estimateCodeTokens(body.code);
    const complexity = detectCodeComplexity(body.code, lang);
    const needsLargeContext = codeTokens > 15000 || complexity === "large-codebase" || complexity === "complex";
    const maxTokens = needsLargeContext ? 12288 : 8192;  // More tokens for complex/recursive
    // Per-model deadline; the fallback chain fails over instead of retrying a
    // stalled model, so worst case ≈ 2× this, not 2×retry×models.
    const timeoutMs = needsLargeContext ? 120_000 : 60_000;

    // Provider already resolved above (BYOK headers or registry default)
    if (!provider || !provider.isAvailable()) {
      return NextResponse.json({ error: "No AI provider configured or available. Please add an AI provider in settings." }, { status: 400 });
    }

    // Use fallback chain with auto model selection
    let raw: string;
    try {
      const chatOpts: any = {
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: userContent },
        ],
        temperature: 0,
        top_p: 1,
        max_tokens: maxTokens,
        seed: 42,
        timeoutMs,
        taskType: "analyze",
        codeLength: codeTokens,
        language: lang,
        complexity,
        preferSpeed: !needsLargeContext,
      };

      // If specific model requested, use it directly
      if (resolvedModelId) {
        raw = await provider.chatCompletionWithModel(resolvedModelId, {
          ...chatOpts,
          max_tokens: maxTokens,
        });
      } else {
        raw = await provider.chatCompletionWithFallback(chatOpts, 1, 1000);
      }
    } catch (err) {
      console.error("analyze AI error:", err);
      return NextResponse.json({ error: "AI request failed or timed out. Please try again." }, { status: 502 });
    }

    if (!raw.trim()) {
      return NextResponse.json({ error: "Empty response from AI" }, { status: 502 });
    }

    // Tiered parse: strict first, lenient repairs later, truncation repair last.
    const parsed = parseAiJson(raw, true);
    if (!parsed) {
      console.error("analyze parse failed (no JSON found). raw head:", raw.slice(0, 500));
      return NextResponse.json({ error: "AI returned malformed JSON. Please try again." }, { status: 502 });
    }

    // Structural validation: drop invalid nodes/edges/steps, reject empty traces.
    const validation = validateAiTrace(parsed.value);
    if (!validation.ok || !validation.trace) {
      console.error(
        `analyze validation failed (tier=${parsed.tier}): ${validation.reason}. raw head:`,
        raw.slice(0, 500),
      );
      return NextResponse.json({ error: "AI returned an invalid visualization trace. Please try again." }, { status: 502 });
    }

    const { nodes, edges, steps } = validation.dropped ?? {};
    const droppedTotal = (nodes ?? 0) + (edges ?? 0) + (steps ?? 0);
    if (parsed.tier !== "strict" || droppedTotal > 0) {
      console.warn(
        `analyze trace accepted with tier=${parsed.tier as ParseTier}, dropped=${droppedTotal} ` +
          `(nodes=${nodes ?? 0}, edges=${edges ?? 0}, steps=${steps ?? 0}, vars=${validation.dropped?.vars ?? 0})`,
      );
    }

    // Cache the sanitized trace (not the raw text) so cache hits are pre-validated.
    setCachedAnalyze(body.code, lang, JSON.stringify(validation.trace));
    return NextResponse.json({
      trace: validation.trace,
      meta: { parseTier: parsed.tier, dropped: validation.dropped },
    });
  } catch (err) {
    console.error("analyze error:", err);
    return NextResponse.json({ error: "Failed to analyze the code. Please try again." }, { status: 500 });
  }
}