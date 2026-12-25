import { FIELD, TICKS_PER_YEAR } from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { War } from '../realm/Wars';
import type { Battle } from './Battles';

/** A place where a battle was fought. What was left lying there shows it for years. */
export interface Battlefield {
  readonly id: number;
  readonly war: number;
  readonly x: number;
  readonly y: number;
  readonly tick: number;
  /** The city nearby that gave the battle its name. */
  readonly place: string;
  readonly winner: string;
  readonly loser: string;
  /** Colors of both kingdoms: they are on the shields and banners in the grass. */
  readonly colors: readonly [winner: number, loser: number];
  readonly people: number;
  readonly fallen: number;
  /** Tiles from the middle to the last broken spear. */
  readonly radius: number;
}

/** Notes where a battle has ended. The oldest places are forgotten first. */
export function commemorate(fields: Battlefield[], s: Sim, battle: Battle, war: War | null, side: 0 | 1): void {
  const people = battle.began[0] + battle.began[1];
  const colorOf = (n: number): number => war?.parties.find((p) => p.side === n)?.color ?? 0;
  fields.push({
    id: battle.id, war: battle.war, x: battle.x, y: battle.y, tick: s.tick, place: battle.place, winner: battle.names[side], loser: battle.names[1 - side],
    colors: [colorOf(side), colorOf(1 - side)], people, fallen: battle.fallen, radius: Math.min(FIELD.widest, FIELD.radius + Math.sqrt(people) * FIELD.spread),
  });
  if (fields.length > FIELD.most) fields.shift();
}

/** 0 on the day of the battle, 1 when nothing is left to see. */
export const ageOf = (field: Battlefield, tick: number): number => (tick - field.tick) / (FIELD.years * TICKS_PER_YEAR);

/** Grass has grown over the oldest ones. */
export function overgrow(fields: Battlefield[], tick: number): void {
  while (fields.length > 0 && ageOf(fields[0], tick) >= 1) fields.shift();
}

/** The latest battlefield that a place belongs to, or null. */
export function fieldAt(fields: readonly Battlefield[], x: number, y: number): Battlefield | null {
  for (let n = fields.length - 1; n >= 0; n--) if (Math.hypot(fields[n].x - x, fields[n].y - y) <= fields[n].radius) return fields[n];
  return null;
}
