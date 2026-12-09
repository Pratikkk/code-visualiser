import { NextRequest } from "next/server";
export const dynamic = "force-static";
import { streamChatCompletion, getProviderRegistry } from "@/lib/ai-client";
import { getAIConfigFromHeaders, createProviderFromHeaders } from "@/lib/ai-settings";
import type { AIProvider } from "@/lib/ai-providers/types";

export const runtime = "nodejs";
export const maxDuration = 60;

interface ComplexityBody {
  code: string;
  language?: string;
  estimate?: string | null;
  basis?: string;
  recursion?: string | null;
  maxLoopDepth?: number;
  measured?: {
    steps: number;
    calls: number;
    maxCallDepth: number;
    uniqueLines: number;
  };
  providerId?: string;
  modelId?: string;
}

const LANGUAGES: Record<string, string> = {
  javascript: "JavaScript",
  python: "Python",
  cpp: "C++",
  java: "Java",
  go: "Go",
  ruby: "Ruby",
};

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as ComplexityBody;
    if (!body?.code || typeof body.code !== "string") {
      return new Response(JSON.stringify({ error: "Missing code" }), { status: 400 });
    }
    const lang = LANGUAGES[body.language ?? "javascript"] ?? "JavaScript";

    const systemPrompt = `You are an expert algorithms tutor inside an interactive code visualizer app.
The user wrote a ${lang} program and the app produced a static time-complexity estimate for it.
Explain Big-O notation concepts clearly for a learner. Use Markdown. Keep answers under 220 words.
Never invent behavior that is not in the provided data. If the static estimate may be wrong
(e.g. the loop bound doesn't scale with input), say so honestly and give the more accurate class.`;

    const userContent = [
      "Explain the time complexity of this program for a learner.",
      "",
      "```",
      body.code,
      "```",
      "",
      `Static estimate: ${body.estimate ?? "unknown"}`,
      body.basis ? `Why the app estimated this: ${body.basis}` : "",
      body.recursion ? `Recursion detected: ${body.recursion}` : "",
      body.maxLoopDepth !== undefined ? `Max loop nesting depth: ${body.maxLoopDepth}` : "",
      body.measured
        ? `Measured on the current run: ${body.measured.steps} steps, ${body.measured.calls} function calls, max call depth ${body.measured.maxCallDepth}.`
        : "",
      "",
      "Cover, concisely:",
      "1. Why this program has this complexity class (point at the actual loops / recursion).",
      "2. How the work grows when the input gets 10x bigger.",
      "3. One concrete way to improve it (if any).",
    ]
      .filter(Boolean)
      .join("\n");

    // Extract AI config from request headers (BYOK)
    const byokConfig = getAIConfigFromHeaders(req.headers);
    const byokProvider = createProviderFromHeaders(req.headers);

    const encoder = new TextEncoder();
    const registry = await getProviderRegistry();

    // Determine which provider to use: BYOK headers take precedence,
    // then body.providerId, then registry default
    let provider: AIProvider | undefined;
    let resolvedModelId: string | undefined;

    if (byokProvider) {
      provider = byokProvider;
      resolvedModelId = byokConfig.model || undefined;
    } else {
      const resolvedProviderId = body.providerId || registry.getDefaultProvider()?.id;
      if (!resolvedProviderId) {
        return new Response(JSON.stringify({ error: "No AI provider configured. Please add an AI provider in settings." }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        });
      }
      const registry2 = await getProviderRegistry();
      provider = registry2.getProvider(resolvedProviderId);
      if (!provider || !provider.isAvailable()) {
        return new Response(JSON.stringify({ error: `AI provider '${resolvedProviderId}' is not available or not configured` }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        });
      }
      resolvedModelId = body.modelId || undefined;
    }

    const aiStream = await provider.streamChatCompletion({
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userContent },
      ],
      taskType: "complexity",
      temperature: 0.5,
      max_tokens: 1024,
      modelId: resolvedModelId,
    });

    const stream = new ReadableStream<string>({
      async start(controller) {
        try {
          for await (const chunk of aiStream) {
            controller.enqueue(chunk);
          }
          controller.close();
        } catch (err) {
          controller.error(err);
        }
      },
    });

    const textStream = new ReadableStream({
      async start(controller) {
        const reader = stream.getReader();
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            controller.enqueue(encoder.encode(value));
          }
          controller.close();
        } catch (err) {
          controller.error(err);
        }
      },
    });

    return new Response(textStream, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    console.error("complexity explain error:", err);
    return new Response(JSON.stringify({ error: "Failed to generate explanation. Please try again." }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
}