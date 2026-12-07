# Code Visualizer

Watch code execute **step by step on an interactive flowchart** — with live variable
state, memory, call stack, console output, breakpoints, and AI explanations.

JavaScript and SQL run in real engines **in your browser**. Python, C++, Java, Go,
and Ruby are simulated into the same trace format by an LLM and rendered identically.

## Features

- **Step-through execution** — play/pause, variable speed, loop playback, scrubbing
- **Interactive flowchart** — zoom/pan, visited-edge trail, decision badges, iteration counters
- **Breakpoints** — click line numbers, hit them during playback, undo/redo
- **Inspector panels** — variables (with value history), console, memory, call stack,
  recursion tree, Big-O analysis, AI tutor, quizzes, learning progress
- **Predict mode** — guess the next step before it happens (streak scoring + XP)
- **SQL visualizer** — real in-browser engine: DDL/DML, joins, aggregates, animated
  row changes, plus a schema designer that generates FK-aware sample data
- **Engagement** — XP, levels, achievements, daily streaks and daily challenge
- **Share & export** — shareable URLs (code encoded in the hash) and Markdown reports

## Getting started

```bash
bun install

# create your local env (never committed — see .gitignore)
cp .env.example .env.local   # then paste your NVIDIA_API_KEY into .env.local (optional)

bun run dev                  # http://localhost:3000
```

Get a free key at [build.nvidia.com](https://build.nvidia.com). JavaScript and SQL
work fully without any key.

**Bring Your Own Key (BYOK):** Click the gear icon (⚙️) in the header to open AI Settings.
Enter your own OpenAI-compatible API key, base URL, and model. Keys are stored in your
browser's localStorage only and sent per-request via headers — never persisted server-side.
Works with NVIDIA NIM, OpenAI, Anthropic, local LLMs (Ollama, LM Studio), or any
OpenAI-compatible proxy.

### Environment files

| File | Purpose | Committed? |
|------|---------|------------|
| `.env.example` | Template with safe placeholders | ✅ yes |
| `.env` | Non-secret config (e.g. `DATABASE_URL`) | ❌ gitignored |
| `.env.local` | **Secrets** — `NVIDIA_API_KEY` lives here; overrides `.env` | ❌ gitignored |

> Secrets belong in `.env.local` locally and in your hosting provider's secret
> manager in production — never in a committed file.

## Supported languages

| Language | Engine | Notes |
|----------|--------|-------|
| JavaScript | Native interpreter (browser) | Subset: `let/const/var`, control flow, functions, arrays, `console.log`, `Math.*` |
| SQL | Native mini-engine (browser) | `CREATE/INSERT/SELECT/UPDATE/DELETE/DROP`, joins, aggregates, constraints |
| Python, C++, Java, Go, Ruby | AI-simulated trace | Requires an AI key (yours via Settings ⚙️, or server's `NVIDIA_API_KEY`); results cached in memory |

## Architecture

```
src/
├── app/
│   ├── page.tsx                 # main three-panel UI (code | flowchart | inspector)
│   └── api/
│       ├── analyze/             # AI trace generation (JSON mode, tiered parsing)
│       ├── explain/             # streaming AI tutor
│       ├── quiz/                # AI-generated multiple-choice quizzes
│       └── complexity/          # streaming Big-O explanations
├── components/
│   ├── ui/                      # shadcn/ui primitives actually in use
│   └── visualizer/              # flowchart canvas, panels, editor, overlays
├── hooks/                       # toast, breakpoint undo/redo history
└── lib/
    ├── interpreter/             # JS lexer → parser → tracer → flowchart builder
    ├── sql-engine.ts            # in-browser SQL engine with step snapshots
    ├── ai-client.ts             # AI client: provider abstraction + model selection + failover (BYOK ready)
    ├── ai-json.ts               # tiered JSON parser + schema validation
    ├── ai-trace.ts              # AI trace → internal CompileResult adapter
    ├── visual-state.ts          # derived badges + traversed edges per step
    ├── complexity.ts            # Big-O estimation (AST + text heuristics)
    ├── predict.ts               # "guess the next step" question generator
    ├── learning.ts              # XP, levels, achievements, daily challenge
    └── sample-data.ts           # FK-aware sample INSERT generator
```

**AI pipeline** (`/api/analyze`): few-shot prompted trace request → tiered parsing
(`strict → fenced → extracted → lenient → truncated-repair`) → schema validation
(dangling edges/steps dropped with counts) → in-memory LRU cache. Two models are
configured in `src/lib/ai-client.ts`: `z-ai/glm-5.3-flash` (fast, primary) and
`nvidia/nemotron-3-ultra-550b-a55b` (quality, failover for complex code).

**Bring Your Own Key (BYOK):** Users can configure their own AI provider via the
Settings dialog (gear icon ⚙️). The app supports NVIDIA NIM, OpenAI, Anthropic,
and any OpenAI-compatible endpoint (Ollama, LM Studio, custom proxies). Keys are
stored in browser localStorage only, sent per-request via `x-ai-key`,
`x-ai-base-url`, `x-ai-model` headers, and never logged or persisted server-side.
The server's `NVIDIA_API_KEY` serves as an optional fallback.

## Scripts

| Command | Description |
|---------|-------------|
| `bun run dev` | Dev server on port 3000 |
| `bun run build` | Production build (standalone output) |
| `bun run start` | Run the standalone production build |
| `bun run lint` | ESLint |

## Keyboard shortcuts

| Keys | Action |
|------|--------|
| `Space` | Play / pause |
| `←` / `→` | Previous / next step |
| `Home` / `End` | First / last step |
| `[` / `]` | Previous / next console output |
| `B` | Toggle breakpoint at current line |
| `L` / `N` / `S` | Loop / narration / sound effects |
| `Ctrl/⌘ + Enter` | Visualize code |
| `?` | Shortcut help |

## Deployment

`bun run build` produces a standalone server (`.next/standalone`). Provide
`NVIDIA_API_KEY` through the host's environment/secret manager as an optional
server-side fallback — the repo must never contain real keys. Per-user keys flow
from the browser via headers (set in the Settings dialog), so the server key is
not required for users who bring their own. See the git history note: a leaked
key was purged from history and rotated; treat anything committed before
2026-12-06 as untrusted.
