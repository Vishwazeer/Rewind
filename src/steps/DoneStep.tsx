import { Link } from 'react-router';
import { buildDiff, findSnapshot, getSystems } from '../data/fleet';
import { CheckIcon } from '../components/Icons';
import { SECONDS_PER_TICK } from '../machine/recoveryMachine';
import { fmt, fmtElapsed, fmtGb, fmtStamp, type StepProps } from './types';

export function DoneStep({ state, send }: StepProps) {
  const ctx = state.context;
  const snapshot = findSnapshot(ctx.systemIds, ctx.snapshotId);
  const diff = buildDiff(ctx.systemIds, snapshot, ctx.target);
  const systems = getSystems(ctx.systemIds);
  const isolated = ctx.target === 'isolated';

  const next = isolated
    ? [
        { title: 'Check the restored data with each system owner', body: 'Open the sandbox copies and confirm the last good records are there.' },
        { title: 'Review the quarantined files', body: `${fmt(diff.quarantined)} files are held for review. Release only the ones your security team clears.` },
        { title: 'Rotate credentials before reconnecting', body: 'Reset service accounts and admin passwords used on these systems since the first anomaly.' },
        { title: 'Promote the sandbox to production', body: 'Do this from the sandbox console once the owners sign off.' },
      ]
    : [
        { title: 'Check the restored systems with each owner', body: 'Confirm the applications start and the last good records are there.' },
        { title: 'Review the quarantined files', body: `${fmt(diff.quarantined)} files are held for review. Release only the ones your security team clears.` },
        { title: 'Rotate credentials', body: 'Reset service accounts and admin passwords used on these systems since the first anomaly.' },
        { title: 'Watch entropy for the next 24 hours', body: 'A second spike means something survived the restore.' },
      ];

  return (
    <div className="step-body">
      <div className="notice notice--success" role="status">
        <CheckIcon />
        <p>
          <strong>
            {systems.length === 1 ? `${systems[0]?.hostname} is restored` : `${systems.length} systems are restored`}{' '}
            {isolated ? 'to the sandbox' : 'in place'}
          </strong>
          Checksums match the snapshot from {snapshot ? fmtStamp(snapshot.takenAt) : 'the selected time'}.
        </p>
      </div>

      <dl className="facts facts--inline">
        <div>
          <dt>Files restored</dt>
          <dd className="num">{fmt(diff.restored)}</dd>
        </div>
        <div>
          <dt>Quarantined</dt>
          <dd className="num">{fmt(diff.quarantined)}</dd>
        </div>
        <div>
          <dt>Data moved</dt>
          <dd className="num">{fmtGb(diff.gb)}</dd>
        </div>
        <div>
          <dt>Run time</dt>
          <dd className="num">{fmtElapsed(ctx.run.tick * SECONDS_PER_TICK)}</dd>
        </div>
        {isolated ? (
          <div>
            <dt>Location</dt>
            <dd className="mono">vlan-recovery-41</dd>
          </div>
        ) : null}
      </dl>

      <section aria-labelledby="next-title" className="next-steps">
        <h3 id="next-title" className="section-title">
          What to do next
        </h3>
        <ol className="next-list" role="list">
          {next.map((n, i) => (
            <li key={n.title}>
              <span className="next-list__n num" aria-hidden="true">
                {i + 1}
              </span>
              <span>
                <span className="next-list__title">{n.title}</span>
                <span className="next-list__body">{n.body}</span>
              </span>
            </li>
          ))}
        </ol>
      </section>

      <div className="done-actions">
        <button type="button" className="btn btn--primary" onClick={() => send({ type: 'RESTART' })}>
          Start another recovery
        </button>
        <Link className="btn" to="/case-study">
          Read the case study
        </Link>
      </div>
    </div>
  );
}
