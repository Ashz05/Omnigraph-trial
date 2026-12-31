# Repository Front-End Agents

The front-end agent setup for this repository is split into one coordinator and four focused specialist agents, all stored under `.agents/agents/` so they are **only discovered inside this repository** (not globally).

## Architecture

```mermaid
flowchart TD
    lead["frontend (Coordinator)"]
    ui["frontend-ui (UI, HTML & CSS)"]
    logic["frontend-logic (JS/TS, State & Data)"]
    a11y["frontend-a11y (Accessibility & UX)"]
    qa["frontend-qa (Performance & QA)"]

    lead --> ui
    lead --> logic
    lead --> a11y
    lead --> qa
```

## Agent Breakdown

| Agent | File | Role | When to use |
| :--- | :--- | :--- | :--- |
| `frontend` | [frontend.md](./agents/frontend.md) | Lead coordinator | Multi-part features, planning, delegating across specialists, and integrating results |
| `frontend-ui` | [frontend-ui.md](./agents/frontend-ui.md) | UI & styling | Components, semantic HTML, modern CSS, design tokens, responsive layouts, animations |
| `frontend-logic` | [frontend-logic.md](./agents/frontend-logic.md) | Logic & state | Client-side JS/TS, state management, routing, form handling, validation, API/data adapters |
| `frontend-a11y` | [frontend-a11y.md](./agents/frontend-a11y.md) | Accessibility | WCAG compliance, keyboard navigation, focus management, ARIA, color contrast, reduced motion |
| `frontend-qa` | [frontend-qa.md](./agents/frontend-qa.md) | QA & performance | Core Web Vitals (LCP/INP/CLS), bundle/render performance, lint, typecheck, tests, build checks |

## Scoping & Boundaries

- **Repository-only access**: Every agent lives in `.agents/agents/` at the repo root and is not registered in `~/.gemini/config/agents/`.
- **Graph protection**: None of these agents modify `.pg` schemas, `.gq` queries/mutations, or graph data unless explicitly requested. Any work-queue reads/writes follow [AGENTS.md](../AGENTS.md) for the `beads` Omnigraph store.
- **No unrequested scaffolding**: Because this repo does not yet contain a front-end stack, the agents inspect first and ask before adding frameworks or dependencies.

## Usage

- **Run directly** from inside this repository:
  - `agy --agent frontend`
  - `agy --agent frontend-ui`
  - `agy --agent frontend-logic`
  - `agy --agent frontend-a11y`
  - `agy --agent frontend-qa`
- **Inspect loaded agents** in the CLI: `/agents` (or `agy agent` in a shell).
- **Delegate as subagents**: Ask the main session (or `frontend`) to delegate to any of the `frontend-*` agents.

## Typical Workflow

1. **`frontend`** inspects the repo, clarifies stack/UX questions, and splits the task.
2. **`frontend-ui`** builds markup, layout, and styles; **`frontend-logic`** implements client-side behavior, state, and data flows.
3. **`frontend-a11y`** reviews/fixes semantics, keyboard navigation, focus, ARIA, and contrast.
4. **`frontend-qa`** runs available lint/typecheck/test/build checks and audits performance before sign-off.
