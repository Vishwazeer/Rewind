# AI workflow

How AI was used on Rewind, what a human must review, and how the result is tested.

## What AI drafted

- Project scaffolding: Vite, TypeScript, ESLint, Vitest and Playwright configs, CI workflow, `vercel.json`.
- The first version of the XState machine from a written list of steps and guard rules.
- The simulated fleet and snapshot data (`src/data/fleet.ts`): deterministic hashing so every render and test sees the same world.
- Step components, the timeline, the progress view and the CSS built on the shared family tokens.
- Test skeletons for every transition and guard, and the Playwright specs.
- A first draft of the case-study copy, flow diagram and wireframes.

## What I decided and wrote by hand

- The flow order and the rule that nothing is written before step 5.
- Which actions are guarded and how: sandbox as default, acknowledgement for in place and for suspicious snapshots, typed hostname (or "restore N systems") to start, a second question before stopping.
- Reset rules: changing the systems clears the snapshot and the typed confirmation; changing the snapshot or target clears the typed confirmation.
- All interface copy was reviewed for plain verbs, sentence case, errors that say what happened and what to do next, and buttons named after their outcome.

## What to review

- `src/machine/recoveryMachine.ts`: guards (`hasSystems`, `snapshotUsable`, `targetReady`, `confirmMatches`) and the reset actions. A wrong guard here is the only way to start a recovery unsafely.
- `src/steps/SnapshotStep.tsx`: keyboard model of the radio group (arrow keys skip encrypted snapshots).
- `src/routes/Recover.tsx`: focus management after animated step changes and the live-region text.
- `src/components/Dialog.tsx`: native `<dialog>` focus behaviour, and that focus returns to the opener.
- Case study: every `[interview notes]` and `[measure]` placeholder is deliberate and must not be filled with invented data.

## How it is tested

- **State machine (Vitest, 25 tests):** every step transition; cannot leave step 1 without a system; encrypted snapshots refused; suspicious snapshots need acknowledgement; in place needs acknowledgement; START refused for near misses (`db-ledger`, wrong case, leading or trailing spaces); GOTO only goes backwards; navigation ignored while running; cancel needs a second confirmation; simulated failure, retry keeps completed stages and reaches done; restart clears context.
- **Components (Vitest + Testing Library, 7 tests):** stepper revisit rules, timeline preselection, disabled encrypted snapshots, arrow-key navigation, suspicious acknowledgement, Start disabled until the exact name is typed, focus moves to the new step heading.
- **End to end (Playwright, 5 specs):** landing to case study, the full happy path, back and forward keeping choices, the failure and retry path, and the guarded stop dialog with focus on the safe button.
- **CI:** lint, typecheck, unit tests and build on every push and pull request, then Playwright in a second job.
