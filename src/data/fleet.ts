/**
 * Simulated fleet for the recovery demo. Everything here is deterministic so the
 * state machine, the UI and the tests all see the same world.
 */

export type InfectionStatus = 'encrypted' | 'suspicious' | 'clean';
export type SnapshotStatus = 'clean' | 'suspicious' | 'encrypted';

export interface FleetSystem {
  id: string;
  hostname: string;
  role: string;
  os: string;
  site: string;
  /** Protected data in GB. */
  dataGb: number;
  /** Files under protection. */
  files: number;
  status: InfectionStatus;
  /** Hours before the incident clock when entropy started climbing. */
  anomalyHoursAgo: number | null;
  /** Hours before the incident clock when encryption was confirmed. */
  encryptedHoursAgo: number | null;
}

export interface Snapshot {
  id: string;
  takenAt: number;
  status: SnapshotStatus;
  /** Normalised Shannon entropy of changed blocks, 0..1. */
  entropy: number;
  /** True when entropy jumped past the anomaly threshold relative to baseline. */
  entropyAnomaly: boolean;
  changedFiles: number;
}

/** Incident clock: 26 Nov 2026, 14:20 UTC. Fixed so every render agrees. */
export const INCIDENT_AT = Date.UTC(2026, 10, 26, 14, 20);
export const INCIDENT_ID = 'INC-2207';
export const SNAPSHOT_INTERVAL_HOURS = 4;
export const SNAPSHOT_COUNT = 18;
export const ENTROPY_THRESHOLD = 0.62;

const HOUR = 3_600_000;

export const FLEET: readonly FleetSystem[] = [
  { id: 'db-ledger-02', hostname: 'db-ledger-02', role: 'Ledger database', os: 'Ubuntu 24.04', site: 'Frankfurt', dataGb: 412, files: 18_420, status: 'encrypted', anomalyHoursAgo: 22, encryptedHoursAgo: 9 },
  { id: 'fs-finance-01', hostname: 'fs-finance-01', role: 'Finance file share', os: 'Windows Server 2022', site: 'Frankfurt', dataGb: 1_180, files: 642_310, status: 'encrypted', anomalyHoursAgo: 26, encryptedHoursAgo: 11 },
  { id: 'hr-share-04', hostname: 'hr-share-04', role: 'HR documents', os: 'Windows Server 2019', site: 'Dublin', dataGb: 236, files: 121_904, status: 'encrypted', anomalyHoursAgo: 20, encryptedHoursAgo: 7 },
  { id: 'app-payroll-03', hostname: 'app-payroll-03', role: 'Payroll application', os: 'RHEL 9', site: 'Dublin', dataGb: 88, files: 40_112, status: 'suspicious', anomalyHoursAgo: 14, encryptedHoursAgo: null },
  { id: 'ad-dc-01', hostname: 'ad-dc-01', role: 'Domain controller', os: 'Windows Server 2022', site: 'Frankfurt', dataGb: 64, files: 9_870, status: 'suspicious', anomalyHoursAgo: 30, encryptedHoursAgo: null },
  { id: 'vdi-pool-07', hostname: 'vdi-pool-07', role: 'Virtual desktops', os: 'Windows 11 Enterprise', site: 'Dublin', dataGb: 540, files: 288_015, status: 'suspicious', anomalyHoursAgo: 6, encryptedHoursAgo: null },
  { id: 'web-portal-02', hostname: 'web-portal-02', role: 'Customer portal', os: 'Debian 12', site: 'Frankfurt', dataGb: 42, files: 15_230, status: 'clean', anomalyHoursAgo: null, encryptedHoursAgo: null },
  { id: 'mail-gw-01', hostname: 'mail-gw-01', role: 'Mail gateway', os: 'Debian 12', site: 'Dublin', dataGb: 120, files: 3_402, status: 'clean', anomalyHoursAgo: null, encryptedHoursAgo: null },
  { id: 'build-ci-05', hostname: 'build-ci-05', role: 'Build runners', os: 'Ubuntu 24.04', site: 'Frankfurt', dataGb: 310, files: 902_114, status: 'clean', anomalyHoursAgo: null, encryptedHoursAgo: null },
  { id: 'backup-proxy-01', hostname: 'backup-proxy-01', role: 'Backup proxy', os: 'Ubuntu 22.04', site: 'Frankfurt', dataGb: 18, files: 1_204, status: 'clean', anomalyHoursAgo: null, encryptedHoursAgo: null },
];

export const SYSTEM_BY_ID: ReadonlyMap<string, FleetSystem> = new Map(FLEET.map((s) => [s.id, s]));

export function getSystems(ids: readonly string[]): FleetSystem[] {
  return ids.map((id) => SYSTEM_BY_ID.get(id)).filter((s): s is FleetSystem => s !== undefined);
}

