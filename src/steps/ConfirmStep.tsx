import { useId } from 'react';
import { buildDiff, findSnapshot, getSystems } from '../data/fleet';
import { CheckIcon, WarnIcon } from '../components/Icons';
import { confirmMatches, expectedConfirmText } from '../machine/recoveryMachine';
import { fmt, fmtGb, fmtMinutes, fmtStamp, type StepProps } from './types';

export function ConfirmStep({ state, send }: StepProps) {
  const ctx = state.context;
  const inputId = useId();
  const hintId = useId();
  const phrase = expectedConfirmText(ctx);
  const matches = confirmMatches(ctx);
  const snapshot = findSnapshot(ctx.systemIds, ctx.snapshotId);
  const diff = buildDiff(ctx.systemIds, snapshot, ctx.target);
  const systems = getSystems(ctx.systemIds);
  const typed = ctx.confirmText;
  const isPrefix = typed.length > 0 && phrase.startsWith(typed);
  const inPlace = ctx.target === 'in-place';

  let hint: string;
  if (matches) hint = 'Matches. You can start the recovery.';
  else if (typed.length === 0) hint = 'Type it exactly as shown. Capital letters and spaces count.';
  else if (isPrefix) hint = 'Keep typing.';
  else hint = 'Does not match. Check capital letters and spaces.';

  return (
    <div className="step-body">
      <dl className="review">
        <div>
          <dt>Systems</dt>
          <dd>
            <ul role="list" className="review__systems">
              {systems.map((s) => (
                <li key={s.id} className="mono">
                  {s.hostname}
                </li>
              ))}
            </ul>
          </dd>
        </div>
        <div>
          <dt>Snapshot</dt>
          <dd>{snapshot ? fmtStamp(snapshot.takenAt) : 'None'}</dd>
        </div>
        <div>
          <dt>Target</dt>
          <dd className={inPlace ? 'is-danger' : undefined}>{inPlace ? 'In place, over production' : 'Isolated sandbox'}</dd>
        </div>
        <div>
          <dt>Changes</dt>
          <dd>
            <span className="num">{fmt(diff.restored)}</span> restored, <span className="num">{fmt(diff.overwritten)}</span> overwritten,{' '}
            <span className="num">{fmt(diff.quarantined)}</span> quarantined
          </dd>
        </div>
        <div>
          <dt>Size and time</dt>
          <dd>
            <span className="num">{fmtGb(diff.gb)}</span>, about <span className="num">{fmtMinutes(diff.minutes)}</span>
          </dd>
        </div>
      </dl>

      <div className={`notice ${inPlace ? 'notice--danger' : 'notice--warning'}`}>
        <WarnIcon />
        <p>
          <strong>{inPlace ? 'This overwrites production and cannot be undone from Rewind' : 'This writes to the recovery sandbox'}</strong>
          {inPlace
            ? 'Current files on these systems are replaced by the snapshot. Keep this page open until the recovery finishes.'
            : 'Production is not touched. You can stop the recovery while it runs. Files already written stay in the sandbox.'}
        </p>
      </div>

      <form
        className="confirm-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (matches) send({ type: 'START' });
        }}
      >
        <label htmlFor={inputId} className="field__label">
          To confirm, type <span className="confirm-phrase mono">{phrase}</span>
        </label>
        <div className={`confirm-input${matches ? ' is-match' : typed && !isPrefix ? ' is-mismatch' : ''}`}>
          <input
            id={inputId}
            className="input mono"
            type="text"
            value={typed}
            onChange={(e) => send({ type: 'SET_CONFIRM_TEXT', value: e.target.value })}
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            aria-describedby={hintId}
            aria-invalid={typed.length > 0 && !isPrefix && !matches ? true : undefined}
          />
          {matches ? <CheckIcon className="confirm-input__ok" /> : null}
        </div>
        <p id={hintId} className="field__hint" aria-live="polite">
          {hint}
        </p>
      </form>
    </div>
  );
}
