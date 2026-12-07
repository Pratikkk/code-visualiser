// ---------------------------------------------------------------------------
// Sound effects for step-by-step execution feedback.
// ---------------------------------------------------------------------------

export type SoundType = "break" | "value-change" | "print" | "finish" | "error" | "step";

const AUDIO_CTX = typeof window !== "undefined" ? new (window.AudioContext || (window as any).webkitAudioContext)() : null;
let enabled = true;

function playTone(freq: number, duration: number, type: OscillatorType = "sine", volume = 0.1): void {
  if (!enabled || !AUDIO_CTX) return;
  const osc = AUDIO_CTX.createOscillator();
  const gain = AUDIO_CTX.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.value = volume;
  osc.connect(gain);
  gain.connect(AUDIO_CTX.destination);
  const now = AUDIO_CTX.currentTime;
  osc.start(now);
  osc.stop(now + duration);
}

export function classifyStepSound(step: { kind?: string; output?: string; vars?: { name: string; value: string }[] }): SoundType {
  if (step.output) return "print";
  if (step.kind === "decision") return "break";
  if (step.vars && step.vars.length > 0) return "value-change";
  return "step";
}

export const sfx = {
  play(type: SoundType): void {
    switch (type) {
      case "break": playTone(440, 0.08, "square", 0.08); break;
      case "value-change": playTone(660, 0.06, "sine", 0.06); break;
      case "print": playTone(880, 0.1, "triangle", 0.07); break;
      case "finish": playTone(523.25, 0.2, "sine", 0.1); setTimeout(() => playTone(659.25, 0.2, "sine", 0.1), 150); setTimeout(() => playTone(783.99, 0.3, "sine", 0.1), 300); break;
      case "error": playTone(220, 0.3, "sawtooth", 0.1); break;
      case "step": playTone(330, 0.04, "sine", 0.04); break;
    }
  },
  setEnabled(v: boolean): void { enabled = v; },
  isEnabled(): boolean { return enabled; },
};