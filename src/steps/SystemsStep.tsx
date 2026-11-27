import { useId, useMemo, useState } from 'react';
import { FLEET, type InfectionStatus } from '../data/fleet';
import { SearchIcon, StatusTag } from '../components/Icons';
import { fmtGb, type StepProps } from './types';

type Filter = 'all' | InfectionStatus;

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'encrypted', label: 'Encrypted' },
  { id: 'suspicious', label: 'Suspicious' },
  { id: 'clean', label: 'Clean' },
];

const ORDER: Record<InfectionStatus, number> = { encrypted: 0, suspicious: 1, clean: 2 };

export function SystemsStep({ state, send }: StepProps) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const searchId = useId();
  const selected = state.context.systemIds;

  const counts = useMemo(() => {
    const c: Record<Filter, number> = { all: FLEET.length, encrypted: 0, suspicious: 0, clean: 0 };
    for (const s of FLEET) c[s.status]++;
    return c;
  }, []);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return FLEET.filter((s) => filter === 'all' || s.status === filter)
      .filter((s) => !q || [s.hostname, s.role, s.site, s.os].some((v) => v.toLowerCase().includes(q)))
      .sort((a, b) => ORDER[a.status] - ORDER[b.status]);
  }, [query, filter]);

  const affected = FLEET.filter((s) => s.status !== 'clean').map((s) => s.id);
  const allAffectedSelected = affected.every((id) => selected.includes(id)) && selected.length === affected.length;

  return (
    <div className="step-body">
      <div className="toolbar">
        <div className="search">
          <label htmlFor={searchId} className="visually-hidden">
            Search systems
          </label>
          <SearchIcon className="search__icon" />
          <input
            id={searchId}
            className="input search__input"
            type="search"
            placeholder="Search by name, role or site"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoComplete="off"
            spellCheck={false}
          />
        </div>
        <div className="segmented" role="group" aria-label="Filter by status">
          {FILTERS.map((f) => (
            <button key={f.id} type="button" className="segmented__btn" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
              {f.label}
              <span className="num segmented__count">{counts[f.id]}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="selection-bar">
        <p className="muted" aria-live="polite">
          {selected.length === 0 ? 'No systems selected' : `${selected.length} of ${FLEET.length} systems selected`}
        </p>
        <div className="selection-bar__actions">
          <button type="button" className="btn btn--ghost btn--sm" disabled={allAffectedSelected} onClick={() => send({ type: 'SET_SYSTEMS', ids: affected })}>
            Select all affected ({affected.length})
          </button>
          <button type="button" className="btn btn--ghost btn--sm" disabled={selected.length === 0} onClick={() => send({ type: 'SET_SYSTEMS', ids: [] })}>
            Clear selection
          </button>
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="empty">
          <p>
            <strong>No systems match “{query}”.</strong>
          </p>
          <p className="muted">Check the spelling, or search by role or site instead.</p>
          <button type="button" className="btn btn--sm" onClick={() => { setQuery(''); setFilter('all'); }}>
            Clear search
          </button>
        </div>
      ) : (
        <ul className="system-list" role="list" aria-label="Systems">
          {visible.map((s) => {
            const checked = selected.includes(s.id);
            return (
              <li key={s.id}>
                <label className={`system-row${checked ? ' is-selected' : ''}`} data-status={s.status}>
                  <span className="check system-row__check">
                    <input type="checkbox" checked={checked} onChange={() => send({ type: 'TOGGLE_SYSTEM', id: s.id })} aria-describedby={`${s.id}-meta`} />
                  </span>
                  <span className="system-row__name">
                    <span className="mono system-row__host">{s.hostname}</span>
                    <span className="system-row__role">{s.role}</span>
                  </span>
                  <span id={`${s.id}-meta`} className="system-row__meta">
                    <StatusTag status={s.status} />
                    <span className="faint">
                      {s.site}, {s.os}
                    </span>
                  </span>
                  <span className="num system-row__size">{fmtGb(s.dataGb)}</span>
                </label>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
