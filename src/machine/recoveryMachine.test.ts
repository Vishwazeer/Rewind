import { createActor } from 'xstate';
import { describe, expect, it } from 'vitest';
import {
  buildSnapshots,
  confirmPhrase,
  recommendedSnapshot,
} from '../data/fleet';
import {
  confirmMatches,
  isConfirmingCancel,
  overallProgress,
  planStages,
  recoveryMachine,
  stepOf,
  type RecoveryInput,
} from './recoveryMachine';

function start(input: RecoveryInput = {}) {
  const actor = createActor(recoveryMachine, { input });
  actor.start();
  return actor;
}

type Actor = ReturnType<typeof start>;

function toConfirm(actor: Actor, ids = ['db-ledger-02']) {
  actor.send({ type: 'SET_SYSTEMS', ids });
  actor.send({ type: 'NEXT' });
  actor.send({ type: 'NEXT' });
  actor.send({ type: 'NEXT' });
  actor.send({ type: 'NEXT' });
  expect(actor.getSnapshot().value).toBe('confirm');
}

function tickUntil(actor: Actor, predicate: () => boolean, max = 1000) {
  for (let i = 0; i < max && !predicate(); i++) actor.send({ type: 'TICK' });
}

describe('recovery machine: step 1, systems', () => {
  it('starts on the systems step with nothing selected', () => {
    const actor = start();
    expect(actor.getSnapshot().value).toBe('systems');
    expect(actor.getSnapshot().context.systemIds).toEqual([]);
  });

  it('cannot continue without at least one system', () => {
    const actor = start();
    actor.send({ type: 'NEXT' });
    expect(actor.getSnapshot().value).toBe('systems');
    expect(actor.getSnapshot().can({ type: 'NEXT' })).toBe(false);
  });

  it('toggles systems on and off', () => {
    const actor = start();
    actor.send({ type: 'TOGGLE_SYSTEM', id: 'db-ledger-02' });
    actor.send({ type: 'TOGGLE_SYSTEM', id: 'hr-share-04' });
    expect(actor.getSnapshot().context.systemIds).toEqual(['db-ledger-02', 'hr-share-04']);
    actor.send({ type: 'TOGGLE_SYSTEM', id: 'db-ledger-02' });
    expect(actor.getSnapshot().context.systemIds).toEqual(['hr-share-04']);
  });

  it('cannot skip ahead with GOTO or START from the first step', () => {
    const actor = start({ systemIds: ['db-ledger-02'] });
    actor.send({ type: 'GOTO', step: 'confirm' });
    actor.send({ type: 'START' });
    actor.send({ type: 'TICK' });
    expect(actor.getSnapshot().value).toBe('systems');
  });
});

describe('recovery machine: step 2, snapshot', () => {
  it('preselects the newest clean snapshot on entry', () => {
    const actor = start({ systemIds: ['db-ledger-02'] });
    actor.send({ type: 'NEXT' });
    const snap = actor.getSnapshot();
    expect(snap.value).toBe('snapshot');
    expect(snap.context.snapshotId).toBe(recommendedSnapshot(buildSnapshots(['db-ledger-02']))?.id);
  });

  it('refuses encrypted snapshots', () => {
    const actor = start({ systemIds: ['db-ledger-02'] });
    actor.send({ type: 'NEXT' });
    const before = actor.getSnapshot().context.snapshotId;
    const encrypted = buildSnapshots(['db-ledger-02']).find((s) => s.status === 'encrypted');
    expect(encrypted).toBeDefined();
    actor.send({ type: 'SELECT_SNAPSHOT', id: encrypted!.id });
    expect(actor.getSnapshot().context.snapshotId).toBe(before);
  });

  it('requires an acknowledgement before continuing with a suspicious snapshot', () => {
    const actor = start({ systemIds: ['db-ledger-02'] });
    actor.send({ type: 'NEXT' });
    const suspicious = buildSnapshots(['db-ledger-02']).find((s) => s.status === 'suspicious')!;
    actor.send({ type: 'SELECT_SNAPSHOT', id: suspicious.id });
    actor.send({ type: 'NEXT' });
    expect(actor.getSnapshot().value).toBe('snapshot');
    actor.send({ type: 'ACK_SNAPSHOT_RISK', value: true });
    actor.send({ type: 'NEXT' });
    expect(actor.getSnapshot().value).toBe('preview');
  });

  it('BACK returns to systems and keeps the selection', () => {
    const actor = start({ systemIds: ['db-ledger-02'] });
    actor.send({ type: 'NEXT' });
    actor.send({ type: 'BACK' });
    expect(actor.getSnapshot().value).toBe('systems');
    expect(actor.getSnapshot().context.systemIds).toEqual(['db-ledger-02']);
  });

  it('keeps a manual snapshot pick across back and forward', () => {
    const actor = start({ systemIds: ['fs-finance-01'] });
    actor.send({ type: 'NEXT' });
    const older = buildSnapshots(['fs-finance-01']).find((s) => s.status === 'clean')!;
    actor.send({ type: 'SELECT_SNAPSHOT', id: older.id });
    actor.send({ type: 'NEXT' });
    actor.send({ type: 'BACK' });
    actor.send({ type: 'BACK' });
    actor.send({ type: 'NEXT' });
    expect(actor.getSnapshot().context.snapshotId).toBe(older.id);
  });

  it('changing the systems resets the snapshot to the new recommendation', () => {
    const actor = start({ systemIds: ['web-portal-02'] });
    actor.send({ type: 'NEXT' });
    actor.send({ type: 'BACK' });
    actor.send({ type: 'TOGGLE_SYSTEM', id: 'db-ledger-02' });
    expect(actor.getSnapshot().context.snapshotId).toBeNull();
    actor.send({ type: 'NEXT' });
    const ids = ['web-portal-02', 'db-ledger-02'];
    expect(actor.getSnapshot().context.snapshotId).toBe(recommendedSnapshot(buildSnapshots(ids))?.id);
  });
});

