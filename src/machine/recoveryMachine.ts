import { assign, setup, type SnapshotFrom } from 'xstate';
import {
  buildDiff,
  buildSnapshots,
  confirmPhrase,
  findSnapshot,
  getSystems,
  recommendedSnapshot,
  type RecoveryTarget,
} from '../data/fleet';
import { STEPS, type EditableStep, type StepId } from './steps';

export { STEPS, type EditableStep, type StepId };


export interface RecoveryOptions {
  /** Scan the mounted snapshot for known malware before writing anything. */
  scanBeforeRestore: boolean;
  /** Hold files with ransomware markers in quarantine instead of restoring them. */
  quarantineFlagged: boolean;
  /** Keep the sandbox off the production network until someone signs off. */
  keepNetworkIsolated: boolean;
}

export type StageId = 'mount' | 'scan' | 'quarantine' | 'restore' | 'verify';
export type StageState = 'pending' | 'active' | 'done' | 'failed';

export interface Stage {
  id: StageId;
  label: string;
  /** Ticks this stage takes to finish. */
  ticks: number;
}

export interface LogLine {
  /** Simulated seconds since the run started. */
  t: number;
  level: 'info' | 'warn' | 'error' | 'ok';
  text: string;
}

export interface RunState {
  stages: Stage[];
  stageIndex: number;
  /** Ticks completed in the current stage. */
  stageTick: number;
  /** Total ticks since the run started, across attempts. */
  tick: number;
  attempt: number;
  log: LogLine[];
  failure: { stage: StageId; message: string } | null;
}

export interface RecoveryContext {
  systemIds: string[];
  snapshotId: string | null;
  acknowledgedSnapshotRisk: boolean;
  target: RecoveryTarget;
  acknowledgedInPlace: boolean;
  options: RecoveryOptions;
  confirmText: string;
  simulateFailure: boolean;
  run: RunState;
}

export type RecoveryEvent =
  | { type: 'TOGGLE_SYSTEM'; id: string }
  | { type: 'SET_SYSTEMS'; ids: string[] }
  | { type: 'SELECT_SNAPSHOT'; id: string }
  | { type: 'ACK_SNAPSHOT_RISK'; value: boolean }
  | { type: 'SET_TARGET'; target: RecoveryTarget }
  | { type: 'ACK_IN_PLACE'; value: boolean }
  | { type: 'SET_OPTION'; key: keyof RecoveryOptions; value: boolean }
  | { type: 'SET_SIMULATE_FAILURE'; value: boolean }
  | { type: 'SET_CONFIRM_TEXT'; value: string }
  | { type: 'NEXT' }
  | { type: 'BACK' }
  | { type: 'GOTO'; step: EditableStep }
  | { type: 'START' }
  | { type: 'TICK' }
  | { type: 'CANCEL_REQUEST' }
  | { type: 'CANCEL_DISMISS' }
  | { type: 'CANCEL_CONFIRM' }
  | { type: 'RETRY' }
  | { type: 'CHANGE_TARGET' }
  | { type: 'RESTART' };

export interface RecoveryInput {
  systemIds?: string[];
  simulateFailure?: boolean;
}

/** Seconds of simulated time per tick, used for log timestamps. */
export const SECONDS_PER_TICK = 4;
/** Progress at which a simulated failure trips during the restore stage. */
export const FAILURE_AT_TICK = 22;

const ALL_STAGES: Record<StageId, Stage> = {
  mount: { id: 'mount', label: 'Mount snapshot read-only', ticks: 10 },
  scan: { id: 'scan', label: 'Scan snapshot for malware', ticks: 22 },
  quarantine: { id: 'quarantine', label: 'Quarantine flagged files', ticks: 12 },
  restore: { id: 'restore', label: 'Restore files', ticks: 40 },
  verify: { id: 'verify', label: 'Verify checksums', ticks: 16 },
};

export function planStages(options: RecoveryOptions): Stage[] {
  const ids: StageId[] = ['mount'];
  if (options.scanBeforeRestore) ids.push('scan');
  if (options.quarantineFlagged) ids.push('quarantine');
  ids.push('restore', 'verify');
  return ids.map((id) => ALL_STAGES[id]);
}

const emptyRun = (): RunState => ({
  stages: [],
  stageIndex: 0,
  stageTick: 0,
  tick: 0,
  attempt: 0,
  log: [],
  failure: null,
});

export function initialContext(input: RecoveryInput = {}): RecoveryContext {
  return {
    systemIds: input.systemIds ?? [],
    snapshotId: null,
    acknowledgedSnapshotRisk: false,
    target: 'isolated',
    acknowledgedInPlace: false,
    options: { scanBeforeRestore: true, quarantineFlagged: true, keepNetworkIsolated: true },
    confirmText: '',
    simulateFailure: input.simulateFailure ?? false,
    run: emptyRun(),
  };
}

