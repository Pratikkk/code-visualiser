"use client";

import { useEffect, useRef, useState } from "react";
import { PrimaryButton } from "@/components/ui/primary-button";
import { SecondaryButton } from "@/components/ui/secondary-button";
import { AlertBanner } from "@/components/ui/alert-banner";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  ClipboardCheck,
  Loader2,
  CheckCircle2,
  XCircle,
  RotateCcw,
  Trophy,
} from "lucide-react";
import { buildAIHeaders } from "@/lib/ai-settings";

interface QuizQuestion {
  question: string;
  options: string[];
  answer: number;
  explanation: string;
}

interface Props {
  code: string;
  language: string;
  output: string[];
  /** fired once per generated quiz, after the last question is answered */
  onComplete?: (correct: number, total: number) => void;
}

export function QuizPanel({ code, language, output, onComplete }: Props) {
  const [questions, setQuestions] = useState<QuizQuestion[] | null>(null);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const reportedRef = useRef(false);
  const quizAbortRef = useRef<AbortController | null>(null);

  const generate = async () => {
    if (quizAbortRef.current) quizAbortRef.current.abort();
    const ctrl = new AbortController();
    quizAbortRef.current = ctrl;
    setLoading(true);
    setError("");
    setQuestions(null);
    setAnswers({});
    reportedRef.current = false;
    try {
      const res = await fetch("/api/quiz", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...buildAIHeaders() },
        body: JSON.stringify({ code, language, output }),
        signal: ctrl.signal,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Request failed");
      setQuestions(data.questions);
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return;
      setError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setLoading(false);
      quizAbortRef.current = null;
    }
  };

  const answeredCount = questions ? Object.keys(answers).length : 0;
  const correctCount = questions
    ? Object.entries(answers).filter(([i, a]) => questions[Number(i)]?.answer === a).length
    : 0;
  const allAnswered = questions !== null && answeredCount === questions.length;

  // report the finished quiz once per generated quiz
  useEffect(() => {
    if (allAnswered && !reportedRef.current) {
      reportedRef.current = true;
      onComplete?.(correctCount, questions?.length ?? 0);
    }
    if (!allAnswered) reportedRef.current = false;
  }, [allAnswered, correctCount, questions, onComplete]);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex items-center gap-2">
        <PrimaryButton
          onClick={generate}
          disabled={loading || !code}
        >
          {loading ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <ClipboardCheck className="mr-2 h-4 w-4" />
          )}
          {questions ? "New quiz" : "Generate quiz with AI"}
        </PrimaryButton>
        {questions && answeredCount > 0 && (
          <Badge variant="outline" className="gap-1 border-emerald-300 text-emerald-700">
            <Trophy className="h-3 w-3" />
            {correctCount}/{answeredCount}
          </Badge>
        )}
      </div>

      {error && <AlertBanner variant="error" message={error} />}

      {questions && (
        <ScrollArea className="min-h-0 flex-1 rounded-lg border border-zinc-200">
          <div className="space-y-4 p-3">
            {allAnswered && (
              <div
                className={`rounded-lg border px-3 py-2.5 text-sm font-medium ${
                  correctCount === questions.length
                    ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                    : correctCount >= questions.length / 2
                      ? "border-amber-300 bg-amber-50 text-amber-800"
                      : "border-rose-300 bg-rose-50 text-rose-700"
                }`}
              >
                Quiz complete: {correctCount}/{questions.length} correct.{" "}
                {correctCount === questions.length
                  ? "Perfect — you can trace this program in your head!"
                  : "Step through the visualization to see where your tracing went wrong."}
              </div>
            )}

            {questions.map((q, qi) => {
              const picked = answers[qi];
              const answered = picked !== undefined;
              return (
                <div key={qi} className="rounded-lg border border-zinc-200 bg-white p-3">
                  <p className="mb-2 text-sm font-medium text-zinc-800">
                    <span className="mr-1.5 text-zinc-400">{qi + 1}.</span>
                    {q.question}
                  </p>
                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    {q.options.map((opt, oi) => {
                      const isAnswer = oi === q.answer;
                      const isPicked = oi === picked;
                      let cls = "border-zinc-200 bg-white hover:border-emerald-400 hover:bg-emerald-50 text-zinc-700";
                      if (answered && isAnswer) cls = "border-emerald-500 bg-emerald-50 text-emerald-800 font-medium";
                      else if (answered && isPicked && !isAnswer) cls = "border-rose-400 bg-rose-50 text-rose-700";
                      else if (answered) cls = "border-zinc-200 bg-zinc-50 text-zinc-400";
                      return (
                        <button
                          key={oi}
                          onClick={() => !answered && setAnswers((a) => ({ ...a, [qi]: oi }))}
                          disabled={answered}
                          className={`flex items-center justify-between gap-1.5 rounded-lg border px-2.5 py-2 text-left text-xs transition-all ${cls}`}
                        >
                          <span className="truncate font-mono">{opt}</span>
                          {answered && isAnswer && <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />}
                          {answered && isPicked && !isAnswer && <XCircle className="h-3.5 w-3.5 shrink-0 text-rose-500" />}
                        </button>
                      );
                    })}
                  </div>
                  {answered && q.explanation && (
                    <p className="mt-2 rounded-md bg-zinc-50 px-2.5 py-2 text-xs leading-relaxed text-zinc-600">
                      {q.explanation}
                    </p>
                  )}
                </div>
              );
            })}

            <SecondaryButton
              onClick={generate}
              className="w-full"
              size="sm"
            >
              <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
              Regenerate quiz
            </SecondaryButton>
          </div>
        </ScrollArea>
      )}

      {!questions && !loading && !error && (
        <div className="rounded-lg border border-dashed border-zinc-300 bg-zinc-50 p-4 text-sm text-zinc-500">
          The AI tutor turns the current program into a 5-question multiple-choice quiz: predict
          outputs, final variable values, loop counts, and which branches run. Answer, then check
          yourself against the step-by-step visualization.
        </div>
      )}
    </div>
  );
}
