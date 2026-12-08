// ---------------------------------------------------------------------------
// Application constants
// ---------------------------------------------------------------------------

import type { Language } from "@/lib/samples";

export const SPEEDS = [
  { value: "900", label: "0.5x" },
  { value: "420", label: "1x" },
  { value: "180", label: "2x" },
  { value: "70", label: "5x" },
] as const;

export const SHORTCUTS = [
  { keys: "Space", label: "Play / pause" },
  { keys: "→", label: "Next step" },
  { keys: "←", label: "Previous step" },
  { keys: "Home", label: "Jump to first step" },
  { keys: "End", label: "Jump to last step" },
  { keys: "[", label: "Previous console output" },
  { keys: "]", label: "Next console output" },
  { keys: "B", label: "Toggle breakpoint at current line" },
  { keys: "L", label: "Toggle loop playback" },
  { keys: "N", label: "Toggle voice narration" },
  { keys: "S", label: "Toggle sound effects" },
  { keys: "Ctrl/⌘ + Enter", label: "Visualize code" },
  { keys: "?", label: "Show this help" },
] as const;

export const LANG_HINTS: Record<string, string> = {
  javascript: "Supports let/const, if/else, while/for, functions, arrays, console.log",
  python: "Simulated by AI: def, for/while, if/elif/else, lists, print, f-strings",
  cpp: "Simulated by AI: main(), if/else, for/while, arrays, cout, functions",
  java: "Simulated by AI: classes, main(), if/else, for/while, System.out.println",
  go: "Simulated by AI: package main, fmt.Println, for loops, := short vars",
  ruby: "Simulated by AI: def...end, puts, while, each blocks, string interpolation",
  sql: "Runs in a mini in-browser database: CREATE TABLE, INSERT, SELECT, UPDATE, DELETE, DROP",
};

export const KNOWN_LANGS = new Set<string>();

export function initKnownLangs(languages: { id: string }[]) {
  KNOWN_LANGS.clear();
  for (const l of languages) KNOWN_LANGS.add(l.id);
}

export function langLabel(id: string, languages: { id: string; label: string }[]): string {
  return languages.find((l) => l.id === id)?.label ?? id;
}