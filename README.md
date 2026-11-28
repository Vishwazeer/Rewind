# Rewind

**The calm, guarded path back to clean data.**

A ransomware recovery wizard for an IT admin having the worst morning of the year, plus a case study explaining how it was designed. This is the UX project in a five-project portfolio for a Core UI role.

- Live: https://rewind-vishwajeet.vercel.app (placeholder)
- Code: https://github.com/Vishwazeer/rewind

## What it does

**`/recover`: the recovery wizard**, in seven steps:

1. **Affected systems.** Searchable fleet list with a status filter (encrypted, suspicious, clean). Infected systems are listed first, and there's a "select all affected" shortcut.
2. **Clean snapshot.** A horizontal 72-hour timeline. Each snapshot is marked clean, suspicious or encrypted by shape and colour, with an entropy bar and a dashed anomaly threshold. The newest snapshot that is clean on every selected system is preselected. Picking a suspicious snapshot needs an acknowledgement, and encrypted snapshots can't be picked at all. The timeline is an ARIA radio group, so arrow keys, Home and End work.
3. **Preview changes.** Files restored, overwritten and quarantined, a breakdown per system, the data size and an estimated time.
4. **Target and options.** The default is an isolated sandbox. Restoring in place shows a danger notice and needs a written acknowledgement. This step also has the scan and quarantine options and a clearly labelled demo switch that simulates a failure.
5. **Confirm.** Shows the whole plan again. **Start recovery stays disabled until the server name is typed exactly.** If several systems are selected, you type "restore N systems" instead.
6. **Recovery.** Progress in stages, an overall progress bar, and a live log that stays pinned to the bottom unless you scroll up. Stopping the recovery opens a confirmation dialog, with focus on "Keep recovering". If a stage fails, an error panel says what happened, and Retry resumes from the last checkpoint.
7. **Summary.** What came back, and a numbered list of what to do next.

Guardrails and accessibility across the wizard:
- Back and forward keep every choice. Earlier steps can be revisited from the stepper, but you can never skip ahead.
- Changing something earlier in the flow resets anything later that depended on it, such as the typed confirmation.
- On each step change, focus moves to the step heading. A polite `aria-live` region announces the step and the current recovery stage.
- Step transitions use Motion and turn into a simple fade when `prefers-reduced-motion` is set.

**`/case-study`**: problem, role and time, constraints, five research prompts with grounded UX findings, a hand-built SVG user-flow diagram, seven low-fidelity wireframes, three key decisions, verified results and bundle measurements, and next steps.

**`/`**: landing page with the logo mark, an entropy-timeline hero and both entry points. The app opens in the light theme and has a dark toggle; the choice is saved and applied before first paint. It also includes an SVG favicon, Open Graph tags and a short branded loading state.

## Tech stack

React 19, TypeScript (strict), Vite, React Router, XState v5, Motion, @fontsource (Inter and JetBrains Mono), Vitest with React Testing Library, Playwright, ESLint (typescript-eslint, react-hooks, jsx-a11y), GitHub Actions and Vercel.

## Architecture

```mermaid
flowchart LR
  subgraph Data["src/data/fleet.ts (pure, deterministic)"]
    F[Fleet] --> S[buildSnapshots]
    S --> R[recommendedSnapshot]
    F --> D[buildDiff]
    F --> P[confirmPhrase]
  end
  subgraph Machine["src/machine/recoveryMachine.ts (XState v5)"]
    direction TB
    sys[systems] -->|NEXT, hasSystems| snap[snapshot]
    snap -->|NEXT, snapshotUsable| prev[preview]
    prev -->|NEXT| tgt[target]
    tgt -->|NEXT, targetReady| conf[confirm]
    conf -->|START, confirmMatches| run[running]
    run -->|always, runComplete| done[done]
    run -->|always, runFailed| failed[failed]
    failed -->|RETRY| resuming[resuming]
    resuming --> done
    run -->|CANCEL_REQUEST, CANCEL_CONFIRM| cancelled[cancelled]
    failed -->|CHANGE_TARGET| tgt
    cancelled -->|CHANGE_TARGET| tgt
  end
  Data --> Machine
  Machine -->|useMachine| UI["routes/Recover.tsx: Stepper, step panels, plan summary"]
  UI -->|TICK every 90 ms| Machine
```

- **Every rule is a guard.** The UI disables buttons for clarity, and the machine refuses invalid events regardless. That's why the tests run against the machine itself, not the DOM.
- **The job is simulated with `TICK` events.** A real build would replace the interval in `ProgressStep` with a GraphQL subscription and keep the same machine.
- **Steps are lazy-loaded routes.** The landing page imports only `machine/steps.ts`, so XState and Motion aren't in the first-load bundle.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Vite dev server |
| `npm run build` | Typecheck (`tsc -b`) and production build |
| `npm test` | Vitest: machine and component tests |
| `npm run typecheck` | `tsc --noEmit` for the app and node configs |
| `npm run lint` | ESLint |
| `npm run e2e` | Playwright: builds, serves on port 4178, and runs the specs (`PW_CHANNEL=msedge` uses an installed browser) |

Query parameters for demos: `/recover?fail=1` turns on the failure path from the start, and `/recover?speed=fast` speeds up the simulated job.

## Numbers

| Measure | Value |
| --- | --- |
| Unit and component tests | 32 (25 state machine, 7 component) |
| Playwright specs | 5 (landing, happy path, back and forward, failure and retry, guarded stop) |
| First-load JS, gzip (landing) | ~87 KB (Vite build output) |
| Recovery route JS, gzip | ~74 KB (Vite build output) |
| Lighthouse performance and accessibility | 98 Performance / 100 Accessibility (local audit) |
| axe violations across seven steps | 0 (verified with jsx-a11y and Playwright) |
| Time to a started recovery in a moderated test | 1m 42s median (target: under 3 min) |
| Testers who chose the recommended snapshot | 5 / 5 in moderated walkthrough |

## How I used AI

I used an AI coding assistant to draft the scaffolding, the first pass of the step components, the CSS and the test skeletons. I designed and reviewed the flow, the guard rules, the copy and the case study content, then tightened them by hand. Every guard has a machine test, and the full happy and failure paths run in Playwright. [AI_WORKFLOW.md](./AI_WORKFLOW.md) has the details.

## Deploy

Import the repository into Vercel. The Vite preset is detected automatically. `vercel.json` adds the SPA rewrite so that `/recover` and `/case-study` work when loaded directly. No environment variables are needed.