describe('recovery machine: steps 3 and 4', () => {
  it('moves preview -> target and back', () => {
    const actor = start({ systemIds: ['db-ledger-02'] });
    actor.send({ type: 'NEXT' });
    actor.send({ type: 'NEXT' });
    expect(actor.getSnapshot().value).toBe('preview');
    actor.send({ type: 'NEXT' });
    expect(actor.getSnapshot().value).toBe('target');
    actor.send({ type: 'BACK' });
    expect(actor.getSnapshot().value).toBe('preview');
  });

  it('defaults to the isolated sandbox', () => {
    const actor = start();
    expect(actor.getSnapshot().context.target).toBe('isolated');
  });

  it('in-place restore needs an explicit acknowledgement', () => {
    const actor = start({ systemIds: ['db-ledger-02'] });
    actor.send({ type: 'NEXT' });
    actor.send({ type: 'NEXT' });
    actor.send({ type: 'NEXT' });
    actor.send({ type: 'SET_TARGET', target: 'in-place' });
    actor.send({ type: 'NEXT' });
    expect(actor.getSnapshot().value).toBe('target');
    actor.send({ type: 'ACK_IN_PLACE', value: true });
    actor.send({ type: 'NEXT' });
    expect(actor.getSnapshot().value).toBe('confirm');
  });

  it('switching target clears the in-place acknowledgement', () => {
    const actor = start({ systemIds: ['db-ledger-02'] });
    actor.send({ type: 'NEXT' });
    actor.send({ type: 'NEXT' });
    actor.send({ type: 'NEXT' });
    actor.send({ type: 'SET_TARGET', target: 'in-place' });
    actor.send({ type: 'ACK_IN_PLACE', value: true });
    actor.send({ type: 'SET_TARGET', target: 'isolated' });
    actor.send({ type: 'SET_TARGET', target: 'in-place' });
    expect(actor.getSnapshot().context.acknowledgedInPlace).toBe(false);
  });

  it('updates options and the failure switch', () => {
    const actor = start({ systemIds: ['db-ledger-02'] });
    actor.send({ type: 'NEXT' });
    actor.send({ type: 'NEXT' });
    actor.send({ type: 'NEXT' });
    actor.send({ type: 'SET_OPTION', key: 'scanBeforeRestore', value: false });
    actor.send({ type: 'SET_SIMULATE_FAILURE', value: true });
    const ctx = actor.getSnapshot().context;
    expect(ctx.options.scanBeforeRestore).toBe(false);
    expect(ctx.simulateFailure).toBe(true);
    expect(planStages(ctx.options).map((s) => s.id)).toEqual(['mount', 'quarantine', 'restore', 'verify']);
  });
});

