import { STEPS, type EditableStep, type StepId } from '../machine/recoveryMachine';
import { CheckIcon, CrossIcon } from './Icons';

interface StepperProps {
  current: StepId;
  /** Earlier steps can be revisited only while nothing is running. */
  canRevisit: boolean;
  failed?: boolean;
  onGoto: (step: EditableStep) => void;
}

const EDITABLE = new Set<StepId>(['systems', 'snapshot', 'preview', 'target', 'confirm']);

export function Stepper({ current, canRevisit, failed = false, onGoto }: StepperProps) {
  const currentIndex = STEPS.findIndex((s) => s.id === current);
  return (
    <nav className="stepper" aria-label="Recovery steps">
      <p className="stepper__compact" aria-hidden="true">
        <span className="num">
          {currentIndex + 1}/{STEPS.length}
        </span>
        <span>{STEPS[currentIndex]?.title}</span>
      </p>
      <div className="stepper__bar" aria-hidden="true">
        {STEPS.map((s, i) => (
          <span key={s.id} className={i < currentIndex ? 'is-done' : i === currentIndex ? 'is-current' : ''} />
        ))}
      </div>
      <ol className="stepper__list" role="list">
        {STEPS.map((step, i) => {
          const state = i < currentIndex ? 'done' : i === currentIndex ? 'current' : 'upcoming';
          const isFailed = failed && state === 'current';
          const clickable = canRevisit && state === 'done' && EDITABLE.has(step.id);
          const content = (
            <>
              <span className="stepper__index" aria-hidden="true">
                {state === 'done' ? <CheckIcon size={12} /> : isFailed ? <CrossIcon size={12} /> : i + 1}
              </span>
              <span className="stepper__title">{step.title}</span>
              <span className="visually-hidden">
                {state === 'done' ? ', completed' : state === 'current' ? (isFailed ? ', needs attention' : ', current step') : ', not started'}
              </span>
            </>
          );
          return (
            <li key={step.id} className={`stepper__item is-${state}${isFailed ? ' is-failed' : ''}`} aria-current={state === 'current' ? 'step' : undefined}>
              {clickable ? (
                <button type="button" className="stepper__link" onClick={() => onGoto(step.id as EditableStep)}>
                  {content}
                </button>
              ) : (
                <span className="stepper__link">{content}</span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
