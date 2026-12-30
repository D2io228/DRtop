import { TICKS_PER_YEAR } from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { City } from '../civ/City';

/** What people do to each other. */
export const WRONGS = ['fraud', 'blow', 'killing'] as const;
export type WrongKey = (typeof WRONGS)[number];

/** What has been done in a town: how much of it is still talked about, and when that was worked out. It fades within about a year. */
export interface Ledger {
  readonly counts: Record<WrongKey, number>;
  tick: number;
}

export const newLedger = (): Ledger => ({ counts: { fraud: 0, blow: 0, killing: 0 }, tick: 0 });

const faded = ({ tick }: Ledger, now: number): number => Math.exp((tick - now) / TICKS_PER_YEAR);

/** Something bad has happened in a town. */
export function wrong(s: Sim, c: City | null, key: WrongKey): void {
  if (!c) return;
  const left = faded(c.wrongs, s.tick);
  for (const k of WRONGS) c.wrongs.counts[k] *= left;
  c.wrongs.counts[key]++;
  c.wrongs.tick = s.tick;
}

/** How often something happens in a town, per year. */
export const wrongsIn = (s: Sim, c: City, key: WrongKey): number => c.wrongs.counts[key] * faded(c.wrongs, s.tick);