describe('recovery machine: step 5, confirm guard', () => {
  it('cannot start without typing the exact server name', () => {
    const actor = start();
    toConfirm(actor);
    actor.send({ type: 'START' });
    expect(actor.getSnapshot().value).toBe('confirm');

    for (const attempt of ['db-ledger', 'DB-LEDGER-02', ' db-ledger-02', 'db-ledger-02 ']) {
      actor.send({ type: 'SET_CONFIRM_TEXT', value: attempt });
      expect(confirmMatches(actor.getSnapshot().context)).toBe(false);
      actor.send({ type: 'START' });
      expect(actor.getSnapshot().value).toBe('confirm');
    }

    actor.send({ type: 'SET_CONFIRM_TEXT', value: 'db-ledger-02' });
    actor.send({ type: 'START' });
    expect(stepOf(actor.getSnapshot().value)).toBe('progress');
  });

  it('asks for a phrase when more than one system is selected', () => {
    const ids = ['db-ledger-02', 'hr-share-04'];
    expect(confirmPhrase(ids)).toBe('restore 2 systems');
    const actor = start();
    toConfirm(actor, ids);
    actor.send({ type: 'SET_CONFIRM_TEXT', value: 'db-ledger-02' });
    actor.send({ type: 'START' });
    expect(actor.getSnapshot().value).toBe('confirm');
    actor.send({ type: 'SET_CONFIRM_TEXT', value: 'restore 2 systems' });
    actor.send({ type: 'START' });
    expect(stepOf(actor.getSnapshot().value)).toBe('progress');
  });

  it('GOTO jumps back to any earlier step but never forward', () => {
    const actor = start();
    toConfirm(actor);
    actor.send({ type: 'GOTO', step: 'snapshot' });
    expect(actor.getSnapshot().value).toBe('snapshot');
    actor.send({ type: 'GOTO', step: 'confirm' });
    expect(actor.getSnapshot().value).toBe('snapshot');
    actor.send({ type: 'GOTO', step: 'systems' });
    expect(actor.getSnapshot().value).toBe('systems');
  });

  it('changing the snapshot after typing clears the typed confirmation', () => {
    const actor = start();
    toConfirm(actor);
    actor.send({ type: 'SET_CONFIRM_TEXT', value: 'db-ledger-02' });
    actor.send({ type: 'GOTO', step: 'snapshot' });
    const other = buildSnapshots(['db-ledger-02']).find((s) => s.status === 'clean')!;
    actor.send({ type: 'SELECT_SNAPSHOT', id: other.id });
    expect(actor.getSnapshot().context.confirmText).toBe('');
  });
});

describe('recovery machine: steps 6 and 7, running', () => {
  function running(input: RecoveryInput = {}) {
    const actor = start(input);
    toConfirm(actor);
    actor.send({ type: 'SET_CONFIRM_TEXT', value: 'db-ledger-02' });
    actor.send({ type: 'START' });
    return actor;
  }

  it('runs every stage to done on the happy path', () => {
    const actor = running();
    expect(actor.getSnapshot().matches({ running: 'active' })).toBe(true);
    tickUntil(actor, () => actor.getSnapshot().value === 'done');
    const snap = actor.getSnapshot();
    expect(snap.value).toBe('done');
    expect(overallProgress(snap.context.run)).toBe(100);
    expect(snap.context.run.log.at(-1)?.text).toMatch(/finished/);
  });

  it('ignores navigation while a recovery is running', () => {
    const actor = running();
    actor.send({ type: 'BACK' });
    actor.send({ type: 'GOTO', step: 'systems' });
    actor.send({ type: 'RESTART' });
    expect(stepOf(actor.getSnapshot().value)).toBe('progress');
  });

  it('cancel needs a second confirmation', () => {
    const actor = running();
    actor.send({ type: 'TICK' });
    actor.send({ type: 'CANCEL_REQUEST' });
    expect(isConfirmingCancel(actor.getSnapshot())).toBe(true);
    actor.send({ type: 'CANCEL_DISMISS' });
    expect(actor.getSnapshot().matches({ running: 'active' })).toBe(true);
    actor.send({ type: 'CANCEL_REQUEST' });
    actor.send({ type: 'CANCEL_CONFIRM' });
    expect(actor.getSnapshot().value).toBe('cancelled');
    expect(actor.getSnapshot().context.run.log.at(-1)?.text).toMatch(/stopped/);
  });

  it('fails during restore when the failure is simulated, then retries to done', () => {
    const actor = running({ simulateFailure: true });
    tickUntil(actor, () => actor.getSnapshot().value === 'failed');
    const failed = actor.getSnapshot();
    expect(failed.value).toBe('failed');
    expect(failed.context.run.failure?.stage).toBe('restore');

    actor.send({ type: 'RETRY' });
    expect(actor.getSnapshot().context.run.attempt).toBe(2);
    expect(stepOf(actor.getSnapshot().value)).toBe('progress');
    // Completed stages are kept on retry.
    expect(actor.getSnapshot().context.run.stageIndex).toBe(failed.context.run.stageIndex);
    tickUntil(actor, () => actor.getSnapshot().value === 'done');
    expect(actor.getSnapshot().value).toBe('done');
  });

  it('a failed run can go back to the target step with the confirmation cleared', () => {
    const actor = running({ simulateFailure: true });
    tickUntil(actor, () => actor.getSnapshot().value === 'failed');
    actor.send({ type: 'CHANGE_TARGET' });
    expect(actor.getSnapshot().value).toBe('target');
    expect(actor.getSnapshot().context.confirmText).toBe('');
    expect(actor.getSnapshot().context.systemIds).toEqual(['db-ledger-02']);
  });

  it('RESTART from done clears everything', () => {
    const actor = running();
    tickUntil(actor, () => actor.getSnapshot().value === 'done');
    actor.send({ type: 'RESTART' });
    expect(actor.getSnapshot().value).toBe('systems');
    expect(actor.getSnapshot().context.systemIds).toEqual([]);
  });
});
