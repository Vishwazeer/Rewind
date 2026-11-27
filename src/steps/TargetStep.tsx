import { useId } from 'react';
import { buildDiff, findSnapshot, type RecoveryTarget } from '../data/fleet';
import { WarnIcon } from '../components/Icons';
import type { RecoveryOptions } from '../machine/recoveryMachine';
import { fmtMinutes, type StepProps } from './types';

const TARGETS: { id: RecoveryTarget; title: string; body: string; tag?: string }[] = [
  {
    id: 'isolated',
    title: 'Isolated sandbox',
    body: 'Restore into a fenced network. Production stays untouched until you check the data and promote it.',
    tag: 'Recommended',
  },
  {
    id: 'in-place',
    title: 'In place, over production',
    body: 'Write straight over the live volumes. Faster to get back online, but current files are replaced and cannot be recovered from Rewind.',
  },
];

const OPTIONS: { key: keyof RecoveryOptions; label: string; hint: string; sandboxOnly?: boolean }[] = [
  { key: 'scanBeforeRestore', label: 'Scan the snapshot for malware first', hint: 'Adds a few minutes. Stops the restore if a known dropper is found.' },
  { key: 'quarantineFlagged', label: 'Quarantine files with ransomware markers', hint: 'Flagged files are held for review instead of being restored.' },
  { key: 'keepNetworkIsolated', label: 'Keep the sandbox off the production network', hint: 'Stays fenced until someone signs off.', sandboxOnly: true },
];

export function TargetStep({ state, send }: StepProps) {
  const { target, acknowledgedInPlace, options, simulateFailure, systemIds, snapshotId } = state.context;
  const name = useId();
  const diff = buildDiff(systemIds, findSnapshot(systemIds, snapshotId), target);

  return (
    <div className="step-body">
      <fieldset className="fieldset">
        <legend className="fieldset__legend">Where should the data go?</legend>
        <div className="choice-grid">
          {TARGETS.map((t) => (
            <label key={t.id} className={`choice${target === t.id ? ' is-selected' : ''}${t.id === 'in-place' ? ' choice--risky' : ''}`}>
              <input
                type="radio"
                name={name}
                value={t.id}
                checked={target === t.id}
                onChange={() => send({ type: 'SET_TARGET', target: t.id })}
                className="choice__input"
              />
              <span className="choice__radio" aria-hidden="true" />
              <span className="choice__title">
                {t.title}
                {t.tag ? <span className="pill">{t.tag}</span> : null}
              </span>
              <span className="choice__body">{t.body}</span>
            </label>
          ))}
        </div>
      </fieldset>

      {target === 'in-place' ? (
        <div className="notice notice--danger" role="alert">
          <WarnIcon />
          <div>
            <strong>In place overwrites {systemIds.length === 1 ? 'this system' : `${systemIds.length} systems`} in production</strong>
            <p>
              Files changed after the snapshot are replaced, including any legitimate work from the last hours. If the snapshot turns
              out to be infected, production is infected again.
            </p>
            <label className="check ack">
              <input type="checkbox" checked={acknowledgedInPlace} onChange={(e) => send({ type: 'ACK_IN_PLACE', value: e.target.checked })} />
              <span>I understand that current production data will be overwritten</span>
            </label>
          </div>
        </div>
      ) : null}

      <fieldset className="fieldset">
        <legend className="fieldset__legend">Options</legend>
        <div className="option-list">
          {OPTIONS.filter((o) => !o.sandboxOnly || target === 'isolated').map((o) => (
            <label key={o.key} className="check option">
              <input type="checkbox" checked={options[o.key]} onChange={(e) => send({ type: 'SET_OPTION', key: o.key, value: e.target.checked })} />
              <span>
                <span className="option__label">{o.label}</span>
                <span className="option__hint">{o.hint}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <p className="muted estimate">
        Estimated time with this target: <span className="num">{fmtMinutes(diff.minutes)}</span>
      </p>

      <fieldset className="fieldset demo-box">
        <legend className="fieldset__legend">Demo controls</legend>
        <label className="check option">
          <input type="checkbox" checked={simulateFailure} onChange={(e) => send({ type: 'SET_SIMULATE_FAILURE', value: e.target.checked })} />
          <span>
            <span className="option__label">Simulate a failure during restore</span>
            <span className="option__hint">Shows the error and retry path. Not part of the product.</span>
          </span>
        </label>
      </fieldset>
    </div>
  );
}
