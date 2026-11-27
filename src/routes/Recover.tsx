import { useMachine } from '@xstate/react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import { useSearchParams } from 'react-router';
import { SiteHeader } from '../components/SiteChrome';
import { Stepper } from '../components/Stepper';
import { buildDiff, findSnapshot, FLEET, getSystems, INCIDENT_AT, INCIDENT_ID } from '../data/fleet';
import {
  isSnapshotUsable,
  isTargetReady,
  confirmMatches,
  recoveryMachine,
  STEPS,
  stepIndex,
  stepOf,
  type StepId,
} from '../machine/recoveryMachine';
import { ConfirmStep } from '../steps/ConfirmStep';
import { DoneStep } from '../steps/DoneStep';
import { PreviewStep } from '../steps/PreviewStep';
import { ProgressStep } from '../steps/ProgressStep';
import { SnapshotStep } from '../steps/SnapshotStep';
import { SystemsStep } from '../steps/SystemsStep';
import { TargetStep } from '../steps/TargetStep';
import { fmtGb, fmtMinutes, fmtStamp, fmtTime, type StepProps } from '../steps/types';

const COPY: Record<StepId, { title: string; intro: string }> = {
  systems: {
    title: 'Which systems need recovering?',
    intro: 'Pick every system you want to bring back from the same point in time. Encrypted and suspicious systems are listed first.',
  },
  snapshot: {
    title: 'Pick a clean snapshot',
    intro: 'The last clean snapshot is already selected. Bars show how random the changed data looked; encryption pushes it past the dashed line.',
  },
  preview: {
    title: 'Preview what changes',
    intro: 'This is what the restore will do. Read it before you choose where the data goes.',
  },
  target: {
    title: 'Choose where to restore',
    intro: 'The sandbox is the safe default. Restore over production only when you are sure the snapshot is clean.',
  },
  confirm: {
    title: 'Confirm the recovery',
    intro: 'Check the plan one last time. The recovery starts when you type the name below.',
  },
  progress: {
    title: 'Recovering',
    intro: 'You can leave this page open and keep working. The log records every step.',
  },
  done: {
    title: 'Recovery complete',
    intro: 'The data is back. A few checks are left before you call the incident closed.',
  },
};

const PANELS: Record<Exclude<StepId, 'progress'>, ComponentType<StepProps>> = {
  systems: SystemsStep,
  snapshot: SnapshotStep,
  preview: PreviewStep,
  target: TargetStep,
  confirm: ConfirmStep,
  done: DoneStep,
};

