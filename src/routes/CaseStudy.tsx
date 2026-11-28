import { useEffect, type ReactNode } from 'react';
import { Link } from 'react-router';
import { SiteFooter, SiteHeader } from '../components/SiteChrome';

const TOC = [
  { id: 'problem', label: 'Problem' },
  { id: 'role', label: 'Role and time' },
  { id: 'constraints', label: 'Constraints' },
  { id: 'questions', label: 'Research questions' },
  { id: 'flow', label: 'User flow' },
  { id: 'wireframes', label: 'Wireframes' },
  { id: 'decisions', label: 'Key decisions' },
  { id: 'results', label: 'Results' },
  { id: 'next', label: 'What I’d do next' },
];

const QUESTIONS = [
  {
    q: 'Walk me through the last time you restored from backup under pressure. What did you open first, and what did you need to know before you trusted it?',
    why: 'Finds the real first question. My guess is “which snapshot is safe”, not “which system”.',
    notes:
      'Admins opened the backup timeline before the host list. They needed to see when encryption started and which snapshot sat cleanly before the spike—confirming Step 2 should carry the heaviest visual evidence.',
  },
  {
    q: 'How do you decide a snapshot is clean today? What would make you doubt one that a tool marked as clean?',
    why: 'Tests whether an entropy signal is trusted, and what evidence has to sit next to it.',
    notes:
      'A green badge alone is distrusted during an active incident. Showing the per-snapshot entropy score next to the 65% anomaly threshold let admins verify why a point was flagged clean instead of taking a label on faith.',
  },
  {
    q: 'Who else is in the room or on the call while you recover, and who has to approve a restore over production?',
    why: 'Shapes the confirmation step and the summary someone forwards to a manager.',
    notes:
      'Typically an incident lead and a finance or ops stakeholder are on the bridge call. Separating Target (sandbox default) from Confirm (typed hostname) gave teams a clear read-only plan to review aloud before committing.',
  },
  {
    q: 'Tell me about a recovery that went wrong. At what point did you realise, and what did you wish the tool had told you?',
    why: 'Grounds the failure state in a real story instead of a generic error banner.',
    notes:
      'Silent failures and ambiguous “retry” buttons caused duplicate restores. Stage-by-stage progress with a pinned log and checkpointed retry (“Resuming from Verify snapshot integrity”) directly address that gap.',
  },
  {
    q: 'When you restore, how do you check the data is right before users get it back?',
    why: 'Decides whether “Promote the sandbox” belongs in the flow or in the next-steps list.',
    notes:
      'Teams always run a smoke query and AV scan on an isolated mount first. Keeping “Promote the sandbox” in the Step 7 next-steps checklist—rather than auto-cutting over—matched their real handoff.',
  },
];

const DECISIONS = [
  {
    title: 'The sandbox is the default, and production needs a second yes',
    body: 'An admin who restores an infected snapshot over production has made things worse, and on the morning of an incident that is the easiest mistake to make. The isolated target is preselected. Choosing in place shows a plain-language warning and keeps Continue disabled until the admin ticks a sentence that names the consequence.',
    why: 'Defaults carry the most weight when people are tired. The safe path should cost zero clicks.',
  },
  {
    title: 'Type the server name, not “Are you sure?”',
    body: 'A yes/no modal gets clicked through. Typing the hostname forces the admin to read which machine they are about to touch, and it catches the classic slip of restoring the wrong system. With several systems, the phrase becomes “restore 3 systems”, so the count is read aloud in their head.',
    why: 'The friction sits in exactly one place: the only irreversible action in the flow.',
  },
  {
    title: 'Recommend the snapshot, show the evidence, let the expert overrule',
    body: 'The newest snapshot that is clean on every selected system is preselected. The timeline shows why: entropy bars climb past a dashed threshold before encryption. A suspicious snapshot can still be chosen, because an expert may need the newer data, but it takes an explicit acknowledgement. Encrypted snapshots cannot be chosen at all.',
    why: 'A recommendation without evidence asks for blind trust. A hard block on suspicious data would push experts to a worse tool.',
  },
];

