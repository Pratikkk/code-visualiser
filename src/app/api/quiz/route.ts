import { NextRequest, NextResponse } from "next/server";
import JSON5 from "json5";
import { chatCompletionWithFallback, estimateCodeTokens, detectCodeComplexity } from "@/lib/ai-client";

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
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as QuizBody;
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

    // Quiz needs reliable JSON output
    const codeTokens = estimateCodeTokens(body.code);
    const complexity = detectCodeComplexity(body.code, lang);

    const raw = await chatCompletionWithFallback({
      messages: [
        { role: "assistant", content: SYSTEM_PROMPT },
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
    }, 1, 1000);

    if (!raw.trim()) {
      return NextResponse.json({ error: "Empty response from AI" }, { status: 502 });
    }

    // Extract JSON object (expecting { "questions": [...] })
    let jsonText = raw.trim();
    jsonText = jsonText.replace(/```json/gi, "").replace(/```/g, "").trim();
    
    // Find first { and last }
    const start = jsonText.indexOf("{");
    const end = jsonText.lastIndexOf("}");
    if (start < 0 || end <= start) {
      console.error("quiz parse failed - no JSON object. raw:", raw.slice(0, 500));
      return NextResponse.json({ error: "AI returned malformed quiz JSON. Please try again." }, { status: 502 });
    }
    jsonText = jsonText.slice(start, end + 1);

    let parsed: unknown;
    try {
      parsed = JSON.parse(jsonText);
    } catch {
      try {
        parsed = JSON5.parse(jsonText);
      } catch {
        console.error("quiz parse failed. head:", raw.slice(0, 300));
        return NextResponse.json({ error: "AI returned malformed quiz JSON. Please try again." }, { status: 502 });
      }
    }

    if (!parsed || typeof parsed !== "object") {
      return NextResponse.json({ error: "AI returned an unexpected quiz format" }, { status: 502 });
    }

    const parsedObj = parsed as Record<string, unknown>;
    const questionsArray = parsedObj.questions;
    if (!Array.isArray(questionsArray)) {
      console.error("quiz parse failed - no questions array. keys:", Object.keys(parsedObj));
      return NextResponse.json({ error: "AI returned malformed quiz JSON. Please try again." }, { status: 502 });
    }

    const questions: QuizQuestion[] = [];
    for (const q of questionsArray) {
      if (!q || typeof q !== "object") continue;
      const obj = q as Record<string, unknown>;
      const question = typeof obj.question === "string" ? obj.question : "";
      const options = Array.isArray(obj.options)
        ? obj.options.filter((o): o is string => typeof o === "string").slice(0, 4)
        : [];
      const answer = typeof obj.answer === "number" ? obj.answer : -1;
      const explanation = typeof obj.explanation === "string" ? obj.explanation : "";
      if (question && options.length >= 2 && answer >= 0 && answer < options.length) {
        questions.push({ question, options, answer, explanation });
      }
    }

    if (questions.length === 0) {
      return NextResponse.json({ error: "The AI produced no valid quiz questions. Try again." }, { status: 502 });
    }

    return NextResponse.json({ questions });
  } catch (err) {
    console.error("quiz error:", err);
    return NextResponse.json({ error: "Failed to generate the quiz. Please try again." }, { status: 500 });
  }
}