/* ---------- pure helpers the UI also uses ---------- */

export function selectedSnapshot(ctx: RecoveryContext) {
  return findSnapshot(ctx.systemIds, ctx.snapshotId);
}

export function isSnapshotUsable(ctx: RecoveryContext): boolean {
  const snap = selectedSnapshot(ctx);
  if (!snap || snap.status === 'encrypted') return false;
  if (snap.status === 'suspicious') return ctx.acknowledgedSnapshotRisk;
  return true;
}

export function isTargetReady(ctx: RecoveryContext): boolean {
  return ctx.target === 'isolated' || ctx.acknowledgedInPlace;
}

export function expectedConfirmText(ctx: RecoveryContext): string {
  return confirmPhrase(ctx.systemIds);
}

export function confirmMatches(ctx: RecoveryContext): boolean {
  return ctx.systemIds.length > 0 && ctx.confirmText === expectedConfirmText(ctx);
}

export function stageState(run: RunState, index: number): StageState {
  if (run.failure && index === run.stageIndex) return 'failed';
  if (index < run.stageIndex) return 'done';
  if (index === run.stageIndex && run.stageIndex < run.stages.length) return 'active';
  return 'pending';
}

export function overallProgress(run: RunState): number {
  const total = run.stages.reduce((a, s) => a + s.ticks, 0);
  if (total === 0) return 0;
  const done = run.stages.slice(0, run.stageIndex).reduce((a, s) => a + s.ticks, 0) + run.stageTick;
  return Math.min(100, Math.round((done / total) * 100));
}

export function isRunComplete(run: RunState): boolean {
  return run.stages.length > 0 && run.stageIndex >= run.stages.length;
}

/* ---------- log narration ---------- */

/** Which system the restore stage is writing at a given tick. */
export function systemBeingRestored(systemIds: readonly string[], stage: Stage, stageTick: number): string | undefined {
  const per = Math.max(1, Math.floor(stage.ticks / Math.max(1, systemIds.length)));
  const index = Math.min(systemIds.length - 1, Math.floor((Math.max(1, stageTick) - 1) / per));
  return systemIds[index];
}

function narrate(ctx: RecoveryContext, stage: Stage, stageTick: number): LogLine['text'][] {
  const systems = getSystems(ctx.systemIds);
  const snap = selectedSnapshot(ctx);
  const diff = buildDiff(ctx.systemIds, snap, ctx.target);
  const where = ctx.target === 'isolated' ? 'sandbox vlan-recovery-41' : 'production volumes';
  const mid = Math.floor(stage.ticks / 2);
  const lines: string[] = [];
  if (stageTick === 1) lines.push(`${stage.label} started`);
  switch (stage.id) {
    case 'mount':
      if (stageTick === mid) lines.push(`Mounted ${snap?.id ?? 'snapshot'} for ${systems.length} system(s), read-only`);
      break;
    case 'scan':
      if (stageTick === mid) lines.push(`Scanned ${diff.restored.toLocaleString('en-US')} files against signature set 2026.11.26`);
      break;
    case 'quarantine':
      if (stageTick === mid) lines.push(`Held ${diff.quarantined.toLocaleString('en-US')} files with ransomware markers in quarantine`);
      break;
    case 'restore': {
      const per = Math.max(1, Math.floor(stage.ticks / Math.max(1, systems.length)));
      const sys = systemBeingRestored(ctx.systemIds, stage, stageTick);
      if (sys && (stageTick - 1) % per === 0) lines.push(`Writing ${sys} to ${where}`);
      break;
    }
    case 'verify':
      if (stageTick === mid) lines.push('Checksums match the snapshot manifest');
      break;
  }
  if (stageTick === stage.ticks) lines.push(`${stage.label} complete`);
  return lines;
}

/* ---------- machine ---------- */

const STEP_ORDER: EditableStep[] = ['systems', 'snapshot', 'preview', 'target', 'confirm'];

const gotoTransitions = (current: EditableStep) =>
  STEP_ORDER.slice(0, STEP_ORDER.indexOf(current)).map((step) => ({
    guard: ({ event }: { event: RecoveryEvent }) => event.type === 'GOTO' && event.step === step,
    target: step,
  }));

