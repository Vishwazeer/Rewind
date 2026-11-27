import { useEffect } from 'react';
import { Link } from 'react-router';
import { SiteFooter, SiteHeader } from '../components/SiteChrome';
import { buildSnapshots, ENTROPY_THRESHOLD, recommendedSnapshot } from '../data/fleet';
import { STEPS } from '../machine/steps';

const STEP_NOTES: Record<string, string> = {
  systems: 'Search the fleet. Infected systems come first.',
  snapshot: 'The last clean point is already picked.',
  preview: 'Files restored, overwritten and quarantined.',
  target: 'Sandbox by default. Production needs a second yes.',
  confirm: 'Type the server name to start.',
  progress: 'Staged progress, a live log, a guarded stop.',
  done: 'What came back and what to check next.',
};

const GUARDS = [
  { title: 'The safe choice is the default', body: 'Recovery lands in an isolated sandbox unless you deliberately pick production and say you understand.' },
  { title: 'Nothing is written before step 5', body: 'Every screen before the confirmation is read-only. Back and forward keep what you chose.' },
  { title: 'The destructive button asks for a name', body: 'Start stays disabled until the server name is typed exactly as shown, capitals and spaces included.' },
  { title: 'Failure has a next move', body: 'A failed stage says what broke and resumes from its checkpoint, so finished work is not redone.' },
];

function HeroTimeline() {
  const ids = ['db-ledger-02', 'fs-finance-01', 'app-payroll-03'];
  const snaps = buildSnapshots(ids);
  const rec = recommendedSnapshot(snaps);
  const W = 720;
  const H = 220;
  const left = 24;
  const right = 24;
  const base = 168;
  const barMax = 120;
  const step = (W - left - right) / (snaps.length - 1);
  const recIndex = snaps.findIndex((s) => s.id === rec?.id);
  const x = (i: number) => left + i * step;
  const recX = x(recIndex);
  const nowX = x(snaps.length - 1);
  const thresholdY = base - ENTROPY_THRESHOLD * barMax;
  const colour = { clean: 'var(--success)', suspicious: 'var(--warning)', encrypted: 'var(--danger)' } as const;

  return (
    <svg className="hero-tape" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Seventy-two hours of snapshots. Entropy climbs past the anomaly line before encryption. An arc rolls back from now to the last clean snapshot.">
      <line x1={left} x2={W - right} y1={base} y2={base} stroke="var(--border-strong)" />
      <line x1={left} x2={W - right} y1={thresholdY} y2={thresholdY} stroke="var(--text-faint)" strokeDasharray="3 5" />
      {snaps.map((s, i) => (
        <g key={s.id}>
          <rect
            x={x(i) - 5}
            y={base - s.entropy * barMax}
            width={10}
            height={s.entropy * barMax}
            rx={2}
            fill={colour[s.status]}
            opacity={i === recIndex ? 1 : s.status === 'clean' ? 0.35 : 0.7}
          />
          <circle cx={x(i)} cy={base + 14} r={i === recIndex ? 5 : 2.5} fill={i === recIndex ? 'var(--accent)' : 'var(--text-faint)'} />
        </g>
      ))}
      <path
        className="hero-tape__arc"
        d={`M ${nowX} ${base + 14} C ${nowX} ${H + 8}, ${recX} ${H + 8}, ${recX} ${base + 22}`}
        stroke="var(--accent)"
        strokeWidth="2"
        fill="none"
        pathLength={1}
      />
      <path d={`M ${recX - 5} ${base + 29} L ${recX} ${base + 21} L ${recX + 5} ${base + 29}`} stroke="var(--accent)" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" className="hero-tape__head" />
      <text x={recX} y={22} textAnchor="middle" className="hero-tape__label">
        Last clean
      </text>
      <line x1={recX} x2={recX} y1={30} y2={base - (rec?.entropy ?? 0.3) * barMax - 6} stroke="var(--accent)" strokeDasharray="2 3" />
      <text x={nowX} y={22} textAnchor="end" className="hero-tape__label is-faint">
        Now
      </text>
      <text x={left} y={thresholdY - 8} className="hero-tape__label is-faint">
        Entropy anomaly line
      </text>
      <text x={left} y={base + 40} className="hero-tape__label is-faint">
        72 h ago
      </text>
    </svg>
  );
}

export default function Landing() {
  useEffect(() => {
    document.title = 'Rewind | Ransomware recovery flow';
  }, []);

  return (
    <>
      <SiteHeader />
      <main id="main">
        <section className="hero" data-enter>
          <div className="hero__copy">
            <p className="kicker mono">Ransomware recovery flow</p>
            <h1 className="hero__title">Rewind</h1>
            <p className="hero__sub">The calm, guarded path back to clean data.</p>
            <p className="hero__body">
              A recovery wizard for the IT admin on the worst morning of the year. Seven steps from “what was hit” to “it’s back”,
              with every destructive action behind a guard.
            </p>
            <div className="hero__actions">
              <Link to="/recover" className="btn btn--primary">
                Start recovery demo
              </Link>
              <Link to="/case-study" className="btn">
                Read the case study
              </Link>
            </div>
          </div>
          <div className="hero__visual">
            <HeroTimeline />
          </div>
        </section>

        <section className="flow" aria-labelledby="flow-title">
          <div className="wrap">
            <h2 id="flow-title" className="section-title">
              Seven steps, in the order a stressed person thinks
            </h2>
            <ol className="flow__list" role="list">
              {STEPS.map((s, i) => (
                <li key={s.id}>
                  <span className="flow__n num">{i + 1}</span>
                  <span className="flow__title">{s.title}</span>
                  <span className="flow__note">{STEP_NOTES[s.id]}</span>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="guards" aria-labelledby="guards-title">
          <div className="wrap guards__grid">
            <h2 id="guards-title" className="section-title">
              Guardrails built into the flow
            </h2>
            <dl className="guards__list">
              {GUARDS.map((g) => (
                <div key={g.title}>
                  <dt>{g.title}</dt>
                  <dd>{g.body}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
