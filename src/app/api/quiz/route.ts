import { NextRequest, NextResponse } from "next/server";
export const dynamic = "force-static";
import { chatCompletionWithFallback, estimateCodeTokens, detectCodeComplexity } from "@/lib/ai-client";
import { parseAiJson, validateQuizQuestions } from "@/lib/ai-json";
import { getProviderRegistry } from "@/lib/ai-providers";
import { getAIConfigFromHeaders, createProviderFromHeaders } from "@/lib/ai-settings";
import type { AIProvider } from "@/lib/ai-providers/types";

export const runtime = "nodejs";
export const maxDuration = 120;

const LANGUAGES: Record<string, string> = {
  javascript: "JavaScript",
  python: "Python",
  cpp: "C++",
  java: "Java",
  go: "Go",
  ruby: "Ruby",
};

const SYSTEM_PROMPT = `You are a JSON API. Output only valid JSON object. No text. No markdown. No explanations.`;

const EXAMPLE_QUIZ = {
  questions: [
    {
      "question": "What does the program print as its first line of output?",
      "options": ["1", "0", "2", "3"],
      "answer": 0,
      "explanation": "range(1, 4) produces 1, 2, 3. First iteration prints 1."
    },
    {
      "question": "What is the last value printed?",
      "options": ["1", "3", "2", "4"],
      "answer": 1,
      "explanation": "range(1, 4) produces 1, 2, 3. Last iteration prints 3."
    },
    {
      "question": "How many times does the loop run?",
      "options": ["2", "3", "4", "5"],
      "answer": 1,
      "explanation": "range(1, 4) has 3 values: 1, 2, 3."
    },
    {
      "question": "What is the value of i after the loop finishes?",
      "options": ["3", "4", "undefined", "1"],
      "answer": 1,
      "explanation": "After the last iteration i becomes 4, then the loop exits."
    },
    {
      "question": "What would range(1, 5) print instead?",
      "options": ["1 2 3", "1 2 3 4", "1 2 3 4 5", "2 3 4"],
      "answer": 1,
      "explanation": "range(1, 5) produces 1, 2, 3, 4."
    }
  ]
};

interface QuizQuestion {
  question: string;
  options: string[];
  answer: number;
  explanation: string;
}

interface QuizBody {
  code?: string;
  language?: string;
  output?: string[];
  providerId?: string;
  modelId?: string;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { code?: string; language?: string; output?: string[]; providerId?: string; modelId?: string };
    const lang = body?.language ?? "javascript";
    if (!body?.code || typeof body.code !== "string") {
      return NextResponse.json({ error: "Missing code" }, { status: 400 });
    }

    const langLabel = LANGUAGES[lang] ?? lang;
    const userContent = [
      `Language: ${langLabel}`,
      body.output && body.output.length > 0
        ? `Program output (for your reference):\n${body.output.slice(0, 40).map((l, i) => `${i + 1}. ${l}`).join("\n")}`
        : "",
      "",
      "Output ONLY a valid JSON object with a 'questions' array. No text. No markdown. No explanations.",
      "",
      "Example for: for i in range(1, 4): print(i)",
      JSON.stringify(EXAMPLE_QUIZ),
      "",
      "Code to generate quiz for:",
      "```",
      body.code,
      "```",
      "",
      "OUTPUT ONLY A VALID JSON OBJECT WITH 'questions' ARRAY. NO TEXT. NO MARKDOWN. NO EXPLANATIONS.",
      "The response MUST start with { and end with }.",
      "The 'questions' field must contain exactly 5 question objects.",
    ]
      .filter(Boolean)
      .join("\n");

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
      const registry = await getProviderRegistry();
      const resolvedProviderId = body.providerId || registry.getDefaultProvider()?.id;
      if (!resolvedProviderId) {
        return NextResponse.json({ error: "No AI provider configured. Please add an AI provider in settings." }, { status: 400 });
      }
      const registry2 = await getProviderRegistry();
      provider = registry2.getProvider(resolvedProviderId);
      if (!provider || !provider.isAvailable()) {
        return NextResponse.json({ error: `AI provider '${resolvedProviderId}' is not available or not configured` }, { status: 400 });
      }
      resolvedModelId = body.modelId || undefined;
    }

    // Quiz needs reliable JSON output
    const codeTokens = estimateCodeTokens(body.code);
    const complexity = detectCodeComplexity(body.code, lang);

    const raw = await provider.chatCompletionWithFallback({
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: userContent },
      ],
      temperature: 0.2,
      top_p: 0.95,
      max_tokens: 4096,
      seed: 42,
      timeoutMs: 90_000,
      taskType: "quiz",
      codeLength: codeTokens,
      language: lang,
      complexity,
      requireJsonMode: true,  // Critical for quiz format
      modelId: resolvedModelId,
    }, 1, 1000);

    if (!raw.trim()) {
      return NextResponse.json({ error: "Empty response from AI" }, { status: 502 });
    }

    const parsed = parseAiJson(raw, false); // no truncation repair for quizzes
    if (!parsed) {
      console.error("quiz parse failed. raw head:", raw.slice(0, 500));
      return NextResponse.json({ error: "AI returned malformed quiz JSON. Please try again." }, { status: 502 });
    }

    const validation = validateQuizQuestions(parsed.value);
    if (!validation.ok || !validation.questions) {
      console.error("quiz validation failed. head:", raw.slice(0, 300));
      return NextResponse.json({ error: "AI returned malformed quiz JSON. Please try again." }, { status: 502 });
    }

    if (parsed.tier !== "strict" || (validation.dropped ?? 0) > 0) {
      console.warn(
        `quiz accepted with tier=${parsed.tier}, dropped=${validation.dropped ?? 0}, kept=${validation.questions.length}`,
      );
    }

    return NextResponse.json({ questions: validation.questions });
  } catch (err) {
    console.error("quiz error:", err);
    return NextResponse.json({ error: "Failed to generate the quiz. Please try again." }, { status: 500 });
  }
}