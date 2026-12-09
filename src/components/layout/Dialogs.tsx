// ---------------------------------------------------------------------------
// Dialogs component (keyboard shortcuts, AI settings, schema designer)
// ---------------------------------------------------------------------------

"use client";

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AISettingsDialog } from "@/components/visualizer/AISettingsDialog";
import { SchemaDesigner } from "@/components/visualizer/SchemaDesigner";
import { Keyboard, HelpCircle } from "lucide-react";
import { SHORTCUTS } from "@/lib/constants";

interface DialogsProps {
  shortcutsOpen: boolean;
  setShortcutsOpen: (open: boolean) => void;
  settingsOpen: boolean;
  setSettingsOpen: (open: boolean) => void;
  schemaOpen: boolean;
  setSchemaOpen: (open: boolean) => void;
  code: string;
  setCode: (code: string | ((prev: string) => string)) => void;
  toast: any;
}

export function Dialogs({
  shortcutsOpen,
  setShortcutsOpen,
  settingsOpen,
  setSettingsOpen,
  schemaOpen,
  setSchemaOpen,
  code,
  setCode,
  toast,
}: DialogsProps) {
  return (
    <>
      {/* keyboard shortcuts dialog */}
      <Dialog open={shortcutsOpen} onOpenChange={setShortcutsOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Keyboard className="h-4 w-4 text-emerald-600" />
              Keyboard shortcuts
            </DialogTitle>
            <DialogDescription>Control playback without leaving the keyboard.</DialogDescription>
          </DialogHeader>
          <ul className="grid gap-2 text-sm">
            {SHORTCUTS.map((s) => (
              <li
                key={s.keys}
                className="flex items-center justify-between gap-3 rounded-lg border border-zinc-100 bg-zinc-50 px-3 py-2"
              >
                <span className="text-zinc-600">{s.label}</span>
                <kbd className="rounded border border-zinc-300 bg-white px-1.5 py-0.5 font-mono text-xs text-zinc-600">
                  {s.keys}
                </kbd>
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>

      {/* AI settings dialog */}
      <AISettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} />

      {/* schema designer (SQL mode): DDL in, sample INSERTs out — mounted on
          open so the DDL prefill always reflects the current editor code */}
      {schemaOpen && (
        <SchemaDesigner
          open
          onOpenChange={setSchemaOpen}
          code={code}
          onInsert={(inserts) => {
            setCode((c: string) => `${c}\n\n${inserts}`);
            toast({
              title: "INSERTs appended",
              description: "The generated rows were added to your editor — click Visualize to run them.",
            });
          }}
        />
      )}
    </>
  );
}