export default function Recover() {
  const [params] = useSearchParams();
  const simulateFailure = params.get('fail') === '1';
  const tickMs = params.get('speed') === 'fast' ? 12 : 90;

  const [state, send] = useMachine(recoveryMachine, { input: { simulateFailure } });
  const step = stepOf(state.value);
  const index = stepIndex(step);
  const reduceMotion = useReducedMotion();

  // Direction of travel, for the slide. Computed during render from the previous step.
  const [prev, setPrev] = useState({ step, dir: 1 });
  if (prev.step !== step) setPrev({ step, dir: index >= stepIndex(prev.step) ? 1 : -1 });
  const dir = prev.dir;

  // Move focus to the new step's heading so keyboard and screen reader users land in the right place.
  // The heading mounts after the old panel's exit animation, so focus is applied when it attaches.
  const pendingFocus = useRef(false);
  const lastStep = useRef(step);
  useEffect(() => {
    if (lastStep.current === step) return;
    lastStep.current = step;
    const mounted = document.querySelector<HTMLElement>(`#step-heading[data-step="${step}"]`);
    if (mounted) mounted.focus({ preventScroll: true });
    else pendingFocus.current = true;
  }, [step]);
  const headingRef = useCallback((el: HTMLHeadingElement | null) => {
    if (el && pendingFocus.current) {
      pendingFocus.current = false;
      el.focus({ preventScroll: true });
      el.scrollIntoView({ block: 'nearest' });
    }
  }, []);

  useEffect(() => {
    document.title = `${STEPS[index]?.title ?? 'Recovery'} | Rewind`;
  }, [index]);

  const ctx = state.context;
  const failed = state.matches('failed');
  const editable = index <= 4;

  const primary = useMemo(() => {
    switch (step) {
      case 'systems':
        return {
          label: 'Continue to snapshots',
          enabled: ctx.systemIds.length > 0,
          reason: 'Select at least one system to continue.',
        };
      case 'snapshot':
        return {
          label: 'Preview changes',
          enabled: isSnapshotUsable(ctx),
          reason: 'Confirm that you accept the risk of a suspicious snapshot, or pick a clean one.',
        };
      case 'preview':
        return { label: 'Choose a target', enabled: true, reason: '' };
      case 'target':
        return { label: 'Review and confirm', enabled: isTargetReady(ctx), reason: 'Confirm that production data will be overwritten, or choose the sandbox.' };
      case 'confirm':
        return { label: 'Start recovery', enabled: confirmMatches(ctx), reason: 'Type the confirmation text exactly to start.' };
      default:
        return null;
    }
  }, [step, ctx]);

  const Panel = step === 'progress' ? null : PANELS[step];
  const variants = reduceMotion
    ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } }
    : {
        initial: { opacity: 0, x: 16 * dir },
        animate: { opacity: 1, x: 0 },
        exit: { opacity: 0, x: -12 * dir },
      };

  return (
    <>
      <SiteHeader>
        <span className="incident-chip">
          <span className="incident-chip__dot" aria-hidden="true" />
          <span className="mono">{INCIDENT_ID}</span>
          <span className="incident-chip__time">opened {fmtTime(INCIDENT_AT)}</span>
        </span>
      </SiteHeader>
      <a className="skip-link" href="#step-heading">
        Skip to current step
      </a>
      <div className="visually-hidden" aria-live="polite" aria-atomic="true">
        {`Step ${index + 1} of ${STEPS.length}: ${STEPS[index]?.title ?? ''}`}
      </div>

      <main id="main" className="wiz">
        <aside className="wiz__rail">
          <Stepper current={step} canRevisit={editable} failed={failed} onGoto={(s) => send({ type: 'GOTO', step: s })} />
        </aside>

        <section className="wiz__stage" aria-labelledby="step-heading">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={step}
              className="panel"
              initial="initial"
              animate="animate"
              exit="exit"
              variants={variants}
              transition={{ duration: reduceMotion ? 0.12 : 0.22, ease: [0.2, 0.7, 0.2, 1] }}
            >
              <header className="panel__head">
                <p className="panel__kicker mono">
                  Step {index + 1} of {STEPS.length}
                </p>
                <h1 id="step-heading" ref={headingRef} data-step={step} tabIndex={-1} className="panel__title">
                  {failed ? 'Recovery needs attention' : COPY[step].title}
                </h1>
                <p className="panel__intro">
                  {failed ? 'One stage failed. Completed work is kept, and you can retry from the last checkpoint.' : COPY[step].intro}
                </p>
              </header>
              {Panel ? <Panel state={state} send={send} /> : <ProgressStep state={state} send={send} tickMs={tickMs} />}
            </motion.div>
          </AnimatePresence>

          {primary ? (
            <div className="action-bar">
              <button type="button" className="btn btn--ghost" onClick={() => send({ type: 'BACK' })} disabled={step === 'systems'}>
                Back
              </button>
              <div className="action-bar__right">
                {!primary.enabled ? (
                  <p id="primary-reason" className="action-bar__reason">
                    {primary.reason}
                  </p>
                ) : null}
                <button
                  type="button"
                  className="btn btn--primary"
                  disabled={!primary.enabled}
                  aria-describedby={!primary.enabled ? 'primary-reason' : undefined}
                  onClick={() => send({ type: step === 'confirm' ? 'START' : 'NEXT' })}
                >
                  {primary.label}
                </button>
              </div>
            </div>
          ) : null}
        </section>

        <aside className="wiz__summary" aria-label="Recovery plan">
          <PlanSummary state={state} send={send} started={index >= 5} />
        </aside>
      </main>
    </>
  );
}

function PlanSummary({ state, started }: StepProps & { started: boolean }) {
  const ctx = state.context;
  const systems = getSystems(ctx.systemIds);
  const snapshot = findSnapshot(ctx.systemIds, ctx.snapshotId);
  const diff = systems.length ? buildDiff(ctx.systemIds, snapshot, ctx.target) : null;
  const affected = FLEET.filter((s) => s.status !== 'clean').length;

  return (
    <div className="plan">
      <h2 className="plan__title">Recovery plan</h2>
      <dl className="plan__list">
        <div>
          <dt>Systems</dt>
          <dd>
            {systems.length === 0 ? (
              <span className="faint">None yet. {affected} systems are affected.</span>
            ) : (
              <ul role="list" className="plan__systems">
                {systems.slice(0, 4).map((s) => (
                  <li key={s.id} className="mono">
                    {s.hostname}
                  </li>
                ))}
                {systems.length > 4 ? <li className="faint">and {systems.length - 4} more</li> : null}
              </ul>
            )}
          </dd>
        </div>
        <div>
          <dt>Snapshot</dt>
          <dd>{snapshot ? fmtStamp(snapshot.takenAt) : <span className="faint">Not chosen</span>}</dd>
        </div>
        <div>
          <dt>Target</dt>
          <dd className={ctx.target === 'in-place' ? 'is-danger' : undefined}>
            {ctx.target === 'isolated' ? 'Isolated sandbox' : 'In place, over production'}
          </dd>
        </div>
        {diff && snapshot ? (
          <div>
            <dt>Size and time</dt>
            <dd>
              <span className="num">{fmtGb(diff.gb)}</span>, about <span className="num">{fmtMinutes(diff.minutes)}</span>
            </dd>
          </div>
        ) : null}
      </dl>
      <p className="plan__note faint">{started ? 'Started from step 5 after a typed confirmation.' : 'Nothing is written until step 5.'}</p>
    </div>
  );
}
