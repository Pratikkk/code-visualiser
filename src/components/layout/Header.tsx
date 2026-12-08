// ---------------------------------------------------------------------------
// Header component
// ---------------------------------------------------------------------------

"use client";

import { Button } from "@/components/ui/button";
import {
  Workflow,
  HelpCircle,
  Keyboard,
  Share2,
  BarChart3,
  FileDown,
  Repeat,
  Layers,
  Volume2,
  VolumeX,
  Gauge,
  Wand2,
  Table2,
  Flag,
  Settings,
} from "lucide-react";
import { SHORTCUTS } from "@/lib/constants";

interface HeaderProps {
  shortcutsOpen: boolean;
  setShortcutsOpen: (open: boolean) => void;
  settingsOpen: boolean;
  setSettingsOpen: (open: boolean) => void;
  language: string;
  langLabel: (id: string) => string;
  copyShareLink: () => void;
  exportReport: () => void;
  steps: any[];
  isSql: boolean;
  setSchemaOpen: (open: boolean) => void;
  learning: any;
  levelForXp: (xp: number) => { level: number; title: string };
  dailyChallenge: any;
  dailyDone: boolean;
  challengeLoaded: boolean;
  loadSample: (id: string) => void;
  onPredictModeToggle: () => void;
  predictMode: boolean;
  predScore: { correct: number; wrong: number; streak: number; best: number };
  copyShareLink: () => void;
  exportReport: () => void;
  onLoadChallenge: () => void;
}

export function Header({
  shortcutsOpen,
  setShortcutsOpen,
  settingsOpen,
  setSettingsOpen,
  language,
  langLabel,
  copyShareLink,
  exportReport,
  steps,
  isSql,
  setSchemaOpen,
  learning,
  levelForXp,
  dailyChallenge,
  dailyDone,
  challengeLoaded,
  loadSample,
  onPredictModeToggle,
  predictMode,
  predScore,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-20 border-b border-zinc-200 bg-white/90 backdrop-blur supports-[backdrop-filter]:bg-white/70">
      <div className="mx-auto flex h-14 w-full max-w-[1680px] items-center gap-3 px-4">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-600 text-white shadow-sm">
          <Workflow className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <h1 className="truncate text-base font-semibold text-zinc-900">Code Visualizer</h1>
          <p className="hidden truncate text-xs text-zinc-500 sm:block">
            Watch JavaScript, Python, C++, Java, Go, Ruby and SQL execute step by step — flowcharts for code, live tables for databases
          </p>
        </div>
        <div className="ml-auto flex items-center gap-2 text-xs text-zinc-500">
          <kbd className="hidden rounded border border-zinc-300 bg-zinc-50 px-1.5 py-0.5 font-mono md:inline">←</kbd>
          <span className="hidden md:inline">/</span>
          <kbd className="hidden rounded border border-zinc-300 bg-zinc-50 px-1.5 py-0.5 font-mono md:inline">→</kbd>
          <span className="hidden md:inline">step</span>
          <kbd className="hidden rounded border border-zinc-300 bg-zinc-50 px-1.5 py-0.5 font-mono md:inline">space</kbd>
          <span className="hidden md:inline">play</span>
          <kbd className="hidden rounded border border-zinc-300 bg-zinc-50 px-1.5 py-0.5 font-mono md:inline">⌘↵</kbd>
          <span className="hidden md:inline">run</span>
          <kbd className="hidden rounded border border-zinc-300 bg-zinc-50 px-1.5 py-0.5 font-mono md:inline">?</kbd>
          <span className="hidden md:inline">help</span>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-zinc-500 hover:text-zinc-800"
            onClick={() => setShortcutsOpen(true)}
            aria-label="Show keyboard shortcuts"
            title="Keyboard shortcuts"
          >
            <HelpCircle className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-zinc-500 hover:text-zinc-800"
            onClick={() => setSettingsOpen(true)}
            aria-label="AI settings"
            title="AI settings"
          >
            <Settings className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </header>
  );
}