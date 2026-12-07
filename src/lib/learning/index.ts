// ---------------------------------------------------------------------------
// Learning system: XP, levels, achievements, daily challenge.
// ---------------------------------------------------------------------------

export interface LearningState {
  xp: number;
  level: number;
  streak: number;
  lastActive: string | null;
  achievements: string[];
  completedChallenges: string[];
}

export interface XpEvent {
  type: "visualize" | "step" | "breakpoint" | "predict" | "quiz" | "daily" | "share";
  language?: string;
  correct?: boolean;
}

export interface Achievement {
  id: string;
  title: string;
  description: string;
  xpReward: number;
}

export interface DailyChallenge {
  id: string;
  title: string;
  language: string;
  sampleId: string;
}

export const EMPTY_LEARNING: LearningState = {
  xp: 0,
  level: 1,
  streak: 0,
  lastActive: null,
  achievements: [],
  completedChallenges: [],
};

const ACHIEVEMENTS: Achievement[] = [
  { id: "first-visualize", title: "First Steps", description: "Visualize your first program", xpReward: 50 },
  { id: "streak-3", title: "Getting Consistent", description: "3-day streak", xpReward: 100 },
  { id: "streak-7", title: "Week Warrior", description: "7-day streak", xpReward: 250 },
  { id: "level-5", title: "Rising Star", description: "Reach level 5", xpReward: 200 },
  { id: "level-10", title: "Code Master", description: "Reach level 10", xpReward: 500 },
  { id: "quiz-perfect", title: "Quiz Whiz", description: "Perfect score on a quiz", xpReward: 150 },
  { id: "predict-streak-5", title: "Prophet", description: "5 correct predictions in a row", xpReward: 200 },
];

const DAILY_CHALLENGES: DailyChallenge[] = [
  { id: "daily-1", title: "FizzBuzz", language: "javascript", sampleId: "js-fizzbuzz" },
  { id: "daily-2", title: "Factorial", language: "python", sampleId: "py-factorial" },
  { id: "daily-3", title: "Binary Search", language: "cpp", sampleId: "cpp-binary-search" },
  { id: "daily-4", title: "QuickSort", language: "java", sampleId: "java-quicksort" },
  { id: "daily-5", title: "Fibonacci", language: "go", sampleId: "go-fibonacci" },
  { id: "daily-6", title: "Recursion", language: "ruby", sampleId: "rb-recursion" },
];

const XP_VALUES: Record<XpEvent["type"], number> = {
  visualize: 10,
  step: 2,
  breakpoint: 5,
  predict: 15,
  quiz: 20,
  daily: 100,
  share: 25,
};

export function todayISO(): string {
  return new Date().toISOString().split("T")[0];
}

export function levelForXp(xp: number): number {
  return Math.floor(Math.sqrt(xp / 50)) + 1;
}

export function loadLearning(): LearningState {
  if (typeof window === "undefined") return EMPTY_LEARNING;
  try {
    const stored = localStorage.getItem("cv-learning");
    if (!stored) return EMPTY_LEARNING;
    return JSON.parse(stored) as LearningState;
  } catch {
    return EMPTY_LEARNING;
  }
}

export function saveLearning(state: LearningState): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem("cv-learning", JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}

export function applyEvents(state: LearningState, events: XpEvent[]): { state: LearningState; gainedXp: number; leveledUpTo: number | null; unlockedAchievements: Achievement[] } {
  let gainedXp = 0;
  const newState = { ...state, achievements: [...state.achievements] };

  for (const event of events) {
    const baseXp = XP_VALUES[event.type] ?? 0;
    const bonus = event.type === "predict" && event.correct ? 10 : event.type === "quiz" && event.correct ? 10 : 0;
    gainedXp += baseXp + bonus;
  }

  newState.xp += gainedXp;
  const newLevel = levelForXp(newState.xp);
  const leveledUpTo = newLevel > state.level ? newLevel : null;

  const unlockedAchievements: Achievement[] = [];
  for (const ach of ACHIEVEMENTS) {
    if (newState.achievements.includes(ach.id)) continue;
    let unlock = false;
    if (ach.id === "first-visualize" && events.some(e => e.type === "visualize")) unlock = true;
    if (ach.id === "streak-3" && newState.streak >= 3) unlock = true;
    if (ach.id === "streak-7" && newState.streak >= 7) unlock = true;
    if (ach.id === "level-5" && newLevel >= 5) unlock = true;
    if (ach.id === "level-10" && newLevel >= 10) unlock = true;
    if (ach.id === "quiz-perfect" && events.some(e => e.type === "quiz" && e.correct)) unlock = true;
    if (ach.id === "predict-streak-5") unlock = false; // handled elsewhere
    if (unlock) {
      newState.achievements.push(ach.id);
      unlockedAchievements.push(ach);
    }
  }

  return { state: newState, gainedXp, leveledUpTo, unlockedAchievements };
}

export function getDailyChallenge(): DailyChallenge | null {
  const day = Math.floor(Date.now() / 86400000) % DAILY_CHALLENGES.length;
  return DAILY_CHALLENGES[day];
}