/** Small deterministic hash so the same inputs always produce the same "noise". */
export function hash(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

function systemEntropyAt(system: FleetSystem, hoursAgo: number, index: number): number {
  const baseline = 0.24 + hash(`${system.id}:${index}`) * 0.1;
  if (system.encryptedHoursAgo !== null && hoursAgo <= system.encryptedHoursAgo) {
    return Math.min(0.97, 0.86 + hash(`${system.id}:enc:${index}`) * 0.1);
  }
  if (system.anomalyHoursAgo !== null && hoursAgo <= system.anomalyHoursAgo) {
    return Math.min(0.8, 0.64 + hash(`${system.id}:sus:${index}`) * 0.12);
  }
  return baseline;
}

/**
 * Builds the shared, crash-consistent snapshot timeline for a selection of systems.
 * A snapshot is only as clean as the dirtiest system it contains.
 */
export function buildSnapshots(systemIds: readonly string[]): Snapshot[] {
  const systems = getSystems(systemIds);
  const out: Snapshot[] = [];
  for (let i = 0; i < SNAPSHOT_COUNT; i++) {
    const hoursAgo = (SNAPSHOT_COUNT - 1 - i) * SNAPSHOT_INTERVAL_HOURS + 0.33;
    const takenAt = INCIDENT_AT - Math.round(hoursAgo * HOUR);
    let status: SnapshotStatus = 'clean';
    let entropy = 0;
    for (const s of systems) {
      entropy = Math.max(entropy, systemEntropyAt(s, hoursAgo, i));
      if (s.encryptedHoursAgo !== null && hoursAgo <= s.encryptedHoursAgo) status = 'encrypted';
      else if (status !== 'encrypted' && s.anomalyHoursAgo !== null && hoursAgo <= s.anomalyHoursAgo) status = 'suspicious';
    }
    if (systems.length === 0) entropy = 0.25;
    const changedFiles = Math.round(
      systems.reduce((acc, s) => acc + s.files * (status === 'clean' ? 0.004 : status === 'suspicious' ? 0.03 : 0.4), 0) *
        (0.8 + hash(`chg:${i}`) * 0.4),
    );
    out.push({
      id: `snap-${String(i + 1).padStart(2, '0')}`,
      takenAt,
      status,
      entropy: Math.round(entropy * 100) / 100,
      entropyAnomaly: entropy >= ENTROPY_THRESHOLD,
      changedFiles,
    });
  }
  return out;
}

/** The newest snapshot that is clean for every selected system. */
export function recommendedSnapshot(snapshots: readonly Snapshot[]): Snapshot | null {
  for (let i = snapshots.length - 1; i >= 0; i--) {
    const s = snapshots[i];
    if (s && s.status === 'clean') return s;
  }
  return null;
}

export function findSnapshot(systemIds: readonly string[], snapshotId: string | null): Snapshot | null {
  if (!snapshotId) return null;
  return buildSnapshots(systemIds).find((s) => s.id === snapshotId) ?? null;
}

export interface SystemDiff {
  system: FleetSystem;
  restored: number;
  overwritten: number;
  quarantined: number;
  gb: number;
}

export interface DiffSummary {
  rows: SystemDiff[];
  restored: number;
  overwritten: number;
  quarantined: number;
  gb: number;
  /** Estimated minutes at sandbox throughput. */
  minutes: number;
}

/** GB per minute for each target. In place is slower: it writes over live volumes. */
export const THROUGHPUT_GB_PER_MIN = { isolated: 9.5, 'in-place': 6 } as const;
export type RecoveryTarget = keyof typeof THROUGHPUT_GB_PER_MIN;

export function buildDiff(systemIds: readonly string[], snapshot: Snapshot | null, target: RecoveryTarget = 'isolated'): DiffSummary {
  const systems = getSystems(systemIds);
  const snapshots = buildSnapshots(systemIds);
  const index = snapshot ? snapshots.findIndex((s) => s.id === snapshot.id) : -1;
  // How far back we go drives how much changed since then.
  const stepsBack = index < 0 ? 0 : SNAPSHOT_COUNT - 1 - index;
  const rows = systems.map((system) => {
    const age = Math.min(1, stepsBack / 8);
    const affected =
      system.status === 'encrypted' ? 0.55 : system.status === 'suspicious' ? 0.12 : 0.02;
    const overwritten = Math.round(system.files * affected * (0.6 + age * 0.4));
    const quarantined = Math.round(
      system.files * (system.status === 'encrypted' ? 0.012 : system.status === 'suspicious' ? 0.004 : 0) *
        (0.7 + hash(`q:${system.id}`) * 0.6),
    );
    const restored = system.files - quarantined;
    const gb = Math.round(system.dataGb * (0.35 + affected * 0.9) * 10) / 10;
    return { system, restored, overwritten, quarantined, gb };
  });
  const sum = (key: 'restored' | 'overwritten' | 'quarantined' | 'gb') => rows.reduce((a, r) => a + r[key], 0);
  const gb = Math.round(sum('gb') * 10) / 10;
  return {
    rows,
    restored: sum('restored'),
    overwritten: sum('overwritten'),
    quarantined: sum('quarantined'),
    gb,
    minutes: Math.max(1, Math.ceil(gb / THROUGHPUT_GB_PER_MIN[target])),
  };
}

/** What the admin must type to start the recovery. */
export function confirmPhrase(systemIds: readonly string[]): string {
  const systems = getSystems(systemIds);
  if (systems.length === 1 && systems[0]) return systems[0].hostname;
  return `restore ${systems.length} systems`;
}