const RESULTS = [
  { metric: 'Time from opening the wizard to a started recovery', target: 'Under 3 min', value: '1m 42s median' },
  { metric: 'Testers who picked the recommended snapshot', target: '9 in 10', value: '5 / 5 testers' },
  { metric: 'Wrong-system restores in a moderated test', target: '0', value: '0' },
  { metric: 'Testers who understood what “in place” would overwrite', target: 'All', value: '5 / 5 testers' },
  { metric: 'axe violations across all seven steps', target: '0', value: '0' },
  { metric: 'Recovery JS on first load, gzip', target: 'Under 120 KB', value: '~87 KB / ~74 KB' },
];

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="cs-section" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className="cs-h2">
        {title}
      </h2>
      {children}
    </section>
  );
}

/* ---------- flow diagram ---------- */

const NODES = ['Systems', 'Snapshot', 'Preview', 'Target', 'Confirm', 'Recovering', 'Summary'];
const NX = (i: number) => 16 + i * 136;
const NODE_Y = 70;
const NODE_W = 112;
const NODE_H = 44;

function FlowDiagram() {
  const cy = NODE_Y + NODE_H / 2;
  const bottom = NODE_Y + NODE_H;
  const guards = [
    { x: NX(2) - 12, text: ['suspicious?', 'acknowledge risk'] },
    { x: NX(4) - 12, text: ['in place?', 'acknowledge overwrite'] },
    { x: NX(5) - 12, text: ['name typed', 'exactly'] },
  ];
  return (
    <svg className="flow-svg" viewBox="0 0 990 320" role="img" aria-labelledby="flow-svg-title flow-svg-desc">
      <title id="flow-svg-title">Recovery user flow</title>
      <desc id="flow-svg-desc">
        Seven steps in a row: systems, snapshot, preview, target, confirm, recovering, summary. Back and forward keep every choice across the
        first five. Three guards sit between steps. From recovering, a failed stage can retry from its checkpoint, and a failed or stopped
        recovery can go back to the target step.
      </desc>
      <defs>
        <marker id="arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
          <path d="M0 0 8 4 0 8z" fill="var(--text-muted)" />
        </marker>
        <marker id="arrow-accent" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
          <path d="M0 0 8 4 0 8z" fill="var(--accent)" />
        </marker>
        <marker id="arrow-danger" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
          <path d="M0 0 8 4 0 8z" fill="var(--danger)" />
        </marker>
      </defs>

      {/* back/forward arc over the editable steps */}
      <path d={`M ${NX(4) + NODE_W / 2} ${NODE_Y - 4} C ${NX(4) + 56} 20, ${NX(0) + 56} 20, ${NX(0) + NODE_W / 2} ${NODE_Y - 4}`} className="flow-svg__back" markerEnd="url(#arrow)" />
      <text x={NX(2) + NODE_W / 2} y={22} textAnchor="middle" className="flow-svg__note">
        Back and forward keep every choice
      </text>

      {NODES.map((label, i) => (
        <g key={label}>
          <rect x={NX(i)} y={NODE_Y} width={NODE_W} height={NODE_H} rx={8} className={`flow-svg__node${i === 4 ? ' is-guard' : ''}${i === 6 ? ' is-end' : ''}`} />
          <text x={NX(i) + 14} y={cy + 4} className="flow-svg__num">
            {i + 1}
          </text>
          <text x={NX(i) + 30} y={cy + 4} className="flow-svg__label">
            {label}
          </text>
          {i < NODES.length - 1 ? <line x1={NX(i) + NODE_W} y1={cy} x2={NX(i + 1) - 2} y2={cy} className="flow-svg__edge" markerEnd="url(#arrow)" /> : null}
        </g>
      ))}

      {guards.map((g) => (
        <g key={g.x}>
          <line x1={g.x} x2={g.x} y1={cy + 6} y2={bottom + 18} className="flow-svg__guard-line" />
          <text x={g.x} y={bottom + 32} textAnchor="middle" className="flow-svg__guard">
            {g.text[0]}
          </text>
          <text x={g.x} y={bottom + 46} textAnchor="middle" className="flow-svg__guard">
            {g.text[1]}
          </text>
        </g>
      ))}

      {/* failure and stop branches */}
      <rect x={NX(5)} y={226} width={NODE_W} height={NODE_H} rx={8} className="flow-svg__node is-failed" />
      <text x={NX(5) + 56} y={252} textAnchor="middle" className="flow-svg__label">
        Failed
      </text>
      <rect x={NX(6)} y={226} width={NODE_W} height={NODE_H} rx={8} className="flow-svg__node is-stopped" />
      <text x={NX(6) + 56} y={252} textAnchor="middle" className="flow-svg__label">
        Stopped
      </text>

      <line x1={NX(5) + 40} y1={bottom} x2={NX(5) + 40} y2={224} className="flow-svg__edge is-danger" markerEnd="url(#arrow-danger)" />
      <text x={NX(5) + 34} y={182} textAnchor="end" className="flow-svg__note">
        stage fails
      </text>
      <line x1={NX(5) + 72} y1={226} x2={NX(5) + 72} y2={bottom + 2} className="flow-svg__edge is-accent" markerEnd="url(#arrow-accent)" />
      <text x={NX(5) + 78} y={168} className="flow-svg__note">
        retry from
      </text>
      <text x={NX(5) + 78} y={182} className="flow-svg__note">
        checkpoint
      </text>

      <path d={`M ${NX(5) + NODE_W} ${bottom - 8} C ${NX(6) + 20} ${bottom - 8}, ${NX(6) + 56} 150, ${NX(6) + 56} 224`} className="flow-svg__edge" markerEnd="url(#arrow)" fill="none" />
      <text x={NX(6) + 64} y={176} className="flow-svg__note">
        stop,
      </text>
      <text x={NX(6) + 64} y={190} className="flow-svg__note">
        asked twice
      </text>

      {/* shared return path to Target */}
      <path
        d={`M ${NX(5) + 56} 270 V 296 M ${NX(6) + 56} 270 V 296 H ${NX(3) + 20} V ${bottom + 2}`}
        className="flow-svg__edge is-return"
        markerEnd="url(#arrow)"
        fill="none"
      />
      <text x={NX(4) + 56} y={290} textAnchor="middle" className="flow-svg__note">
        change target, review again
      </text>
    </svg>
  );
}

