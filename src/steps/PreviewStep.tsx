import { useMemo } from 'react';
import { buildDiff, findSnapshot, THROUGHPUT_GB_PER_MIN } from '../data/fleet';
import { InfoIcon, StatusShape } from '../components/Icons';
import { fmt, fmtGb, fmtMinutes, fmtStamp, type StepProps } from './types';

export function PreviewStep({ state }: StepProps) {
  const { systemIds, snapshotId, target } = state.context;
  const snapshot = findSnapshot(systemIds, snapshotId);
  const diff = useMemo(() => buildDiff(systemIds, snapshot, target), [systemIds, snapshot, target]);
  const total = diff.restored + diff.quarantined;
  const unchanged = Math.max(0, diff.restored - diff.overwritten);
  const pct = (n: number) => `${total ? (n / total) * 100 : 0}%`;

  return (
    <div className="step-body">
      <p className="lede">
        Restoring <strong>{snapshot ? fmtStamp(snapshot.takenAt) : 'the selected snapshot'}</strong> to {systemIds.length}{' '}
        {systemIds.length === 1 ? 'system' : 'systems'}. Nothing is written until you confirm on step 5.
      </p>

      <figure className="diff-figure">
        <div className="diff-bar" role="img" aria-label={`${fmt(diff.overwritten)} files overwritten, ${fmt(unchanged)} unchanged, ${fmt(diff.quarantined)} quarantined`}>
          <span className="diff-bar__seg is-overwritten" style={{ width: pct(diff.overwritten) }} />
          <span className="diff-bar__seg is-unchanged" style={{ width: pct(unchanged) }} />
          <span className="diff-bar__seg is-quarantined" style={{ width: pct(diff.quarantined) }} />
        </div>
        <dl className="diff-legend">
          <div>
            <dt>
              <span className="swatch is-restored" aria-hidden="true" />
              Files restored
            </dt>
            <dd className="num">{fmt(diff.restored)}</dd>
            <dd className="diff-legend__note">Written back from the snapshot</dd>
          </div>
          <div>
            <dt>
              <span className="swatch is-overwritten" aria-hidden="true" />
              Of those, overwritten
            </dt>
            <dd className="num">{fmt(diff.overwritten)}</dd>
            <dd className="diff-legend__note">Changed since the snapshot. The current copies are replaced.</dd>
          </div>
          <div>
            <dt>
              <span className="swatch is-quarantined" aria-hidden="true" />
              Quarantined
            </dt>
            <dd className="num">{fmt(diff.quarantined)}</dd>
            <dd className="diff-legend__note">Carry ransomware markers. Held back for review, not restored.</dd>
          </div>
        </dl>
      </figure>

      <div className="table-wrap">
        <table className="table">
          <caption className="visually-hidden">Changes per system</caption>
          <thead>
            <tr>
              <th scope="col">System</th>
              <th scope="col" className="is-num">Restored</th>
              <th scope="col" className="is-num">Overwritten</th>
              <th scope="col" className="is-num">Quarantined</th>
              <th scope="col" className="is-num">Size</th>
            </tr>
          </thead>
          <tbody>
            {diff.rows.map((r) => (
              <tr key={r.system.id}>
                <th scope="row">
                  <span className={`status status--${r.system.status}`}>
                    <StatusShape status={r.system.status} />
                  </span>{' '}
                  <span className="mono">{r.system.hostname}</span>
                </th>
                <td className="num is-num">{fmt(r.restored)}</td>
                <td className="num is-num">{fmt(r.overwritten)}</td>
                <td className="num is-num">{fmt(r.quarantined)}</td>
                <td className="num is-num">{fmtGb(r.gb)}</td>
              </tr>
            ))}
          </tbody>
          {diff.rows.length > 1 ? (
            <tfoot>
              <tr>
                <th scope="row">Total</th>
                <td className="num is-num">{fmt(diff.restored)}</td>
                <td className="num is-num">{fmt(diff.overwritten)}</td>
                <td className="num is-num">{fmt(diff.quarantined)}</td>
                <td className="num is-num">{fmtGb(diff.gb)}</td>
              </tr>
            </tfoot>
          ) : null}
        </table>
      </div>

      <dl className="facts facts--inline">
        <div>
          <dt>Data to move</dt>
          <dd className="num">{fmtGb(diff.gb)}</dd>
        </div>
        <div>
          <dt>Estimated time</dt>
          <dd className="num">{fmtMinutes(diff.minutes)}</dd>
        </div>
        <div>
          <dt>Throughput assumed</dt>
          <dd className="num">{THROUGHPUT_GB_PER_MIN[target]} GB/min</dd>
        </div>
      </dl>

      <div className="notice notice--info">
        <InfoIcon />
        <p>
          <strong>Estimates use {target === 'isolated' ? 'sandbox' : 'in-place'} throughput</strong>
          You choose where the data goes on the next step. The estimate updates when you do.
        </p>
      </div>
    </div>
  );
}
