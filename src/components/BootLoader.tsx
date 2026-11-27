import { LogoMark } from './LogoMark';

/** Short branded loading state while a route chunk arrives. */
export function BootLoader({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="boot" role="status" aria-live="polite">
      <div className="boot__inner">
        <LogoMark size={40} className="boot__mark brand__mark" />
        <div className="skeleton" />
        <div className="skeleton skeleton--short" />
        <span className="visually-hidden">{label}</span>
      </div>
    </div>
  );
}
