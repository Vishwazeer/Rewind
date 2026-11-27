import type { RecoveryEvent, RecoveryState } from '../machine/recoveryMachine';

export interface StepProps {
  state: RecoveryState;
  send: (event: RecoveryEvent) => void;
}

export const fmt = (n: number) => n.toLocaleString('en-US');

export function fmtGb(gb: number): string {
  return gb >= 1000 ? `${(gb / 1000).toFixed(2)} TB` : `${gb.toFixed(gb < 10 ? 1 : 0)} GB`;
}

export function fmtMinutes(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

const timeFmt = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' });
const dayFmt = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });

export const fmtTime = (ms: number) => `${timeFmt.format(ms)} UTC`;
export const fmtDay = (ms: number) => dayFmt.format(ms);
export const fmtStamp = (ms: number) => `${dayFmt.format(ms)}, ${timeFmt.format(ms)} UTC`;

export function fmtElapsed(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
