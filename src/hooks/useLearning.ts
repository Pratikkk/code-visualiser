// ---------------------------------------------------------------------------
// Learning hook: XP, levels, achievements, daily challenge
// ---------------------------------------------------------------------------

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  applyEvents,
  getDailyChallenge,
  levelForXp,
  loadLearning,
  saveLearning,
  todayISO,
  EMPTY_LEARNING,
  type LearningState,
  type XpEvent,
} from "@/lib/learning";
import { toast } from "@/hooks/use-toast";
import { SAMPLES } from "@/lib/samples";

interface UseLearningOptions {
  vizCode: string;
  steps: any[];
  stepIdx: number;
  challengeLoaded: boolean;
  award: (events: XpEvent[]) => void;
}

export function useLearning({
  vizCode,
  steps,
  stepIdx,
  challengeLoaded,
  award,
}: UseLearningOptions) {
  const [learning, setLearning] = useState<LearningState>(EMPTY_LEARNING);
  const learningRef = useRef(learning);
  learningRef.current = learning;

  // restore saved learning progress after mount
  useEffect(() => {
    setLearning(loadLearning());
  }, []);

  // apply XP events, persist progress and toast achievements / level ups
  const awardEvents = useCallback(
    (events: XpEvent[]) => {
      if (events.length === 0) return;
      const res = applyEvents(learningRef.current, events);
      learningRef.current = res.state;
      setLearning(res.state);
      saveLearning(res.state);
      if (res.unlockedAchievements.length > 0) {
        toast({
          title:
            res.unlockedAchievements.length === 1
              ? `Achievement unlocked: ${res.unlockedAchievements[0].title}`
              : `${res.unlockedAchievements.length} achievements unlocked!`,
          description: res.unlockedAchievements.map((a) => a.title).join(" · "),
        });
      } else if (res.leveledUpTo) {
        toast({
          title: `Level up — you are now level ${res.leveledUpTo}`,
          description: `+${res.gainedXp} XP earned. Keep exploring to level up again.`,
        });
      }
    },
    [toast],
  );

  // restore saved learning progress after mount
  useEffect(() => {
    setLearning(loadLearning());
  }, []);

  // daily challenge
  const dailyChallenge = useMemo(
    () =>
      getDailyChallenge(
        SAMPLES.map((s) => ({
          sampleId: s.id,
          title: s.name,
          language: s.language,
          code: s.code,
        })),
      ),
    [],
  );
  const dailyDone = learning.stats.dailyCompleted.includes(todayISO());

  // reaching the final step completes a run
  const completedRunRef = useRef("");
  useEffect(() => {
    if (steps.length < 2) return;
    const last = Math.min(stepIdx, steps.length - 1);
    if (last !== steps.length - 1) return;
    if (completedRunRef.current === vizCode) return;
    completedRunRef.current = vizCode;
    const events: XpEvent[] = [{ type: "complete-run" }];
    if (challengeLoaded) events.push({ type: "daily-challenge" });
    award(events);
  }, [stepIdx, steps, vizCode, challengeLoaded, award]);

  return { learning, setLearning, award: awardEvents, dailyChallenge, dailyDone };
}