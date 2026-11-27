import { useEffect, useId, useMemo, useRef, type KeyboardEvent } from 'react';
import { buildSnapshots, ENTROPY_THRESHOLD, INCIDENT_AT, recommendedSnapshot, type Snapshot } from '../data/fleet';
import { InfoIcon, STATUS_LABEL, StatusShape, StatusTag, WarnIcon } from '../components/Icons';
import { fmt, fmtDay, fmtStamp, type StepProps } from './types';

function rollbackLabel(ms: number): string {
  const totalMin = Math.round(ms / 60000);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

const timeOnly = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' });

export function SnapshotStep({ state, send }: StepProps) {
  const { systemIds, snapshotId, acknowledgedSnapshotRisk } = state.context;
  const snapshots = useMemo(() => buildSnapshots(systemIds), [systemIds]);
  const recommended = recommendedSnapshot(snapshots);
  const selected = snapshots.find((s) => s.id === snapshotId) ?? null;
  const refs = useRef(new Map<string, HTMLButtonElement>());
  const ackId = useId();
  const detailId = useId();

  const selectable = snapshots.filter((s) => s.status !== 'encrypted');

  // On narrow screens the timeline scrolls sideways. Keep the selected snapshot in view
  // by moving only the timeline's own scroller, never the page.
  useEffect(() => {
    if (!snapshotId) return;
    const el = refs.current.get(snapshotId);
    const scroller = el?.closest<HTMLElement>('.timeline__scroll');
    if (!el || !scroller || scroller.scrollWidth <= scroller.clientWidth) return;
    const a = el.getBoundingClientRect();
    const b = scroller.getBoundingClientRect();
    if (a.left < b.left + 16 || a.right > b.right - 16) {
      scroller.scrollLeft += a.left - b.left - b.width / 2 + a.width / 2;
    }
  }, [snapshotId]);

  function onKeyDown(e: KeyboardEvent<HTMLButtonElement>, snap: Snapshot) {
    const i = selectable.findIndex((s) => s.id === snap.id);
    let next: Snapshot | undefined;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = selectable[Math.min(selectable.length - 1, i + 1)];
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = selectable[Math.max(0, i - 1)];
    else if (e.key === 'Home') next = selectable[0];
    else if (e.key === 'End') next = selectable[selectable.length - 1];
    else return;
    e.preventDefault();
    if (next) {
      send({ type: 'SELECT_SNAPSHOT', id: next.id });
      refs.current.get(next.id)?.focus();
    }
  }

  const dayStarts = new Set<string>();
  const counts = { clean: 0, suspicious: 0, encrypted: 0 };
  for (const s of snapshots) counts[s.status]++;

  return (
    <div className="step-body">
      <div className="timeline-legend" aria-hidden="true">
        {(['clean', 'suspicious', 'encrypted'] as const).map((st) => (
          <span key={st} className={`status status--${st}`}>
            <StatusShape status={st} /> {STATUS_LABEL[st]} <span className="faint num">{counts[st]}</span>
          </span>
        ))}
        <span className="timeline-legend__threshold">
          <span className="timeline-legend__dash" /> Entropy anomaly threshold
        </span>
      </div>

      <div className="timeline" role="radiogroup" aria-label="Snapshots from the last 72 hours, oldest first" aria-describedby={detailId}>
        <div className="timeline__scroll">
          <div className="timeline__track" style={{ ['--cols' as string]: snapshots.length }}>
            <div className="timeline__threshold" style={{ bottom: `calc(var(--marker-zone) + ${ENTROPY_THRESHOLD} * var(--bar-zone))` }} aria-hidden="true" />
            {snapshots.map((snap, i) => {
              const isSelected = snap.id === snapshotId;
              const isRecommended = snap.id === recommended?.id;
              const disabled = snap.status === 'encrypted';
              const day = fmtDay(snap.takenAt);
              const showDay = !dayStarts.has(day);
              dayStarts.add(day);
              const label = `${fmtStamp(snap.takenAt)}. ${STATUS_LABEL[snap.status]}. Entropy ${snap.entropy.toFixed(2)}${snap.entropyAnomaly ? ', above anomaly threshold' : ''}.${isRecommended ? ' Recommended.' : ''}${disabled ? ' Cannot be restored.' : ''}`;
              return (
                <div key={snap.id} className="timeline__col">
                  {isRecommended ? (
                    <span className="timeline__flag mono" aria-hidden="true">
                      Last clean
                    </span>
                  ) : null}
                  <button
                    ref={(el) => {
                      if (el) refs.current.set(snap.id, el);
                      else refs.current.delete(snap.id);
                    }}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    aria-disabled={disabled || undefined}
                    aria-label={label}
                    tabIndex={isSelected ? 0 : -1}
                    className={`snap snap--${snap.status}${isSelected ? ' is-selected' : ''}${snap.entropyAnomaly ? ' is-anomaly' : ''}`}
                    onClick={() => {
                      if (!disabled) send({ type: 'SELECT_SNAPSHOT', id: snap.id });
                    }}
                    onKeyDown={(e) => onKeyDown(e, snap)}
                    title={disabled ? 'Encrypted snapshots cannot be restored' : undefined}
                  >
                    <span className="snap__bar" style={{ height: `calc(${snap.entropy} * var(--bar-zone))` }} />
                    <span className="snap__marker">
                      <StatusShape status={snap.status} size={14} />
                    </span>
                  </button>
                  {(snapshots.length - 1 - i) % 3 === 0 ? (
                    <span className="timeline__tick mono" aria-hidden="true">
                      {timeOnly.format(snap.takenAt)}
                    </span>
                  ) : null}
                  {showDay ? (
                    <span className="timeline__day mono" aria-hidden="true">
                      {day}
                    </span>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {selected ? (
        <section className="snap-detail" id={detailId} aria-label="Selected snapshot">
          <div className="snap-detail__head">
            <div>
              <p className="snap-detail__time">{fmtStamp(selected.takenAt)}</p>
              <p className="muted mono snap-detail__id">{selected.id}</p>
            </div>
            <StatusTag status={selected.status} />
          </div>
          <dl className="facts">
            <div>
              <dt>Entropy of changed blocks</dt>
              <dd className="num">
                {selected.entropy.toFixed(2)}
                <span className={selected.entropyAnomaly ? 'facts__flag is-high' : 'facts__flag'}>
                  {selected.entropyAnomaly ? `above ${ENTROPY_THRESHOLD}` : 'normal'}
                </span>
              </dd>
            </div>
            <div>
              <dt>Files changed since previous</dt>
              <dd className="num">{fmt(selected.changedFiles)}</dd>
            </div>
            <div>
              <dt>Rolls back</dt>
              <dd className="num">{rollbackLabel(INCIDENT_AT - selected.takenAt)}</dd>
            </div>
          </dl>

          {selected.id === recommended?.id ? (
            <div className="notice notice--success">
              <InfoIcon />
              <p>
                <strong>Recommended snapshot</strong>
                The newest snapshot that is clean on every system you picked. Anything newer shows the entropy spike that comes with
                encryption.
              </p>
            </div>
          ) : selected.status === 'clean' ? (
            <div className="notice notice--info">
              <InfoIcon />
              <p>
                <strong>Older than it needs to be</strong>
                This snapshot is clean, but {recommended ? rollbackLabel(recommended.takenAt - selected.takenAt) : 'some'} older than
                the recommended one. That much more work will be lost.
              </p>
            </div>
          ) : (
            <div className="notice notice--warning">
              <WarnIcon />
              <div>
                <strong>This snapshot may already hold the attacker’s changes</strong>
                <p>
                  Entropy was above the anomaly threshold on at least one system. Restoring it can bring back encrypted files or a
                  dropper. Prefer the recommended snapshot unless the newer data is worth the risk.
                </p>
                <label className="check ack">
                  <input
                    id={ackId}
                    type="checkbox"
                    checked={acknowledgedSnapshotRisk}
                    onChange={(e) => send({ type: 'ACK_SNAPSHOT_RISK', value: e.target.checked })}
                  />
                  <span>I understand this snapshot may contain compromised files</span>
                </label>
              </div>
            </div>
          )}
        </section>
      ) : (
        <div className="notice notice--danger" id={detailId}>
          <WarnIcon />
          <p>
            <strong>No clean snapshot in the last 72 hours</strong>
            Every snapshot for this selection is encrypted. Go back and restore these systems one at a time, or contact the backup
            team for older copies.
          </p>
        </div>
      )}
    </div>
  );
}