export const recoveryMachine = setup({
  types: {
    context: {} as RecoveryContext,
    events: {} as RecoveryEvent,
    input: {} as RecoveryInput,
  },
  guards: {
    hasSystems: ({ context }) => context.systemIds.length > 0,
    snapshotUsable: ({ context }) => isSnapshotUsable(context),
    targetReady: ({ context }) => isTargetReady(context),
    confirmMatches: ({ context }) => confirmMatches(context),
    runFailed: ({ context }) => context.run.failure !== null,
    runComplete: ({ context }) => isRunComplete(context.run),
  },
  actions: {
    toggleSystem: assign(({ context, event }) => {
      if (event.type !== 'TOGGLE_SYSTEM') return {};
      const has = context.systemIds.includes(event.id);
      return {
        systemIds: has ? context.systemIds.filter((id) => id !== event.id) : [...context.systemIds, event.id],
        // A different selection means a different timeline: earlier picks no longer apply.
        snapshotId: null,
        acknowledgedSnapshotRisk: false,
        confirmText: '',
      };
    }),
    setSystems: assign(({ event }) => {
      if (event.type !== 'SET_SYSTEMS') return {};
      return { systemIds: [...new Set(event.ids)], snapshotId: null, acknowledgedSnapshotRisk: false, confirmText: '' };
    }),
    ensureSnapshot: assign(({ context }) => {
      const snaps = buildSnapshots(context.systemIds);
      if (context.snapshotId && snaps.some((s) => s.id === context.snapshotId)) return {};
      return { snapshotId: recommendedSnapshot(snaps)?.id ?? null, acknowledgedSnapshotRisk: false };
    }),
    selectSnapshot: assign(({ context, event }) => {
      if (event.type !== 'SELECT_SNAPSHOT') return {};
      const snap = buildSnapshots(context.systemIds).find((s) => s.id === event.id);
      // Encrypted snapshots can never be selected.
      if (!snap || snap.status === 'encrypted') return {};
      if (snap.id === context.snapshotId) return {};
      return { snapshotId: snap.id, acknowledgedSnapshotRisk: false, confirmText: '' };
    }),
    ackSnapshotRisk: assign(({ event }) => (event.type === 'ACK_SNAPSHOT_RISK' ? { acknowledgedSnapshotRisk: event.value } : {})),
    setTarget: assign(({ context, event }) => {
      if (event.type !== 'SET_TARGET' || event.target === context.target) return {};
      return { target: event.target, acknowledgedInPlace: false, confirmText: '' };
    }),
    ackInPlace: assign(({ event }) => (event.type === 'ACK_IN_PLACE' ? { acknowledgedInPlace: event.value } : {})),
    setOption: assign(({ context, event }) => {
      if (event.type !== 'SET_OPTION') return {};
      return { options: { ...context.options, [event.key]: event.value } };
    }),
    setSimulateFailure: assign(({ event }) => (event.type === 'SET_SIMULATE_FAILURE' ? { simulateFailure: event.value } : {})),
    setConfirmText: assign(({ event }) => (event.type === 'SET_CONFIRM_TEXT' ? { confirmText: event.value } : {})),
    startRun: assign(({ context }) => ({
      run: {
        ...emptyRun(),
        stages: planStages(context.options),
        attempt: 1,
        log: [{ t: 0, level: 'info', text: `Recovery started for ${context.systemIds.join(', ')}` }],
      } satisfies RunState,
    })),
    advance: assign(({ context }) => {
      const run = context.run;
      if (run.failure || isRunComplete(run)) return {};
      const stage = run.stages[run.stageIndex];
      if (!stage) return {};
      const stageTick = run.stageTick + 1;
      const tick = run.tick + 1;
      const t = tick * SECONDS_PER_TICK;
      const log = [...run.log];
      for (const text of narrate(context, stage, stageTick)) {
        log.push({ t, level: text.endsWith('complete') ? 'ok' : 'info', text });
      }
      if (context.simulateFailure && run.attempt === 1 && stage.id === 'restore' && stageTick === FAILURE_AT_TICK) {
        const host = systemBeingRestored(context.systemIds, stage, stageTick) ?? 'target';
        const message = `Write to ${context.target === 'isolated' ? 'sandbox volume' : 'production volume'} for ${host} timed out after 3 attempts.`;
        log.push({ t, level: 'error', text: message });
        return { run: { ...run, stageTick, tick, log, failure: { stage: stage.id, message } } };
      }
      if (stageTick >= stage.ticks) {
        const stageIndex = run.stageIndex + 1;
        if (stageIndex >= run.stages.length) log.push({ t, level: 'ok', text: 'Recovery finished. All checks passed.' });
        return { run: { ...run, stageIndex, stageTick: 0, tick, log } };
      }
      return { run: { ...run, stageTick, tick, log } };
    }),
    retryRun: assign(({ context }) => {
      const run = context.run;
      const t = run.tick * SECONDS_PER_TICK;
      const stage = run.stages[run.stageIndex];
      return {
        run: {
          ...run,
          attempt: run.attempt + 1,
          failure: null,
          // Resume the failed stage from its last checkpoint instead of starting over.
          stageTick: Math.max(0, run.stageTick - 4),
          log: [...run.log, { t, level: 'warn', text: `Retrying ${stage?.label.toLowerCase() ?? 'stage'} from the last checkpoint` }],
        } satisfies RunState,
      };
    }),
    logCancel: assign(({ context }) => ({
      run: {
        ...context.run,
        log: [...context.run.log, { t: context.run.tick * SECONDS_PER_TICK, level: 'warn', text: 'Recovery stopped by operator' }],
      },
    })),
    clearConfirm: assign({ confirmText: '' }),
    reset: assign(() => initialContext()),
  },
}).createMachine({
  id: 'recovery',
  context: ({ input }) => initialContext(input),
  initial: 'systems',
  states: {
    systems: {
      on: {
        TOGGLE_SYSTEM: { actions: 'toggleSystem' },
        SET_SYSTEMS: { actions: 'setSystems' },
        NEXT: { guard: 'hasSystems', target: 'snapshot' },
      },
    },
    snapshot: {
      entry: 'ensureSnapshot',
      on: {
        SELECT_SNAPSHOT: { actions: 'selectSnapshot' },
        ACK_SNAPSHOT_RISK: { actions: 'ackSnapshotRisk' },
        NEXT: { guard: 'snapshotUsable', target: 'preview' },
        BACK: 'systems',
        GOTO: gotoTransitions('snapshot'),
      },
    },
    preview: {
      on: {
        NEXT: 'target',
        BACK: 'snapshot',
        GOTO: gotoTransitions('preview'),
      },
    },
    target: {
      on: {
        SET_TARGET: { actions: 'setTarget' },
        ACK_IN_PLACE: { actions: 'ackInPlace' },
        SET_OPTION: { actions: 'setOption' },
        SET_SIMULATE_FAILURE: { actions: 'setSimulateFailure' },
        NEXT: { guard: 'targetReady', target: 'confirm' },
        BACK: 'preview',
        GOTO: gotoTransitions('target'),
      },
    },
    confirm: {
      on: {
        SET_CONFIRM_TEXT: { actions: 'setConfirmText' },
        START: { guard: 'confirmMatches', target: 'running' },
        NEXT: { guard: 'confirmMatches', target: 'running' },
        BACK: 'target',
        GOTO: gotoTransitions('confirm'),
      },
    },
    running: {
      entry: 'startRun',
      initial: 'active',
      always: [
        { guard: 'runFailed', target: 'failed' },
        { guard: 'runComplete', target: 'done' },
      ],
      on: {
        TICK: { actions: 'advance' },
      },
      states: {
        active: {
          on: { CANCEL_REQUEST: 'confirmingCancel' },
        },
        confirmingCancel: {
          on: {
            CANCEL_DISMISS: 'active',
            CANCEL_CONFIRM: { target: '#recovery.cancelled', actions: 'logCancel' },
          },
        },
      },
    },
    resuming: {
      // Same as running, without re-planning the stages or clearing the log.
      initial: 'active',
      always: [
        { guard: 'runFailed', target: 'failed' },
        { guard: 'runComplete', target: 'done' },
      ],
      on: { TICK: { actions: 'advance' } },
      states: {
        active: { on: { CANCEL_REQUEST: 'confirmingCancel' } },
        confirmingCancel: {
          on: {
            CANCEL_DISMISS: 'active',
            CANCEL_CONFIRM: { target: '#recovery.cancelled', actions: 'logCancel' },
          },
        },
      },
    },
    failed: {
      on: {
        RETRY: { target: 'resuming', actions: 'retryRun' },
        CHANGE_TARGET: { target: 'target', actions: 'clearConfirm' },
        RESTART: { target: 'systems', actions: 'reset' },
      },
    },
    cancelled: {
      on: {
        CHANGE_TARGET: { target: 'target', actions: 'clearConfirm' },
        RESTART: { target: 'systems', actions: 'reset' },
      },
    },
    done: {
      on: {
        RESTART: { target: 'systems', actions: 'reset' },
      },
    },
  },
});

export type RecoveryState = SnapshotFrom<typeof recoveryMachine>;

export function isConfirmingCancel(state: RecoveryState): boolean {
  return state.matches({ running: 'confirmingCancel' }) || state.matches({ resuming: 'confirmingCancel' });
}

/** Maps any machine state to the wizard step it renders as. */
export function stepOf(value: unknown): StepId {
  const top = typeof value === 'string' ? value : Object.keys(value as Record<string, unknown>)[0];
  switch (top) {
    case 'systems':
    case 'snapshot':
    case 'preview':
    case 'target':
    case 'confirm':
    case 'done':
      return top;
    default:
      return 'progress';
  }
}

export function stepIndex(step: StepId): number {
  return STEPS.findIndex((s) => s.id === step);
}
