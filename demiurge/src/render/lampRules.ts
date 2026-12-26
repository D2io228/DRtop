import { LAMP_HOURS, LAMPS } from '../engine/config';
import { hash01 } from '../engine/Rng';
import { WATCH } from './DayClock';
import type { LightKind } from './art/buildings/lights';

/** Steps from dark to full light. */
export const LEVELS = 3;

const between = ([from, to]: readonly [number, number], t: number): number => from + (to - from) * t;

/**
 * How brightly a lamp burns, 0..LEVELS, at a place of the day (`DayClock.watch`). `x`, `y` and `n` tell it
 * from all others: its hours never change, so that a street looks like one people know.
 */
export function levelAt(kind: LightKind, watch: number, x: number, y: number, n: number): number {
  if (watch >= WATCH.day) return 0;
  const hours = LAMP_HOURS[kind];
  const on = between(hours.on, hash01(x * 16 + n, y, 6101));
  if (watch <= on) return 0;
  const stays = hash01(x * 16 + n, y, 6113) < hours.stay;
  const out = between(stays ? hours.out : hours.off, hash01(x * 16 + n, y, 6121));
  if (watch >= out) return 0;
  return Math.ceil(Math.min(1, (watch - on) / LAMPS.fade, (out - watch) / LAMPS.fade) * LEVELS);
}
/** Does a piece of wall carry a torch in times of peace? */
export const hasTorch = (x: number, y: number): boolean => hash01(x, y, 6131) < LAMPS.walls;
