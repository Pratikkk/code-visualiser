// ---------------------------------------------------------------------------
// Footer component
// ---------------------------------------------------------------------------

"use client";

export function Footer() {
  return (
    <footer className="mt-auto border-t border-zinc-200 bg-white">
      <div className="mx-auto flex h-11 w-full max-w-[1680px] items-center justify-between px-4 text-xs text-zinc-400">
        <span>Code Visualizer — step-through flowcharts, breakpoints, insights, shareable links &amp; AI tutoring</span>
        <span className="hidden sm:inline">JavaScript &amp; SQL run in your browser. Python, C++ &amp; friends are simulated by AI before visualizing.</span>
      </div>
    </footer>
  );
}