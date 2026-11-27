import { useEffect, useRef, useState } from 'react';
import { Dialog } from '../components/Dialog';
import { CheckIcon, CrossIcon, WarnIcon } from '../components/Icons';
import { SECONDS_PER_TICK, isConfirmingCancel, overallProgress, stageState, type RunState } from '../machine/recoveryMachine';
import { fmtElapsed, type StepProps } from './types';

interface ProgressStepProps extends StepProps {
  tickMs: number;
}

function stagePercent(run: RunState, index: number): number {
  const st = stageState(run, index);
  const stage = run.stages[index];
  if (!stage) return 0;
  if (st === 'done') return 100;
  if (st === 'active' || st === 'failed') return Math.round((run.stageTick / stage.ticks) * 100);
  return 0;
}

export function ProgressStep({ state, send, tickMs }: ProgressStepProps) {
  const { run, target } = state.context;
  const isRunning = state.matches('running') || state.matches('resuming');
  const failed = state.matches('failed');
  const cancelled = state.matches('cancelled');
  const confirmingCancel = isConfirmingCancel(state);
  const progress = overallProgress(run);
  const currentStage = run.stages[run.stageIndex];

  // Drive the simulated job. A real build would subscribe to a job stream instead.
  useEffect(() => {
    if (!isRunning) return;
    const id = window.setInterval(() => send({ type: 'TICK' }), tickMs);
    return () => window.clearInterval(id);
  }, [isRunning, send, tickMs]);

  // Keep the log pinned to the newest line unless the reader scrolled up.
  const logRef = useRef<HTMLOListElement>(null);
  const [pinned, setPinned] = useState(true);
  useEffect(() => {
    const el = logRef.current;
    if (el && pinned) el.scrollTop = el.scrollHeight;
  }, [run.log.length, pinned]);

  const restoreIndex = run.stages.findIndex((s) => s.id === 'restore');
  const wroteToProduction = target === 'in-place' && restoreIndex >= 0 && run.stageIndex >= restoreIndex && (run.stageTick > 0 || run.stageIndex > restoreIndex);

  return (
    <div className="step-body">
      {/* Polite stage-level announcements; the log itself stays quiet for screen readers. */}
      <p className="visually-hidden" aria-live="polite">
        {isRunning && currentStage ? `${currentStage.label}, ${progress} percent overall` : ''}
      </p>

      <div className="overall">
        <div className="overall__head">
          <span className="overall__label">
            {failed ? 'Stopped by an error' : cancelled ? 'Stopped' : isRunning ? (currentStage?.label ?? 'Finishing') : 'Done'}
          </span>
          <span className="num overall__pct">{progress}%</span>
        </div>
        <div
          className={`meter${failed ? ' is-failed' : cancelled ? ' is-cancelled' : ''}`}
          role="progressbar"
          aria-label="Overall recovery progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progress}
        >
          <span className="meter__fill" style={{ transform: `scaleX(${progress / 100})` }} />
        </div>
        <p className="faint num overall__meta">
          Elapsed {fmtElapsed(run.tick * SECONDS_PER_TICK)}
          {run.attempt > 1 ? `, attempt ${run.attempt}` : ''}
        </p>
      </div>

      <ol className="stages" role="list" aria-label="Recovery stages">
        {run.stages.map((stage, i) => {
          const st = cancelled && stageState(run, i) === 'active' ? 'stopped' : stageState(run, i);
          const pct = stagePercent(run, i);
          return (
            <li key={stage.id} className={`stage is-${st}`}>
              <span className="stage__icon" aria-hidden="true">
                {st === 'done' ? <CheckIcon size={12} /> : st === 'failed' || st === 'stopped' ? <CrossIcon size={12} /> : <span className="stage__dot" />}
              </span>
              <span className="stage__label">{stage.label}</span>
              <span className="stage__state faint mono">
                {st === 'done' ? 'Done' : st === 'active' ? `${pct}%` : st === 'failed' ? 'Failed' : st === 'stopped' ? 'Stopped' : 'Waiting'}
              </span>
              <span className="stage__bar" aria-hidden="true">
                <span style={{ transform: `scaleX(${pct / 100})` }} />
              </span>
            </li>
          );
        })}
      </ol>

      {failed && run.failure ? (
        <div className="notice notice--danger" role="alert">
          <WarnIcon />
          <div>
            <strong>Restore stopped at {currentStage?.label.toLowerCase() ?? 'a stage'}</strong>
            <p>{run.failure.message}</p>
            <p className="muted">
              Retry picks up from the last checkpoint. Files already restored are not written twice. If it fails again, change the target
              or contact the storage team.
            </p>
            <div className="notice__actions">
              <button type="button" className="btn btn--primary" onClick={() => send({ type: 'RETRY' })}>
                Retry from checkpoint
              </button>
              <button type="button" className="btn" onClick={() => send({ type: 'CHANGE_TARGET' })}>
                Change target
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {cancelled ? (
        <div className="notice notice--warning" role="status">
          <WarnIcon />
          <div>
            <strong>Recovery stopped</strong>
            <p>
              {target === 'isolated'
                ? 'Production was not touched. Files already written stay in the sandbox until you clear it.'
                : wroteToProduction
                  ? 'Some production files were already overwritten. Check the log for the systems that were written.'
                  : 'Nothing was written to production.'}
            </p>
            <div className="notice__actions">
              <button type="button" className="btn btn--primary" onClick={() => send({ type: 'CHANGE_TARGET' })}>
                Review and start again
              </button>
              <button type="button" className="btn" onClick={() => send({ type: 'RESTART' })}>
                Start a new recovery
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <section className="log-panel" aria-labelledby="log-title">
        <div className="log-panel__head">
          <h3 id="log-title" className="log-panel__title">
            Live log
          </h3>
          {!pinned ? (
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => setPinned(true)}>
              Jump to latest
            </button>
          ) : null}
        </div>
        <ol
          ref={logRef}
          className="log"
          role="log"
          aria-live="off"
          tabIndex={0}
          aria-label="Recovery log"
          onScroll={(e) => {
            const el = e.currentTarget;
            setPinned(el.scrollHeight - el.scrollTop - el.clientHeight < 24);
          }}
        >
          {run.log.map((line, i) => (
            <li key={i} className={`log__line is-${line.level}`}>
              <span className="log__time">{fmtElapsed(line.t)}</span>
              <span className="log__text">{line.text}</span>
            </li>
          ))}
        </ol>
      </section>

      {isRunning ? (
        <div className="progress-actions">
          <button type="button" className="btn btn--danger" onClick={() => send({ type: 'CANCEL_REQUEST' })}>
            Stop recovery
          </button>
        </div>
      ) : null}

      <Dialog
        open={confirmingCancel}
        title="Stop this recovery?"
        tone="danger"
        onDismiss={() => send({ type: 'CANCEL_DISMISS' })}
        actions={
          <>
            <button type="button" className="btn" data-autofocus onClick={() => send({ type: 'CANCEL_DISMISS' })}>
              Keep recovering
            </button>
            <button type="button" className="btn btn--danger-solid" onClick={() => send({ type: 'CANCEL_CONFIRM' })}>
              Stop recovery
            </button>
          </>
        }
      >
        <p>
          {target === 'isolated'
            ? 'Production is not affected. Files already written stay in the sandbox, and you can start again from the review step.'
            : 'Files already written to production stay overwritten. Stopping now can leave a system with a mix of old and new files.'}
        </p>
        <p className="muted">The recovery keeps running while this question is open.</p>
      </Dialog>
    </div>
  );
}