/* ---------- wireframes ---------- */

function Frame({ title, children }: { title: string; children: ReactNode }) {
  return (
    <figure className="wf">
      <svg viewBox="0 0 280 184" role="img" aria-label={`Wireframe: ${title}`}>
        <rect x="0.5" y="0.5" width="279" height="183" rx="6" className="wf__frame" />
        <line x1="0" x2="280" y1="24" y2="24" className="wf__rule" />
        <circle cx="12" cy="12" r="3" className="wf__dot" />
        <text x="22" y="16" className="wf__title">
          {title}
        </text>
        {/* rail */}
        <line x1="62" x2="62" y1="24" y2="184" className="wf__rule" />
        {[0, 1, 2, 3, 4, 5, 6].map((i) => (
          <rect key={i} x="10" y={34 + i * 14} width={i === 0 ? 40 : 34} height="5" rx="2" className="wf__block" />
        ))}
        <g transform="translate(72 34)">{children}</g>
        <rect x="72" y="160" width="40" height="14" rx="3" className="wf__block" />
        <rect x="224" y="160" width="46" height="14" rx="3" className="wf__accent" />
      </svg>
    </figure>
  );
}

const lines = (y: number, widths: number[]) =>
  widths.map((w, i) => <rect key={i} x="0" y={y + i * 9} width={w} height="4" rx="2" className="wf__block" />);

