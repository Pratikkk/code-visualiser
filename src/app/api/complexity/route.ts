import { NextRequest, NextResponse } from "next/server";
import { analyzeComplexity, type ComplexityResult } from "@/lib/complexity";
import ZAI from "z-ai-web-dev-sdk";

export const runtime = "nodejs";
export const maxDuration = 300;

const COMPLEXITY_SYSTEM = `You are a time-complexity analysis assistant. Given a program's source code plus a heuristic Big-O estimate (loop nesting depth, call tree, per-line hot spots from an execution trace), refine and confirm the classification.

Respond with ONLY one valid JSON object (no markdown fences, no commentary) with this exact shape:
{
  "bigO": "O(1) | O(log n) | O(n) | O(n log n) | O(n^2) | O(n^3) | O(2^n) | O(?)",
  "reasoning": "<one or two sentences explaining the classification>",
  "dominantOperations": ["short phrase 1", "short phrase 2"]
};

Rules:
- Trust the heuristic's loop depth and call structure unless it clearly contradicts the code.
- If the heuristic says O(?) because the depth is unusual, give the best-fit class and say so.
- If recursion branches (e.g. fib(n-1)+fib(n-2)), the answer is O(2^n).
- A single halving loop is O(log n); a single normal loop is O(n); two nested loops O(n^2); three O(n^3).
- dominantOperations should be short noun phrases like "nested loop iteration", "recursive calls", "halving loop iteration".
- Keep reasoning concise. Do not include code fences.`;

// Lazily instantiate the SDK client (it reads .z-ai-config).
let zai: ZAI | null = null;
async function getZai(): Promise<ZAI> {
  if (!zai) zai = await ZAI.create();
  return zai;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      code?: string;
      language?: string;
      program?: { body: unknown[] };
      calls?: { fn: string; args: string }[];
      steps?: { line: number; desc: string }[];
    };
    const code = body?.code;
    if (!code || typeof code !== "string") {
      return NextResponse.json({ error: "Missing code" }, { status: 400 });
    }

    // 1. Heuristic estimate (no network).
    const heuristic = analyzeComplexity(code, body.program, body.calls, body.steps);

    // 2. Refine with the LLM (backend only).
    let llmRefined: {
      bigO?: string;
      reasoning?: string;
      dominantOperations?: string[];
    } | null = null;
    try {
      const client = await getZai();
      const userContent = [
        `Language: ${body.language ?? "unknown"}`,
        "",
        "Heuristic estimate (JSON):",
        JSON.stringify({
          bigO: heuristic.bigO,
          loopDepth: heuristic.loopDepth,
          callCount: heuristic.callCount,
          recursive: heuristic.recursive,
          halving: heuristic.dominantOperations.some((o) => o.includes("halving")),
        }),
        "",
        "Source code:",
        "```",
        code,
        "```",
        "",
        "Per-line hot spots:",
        JSON.stringify(heuristic.hotSpots),
      ].join("\n");

      const res = await client.chat.completions.create({
        model: "nvidia/nemotron-3.5-super-vl-120b-a12b",
        messages: [
          { role: "system", content: COMPLEXITY_SYSTEM },
          { role: "user", content: userContent },
        ],
        stream: false,
        temperature: 0,
        thinking: { type: "disabled" },
      });

      const raw =
        typeof res === "string" ? res : res.choices?.[0]?.message?.content ?? "";
      if (raw.trim()) {
        const cleaned = raw.replace(/```json/gi, "```").trim();
        const start = cleaned.indexOf("{");
        const end = cleaned.lastIndexOf("}");
        if (start >= 0 && end > start) {
          const parsed = JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
          llmRefined = {
            bigO: typeof parsed.bigO === "string" ? parsed.bigO : undefined,
            reasoning: typeof parsed.reasoning === "string" ? parsed.reasoning : undefined,
            dominantOperations:
              Array.isArray(parsed.dominantOperations)
                ? parsed.dominantOperations.filter((x) => typeof x === "string")
                : undefined,
          };
        }
      }
    } catch (err) {
      // LLM refinement is best-effort; fall back to the heuristic.
      console.error("complexity LLM refinement failed:", err);
    }

    const refined = {
      bigO: llmRefined?.bigO,
      reasoning: llmRefined?.reasoning,
      dominantOperations: llmRefined?.dominantOperations ?? [],
    };
    const result: ComplexityResult = {
      bigO: (refined.bigO as ComplexityResult["bigO"]) ?? heuristic.bigO,
      reasoning:
        refined.reasoning ??
        heuristic.reasoning +
          (llmRefined ? " (LLM-refined)" : " (heuristic only; LLM unavailable)"),
      dominantOperations:
        refined.dominantOperations?.length > 0
          ? refined.dominantOperations
          : heuristic.dominantOperations,
      confidence: heuristic.confidence,
      loopDepth: heuristic.loopDepth,
      callCount: heuristic.callCount,
      recursive: heuristic.recursive,
      hotSpots: heuristic.hotSpots,
    };

    return NextResponse.json({
      bigO: result.bigO,
      reasoning: result.reasoning,
      dominantOperations: result.dominantOperations,
    });
  } catch (err) {
    console.error("complexity error:", err);
    return NextResponse.json(
      { error: "Failed to analyze complexity. Please try again." },
      { status: 500 },
    );
  }
}