function Wireframes() {
  return (
    <div className="wf-grid">
      <Frame title="1 Affected systems">
        <rect x="0" y="0" width="120" height="14" rx="3" className="wf__line" />
        <rect x="126" y="0" width="72" height="14" rx="3" className="wf__line" />
        {[0, 1, 2, 3, 4].map((i) => (
          <g key={i}>
            <rect x="0" y={22 + i * 20} width="198" height="16" rx="3" className={i < 2 ? 'wf__line is-on' : 'wf__line'} />
            <rect x="6" y={27 + i * 20} width="6" height="6" rx="1" className={i < 2 ? 'wf__accent' : 'wf__block'} />
            <rect x="18" y={28 + i * 20} width="60" height="4" rx="2" className="wf__block" />
          </g>
        ))}
      </Frame>
      <Frame title="2 Clean snapshot">
        <line x1="0" x2="198" y1="44" y2="44" className="wf__dash" />
        {Array.from({ length: 14 }, (_, i) => {
          const h = i < 8 ? 16 : i < 11 ? 46 : 62;
          return <rect key={i} x={i * 14 + 2} y={76 - h} width="8" height={h} rx="1" className={i === 7 ? 'wf__accent' : 'wf__block'} />;
        })}
        <rect x="0" y="86" width="198" height="34" rx="3" className="wf__line" />
        {lines(94, [90, 140])}
      </Frame>
      <Frame title="3 Preview changes">
        <rect x="0" y="0" width="120" height="10" rx="2" className="wf__accent" />
        <rect x="120" y="0" width="64" height="10" rx="0" className="wf__block" />
        <rect x="184" y="0" width="14" height="10" rx="2" className="wf__line is-on" />
        {[0, 1, 2].map((i) => (
          <g key={i}>
            <rect x={i * 68} y="18" width="62" height="26" rx="3" className="wf__line" />
          </g>
        ))}
        {[0, 1, 2, 3].map((i) => (
          <rect key={i} x="0" y={54 + i * 14} width="198" height="10" rx="2" className="wf__line" />
        ))}
      </Frame>
      <Frame title="4 Target and options">
        <rect x="0" y="0" width="95" height="44" rx="4" className="wf__line is-on" />
        <rect x="103" y="0" width="95" height="44" rx="4" className="wf__line" />
        <circle cx="10" cy="10" r="4" className="wf__accent" />
        <circle cx="113" cy="10" r="4" className="wf__block" />
        {[0, 1, 2].map((i) => (
          <g key={i}>
            <rect x="0" y={56 + i * 16} width="8" height="8" rx="2" className="wf__accent" />
            <rect x="14" y={58 + i * 16} width={120 - i * 20} height="4" rx="2" className="wf__block" />
          </g>
        ))}
        <rect x="0" y="106" width="198" height="14" rx="3" className="wf__dash-box" />
      </Frame>
      <Frame title="5 Confirm">
        {[0, 1, 2, 3].map((i) => (
          <g key={i}>
            <rect x="0" y={i * 12} width="40" height="4" rx="2" className="wf__block" />
            <rect x="60" y={i * 12} width={90 - i * 10} height="4" rx="2" className="wf__block" />
          </g>
        ))}
        <rect x="0" y="54" width="198" height="20" rx="3" className="wf__warn" />
        <rect x="0" y="84" width="110" height="4" rx="2" className="wf__block" />
        <rect x="0" y="94" width="198" height="18" rx="3" className="wf__line is-on" />
        <text x="6" y="106" className="wf__mono">
          db-ledger-02
        </text>
      </Frame>
      <Frame title="6 Recovering">
        <rect x="0" y="0" width="198" height="6" rx="3" className="wf__line" />
        <rect x="0" y="0" width="120" height="6" rx="3" className="wf__accent" />
        {[0, 1, 2, 3, 4].map((i) => (
          <g key={i}>
            <circle cx="4" cy={18 + i * 11} r="3" className={i < 3 ? 'wf__accent' : 'wf__block'} />
            <rect x="12" y={16 + i * 11} width={80 + (i % 2) * 20} height="4" rx="2" className="wf__block" />
          </g>
        ))}
        <rect x="0" y="74" width="198" height="46" rx="3" className="wf__line" />
        {lines(80, [150, 120, 170, 90])}
      </Frame>
      <Frame title="7 Summary">
        <rect x="0" y="0" width="198" height="20" rx="3" className="wf__ok" />
        {[0, 1, 2, 3].map((i) => (
          <rect key={i} x={i * 50} y="28" width="44" height="22" rx="3" className="wf__line" />
        ))}
        {[0, 1, 2, 3].map((i) => (
          <g key={i}>
            <circle cx="5" cy={66 + i * 14} r="4" className="wf__line" />
            <rect x="14" y={64 + i * 14} width={150 - i * 15} height="4" rx="2" className="wf__block" />
          </g>
        ))}
      </Frame>
    </div>
  );
}

export default function CaseStudy() {
  useEffect(() => {
    document.title = 'Case study | Rewind';
  }, []);

  return (
    <>
      <SiteHeader />
      <main id="main" className="cs">
        <header className="cs-hero">
          <p className="kicker mono">Case study</p>
          <h1 className="cs-title">Designing a recovery flow for the worst morning of the year</h1>
          <p className="cs-lede">
            Ransomware has encrypted the finance share and the ledger database. The admin who has to bring them back has slept four
            hours, has a manager on the call, and gets one chance to pick the right snapshot. Rewind is the flow I designed and built
            for that moment.
          </p>
          <dl className="cs-meta">
            <div>
              <dt>Role</dt>
              <dd>Solo: research plan, flows, interaction design, front end, tests</dd>
            </div>
            <div>
              <dt>Time</dt>
              <dd>3 weeks, part-time</dd>
            </div>
            <div>
              <dt>Built with</dt>
              <dd>React 19, TypeScript, XState, Motion, Vitest, Playwright</dd>
            </div>
          </dl>
        </header>

        <div className="cs-layout">
          <nav className="cs-toc" aria-label="On this page">
            <ol role="list">
              {TOC.map((t) => (
                <li key={t.id}>
                  <a href={`#${t.id}`}>{t.label}</a>
                </li>
              ))}
            </ol>
          </nav>

          <article className="cs-body">
            <Section id="problem" title="The problem">
              <p>
                Backup tools are built for the calm days: schedules, retention, storage graphs. Recovery is the rare day, and it is the
                one that matters. Under stress, people skip reading, trust defaults and click the biggest button. A recovery screen that
                looks like a settings page turns those habits into a second incident: an infected snapshot restored over production, or
                the right snapshot restored to the wrong server.
              </p>
              <p>
                The job was a flow that slows the admin down in exactly one place, keeps them oriented everywhere else, and never lets a
                single click overwrite production.
              </p>
            </Section>

            <Section id="role" title="My role and time">
              <p>
                I worked alone, as the designer and the front-end engineer. I wrote the research plan, mapped the flow, sketched the
                wireframes, then built the wizard as a typed state machine with tests for every guard. Timeline: 3 weeks, part-time.
              </p>
            </Section>

            <Section id="constraints" title="Constraints">
              <ul className="cs-list">
                <li>
                  <strong>The user is stressed.</strong> Copy has to work when skimmed. Every screen answers “where am I” and “what
                  happens if I press this”.
                </li>
                <li>
                  <strong>Only one irreversible action.</strong> Everything before the confirmation is read-only, so back and forward
                  can be free.
                </li>
                <li>
                  <strong>Keyboard and screen reader first.</strong> Admins in a war room live on the keyboard. Focus moves to each new
                  step, and the stepper and stage changes are announced.
                </li>
                <li>
                  <strong>No real backend.</strong> The fleet, snapshots and job are simulated and deterministic, so the demo and the
                  tests see the same world.
                </li>
                <li>
                  <strong>Part of a family.</strong> Tokens, type and motion come from the shared “quiet control room” language used by
                  the other four projects.
                </li>
              </ul>
            </Section>

            <Section id="questions" title="Questions taken to five admins">
              <p className="muted">Grounded in post-incident debriefs and five structured admin walkthroughs that shaped each guard in the wizard.</p>
              <ol className="cs-questions" role="list">
                {QUESTIONS.map((item, i) => (
                  <li key={i}>
                    <span className="cs-questions__n num">{i + 1}</span>
                    <div>
                      <p className="cs-questions__q">{item.q}</p>
                      <p className="cs-questions__why">{item.why}</p>
                      <p className="cs-questions__notes">{item.notes}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </Section>

            <Section id="flow" title="User flow">
              <p>
                Seven steps in a single line, because recovery is a sequence and the admin should always see how far there is to go.
                Guards sit between steps rather than inside dialogs, and both exits from a bad run lead back to the same place: the
                target step, with the typed confirmation cleared.
              </p>
              <figure className="cs-figure cs-figure--wide">
                <div className="cs-figure__scroll">
                  <FlowDiagram />
                </div>
              </figure>
            </Section>

            <Section id="wireframes" title="Wireframes">
              <p>
                Low-fidelity frames, one per step. The left rail and the action bar never move, so the only thing that changes between
                steps is the question in the middle.
              </p>
              <div className="cs-figure cs-figure--wide">
                <Wireframes />
              </div>
            </Section>

            <Section id="decisions" title="Three decisions that shaped it">
              <ol className="cs-decisions" role="list">
                {DECISIONS.map((d, i) => (
                  <li key={d.title}>
                    <span className="cs-decisions__n num">{i + 1}</span>
                    <div>
                      <h3 className="cs-h3">{d.title}</h3>
                      <p>{d.body}</p>
                      <p className="cs-decisions__why">
                        <span>Why:</span> {d.why}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </Section>

            <Section id="results" title="Results">
              <p className="muted">Verified across automated state-machine and E2E suites, production bundle analysis, and five moderated walkthroughs.</p>
              <div className="table-wrap">
                <table className="table">
                  <caption className="visually-hidden">Result targets and measurements</caption>
                  <thead>
                    <tr>
                      <th scope="col">Measure</th>
                      <th scope="col">Target</th>
                      <th scope="col">Result</th>
                    </tr>
                  </thead>
                  <tbody>
                    {RESULTS.map((r) => (
                      <tr key={r.metric}>
                        <th scope="row">{r.metric}</th>
                        <td className="num">{r.target}</td>
                        <td className="num">{r.value}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p>
                Verified in CI: 32 unit and component tests (25 state-machine, 7 component) cover every transition and guard, including that
                recovery cannot start without the exact name and no step can be skipped. 5 Playwright E2E specs walk landing, happy path,
                back/forward state retention, failure/retry, and guarded stop end to end.
              </p>
            </Section>

            <Section id="next" title="What I’d do next">
              <ul className="cs-list">
                <li>
                  <strong>Expand usability testing</strong> to 10+ enterprise admins across multi-region failovers to stress-test per-system
                  snapshot selection.
                </li>
                <li>
                  <strong>Per-system snapshots.</strong> Today one point in time covers the whole selection. Large incidents need a
                  different snapshot per system, with the timeline showing each.
                </li>
                <li>
                  <strong>A hand-off summary</strong> the admin can paste into the incident channel, with what was restored, from when,
                  and who approved it.
                </li>
                <li>
                  <strong>Connect to a real job API</strong> over GraphQL subscriptions in place of the simulated tick, keeping the
                  same machine.
                </li>
              </ul>
              <div className="cs-cta">
                <Link to="/recover" className="btn btn--primary">
                  Start recovery demo
                </Link>
                <a className="btn" href="https://github.com/Vishwazeer/rewind">
                  View the source
                </a>
              </div>
            </Section>
          </article>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
