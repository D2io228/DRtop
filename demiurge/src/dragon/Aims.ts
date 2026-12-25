import { BUILDING, DRAGON, FIRST_RACE, GOOD, JOB, yearsToTicks } from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { City } from '../civ/City';
import { NONE, STATE } from '../sim/Creatures';
import { DEFS } from '../sim/Kinds';
import { STAND } from '../world/Building';
import { sumOf } from '../realm/Opinions';
import type { AimKey, Dragon } from './Dragon';

const { aims } = DRAGON;

export interface Aim {
  readonly city: City | null;
  /** Slot of an animal, or -1. */
  readonly prey: number;
  readonly reasons: Array<{ readonly key: AimKey; readonly points: number }>;
}

export const towersOf = (c: City): number => c.walls.filter((b) => b.type === BUILDING.tower && b.stand === STAND.whole).length;

/** What speaks for and against flying to a city, in points. `luck` is what it happens to feel like today. */
export function weighCity(d: Dragon, c: City, luck: number, now: number): Aim['reasons'] {
  const burnt = d.raids.findLast(({ city }) => city === c.id);
  const all: Aim['reasons'] = [
    { key: 'people', points: Math.sqrt(c.members.length) * aims.people },
    { key: 'gold', points: Math.sqrt(c.stock[GOOD.gold]) * aims.gold },
    { key: 'way', points: Math.hypot(c.x - d.lairX, c.y - d.lairY) * aims.way },
    { key: 'bows', points: c.jobs[JOB.soldier] * aims.bows },
    { key: 'towers', points: towersOf(c) * aims.towers },
    { key: 'wounds', points: (d.wounds.get(c.id) ?? 0) * 100 * aims.wounds },
    { key: 'ashes', points: burnt ? Math.max(0, 1 - (now - burnt.at) / yearsToTicks(aims.cools)) * aims.ashes : 0 },
    { key: 'luck', points: luck },
  ];
  return all.filter(({ points }) => Math.abs(points) >= 0.5);
}

/** A large animal near a point, or -1. Big ones make a better meal. */
export function preyNear(s: Sim, x: number, y: number, reach: number): number {
  const { pool } = s.animals;
  let best = NONE;
  let most = 0;
  for (let i = 0; i < pool.count; i++) {
    if (pool.alive[i] === 0 || pool.species[i] >= FIRST_RACE || pool.state[i] === STATE.dead || pool.state[i] === STATE.held || pool.state[i] === STATE.swim) continue;
    const far = Math.hypot(pool.x[i] - x, pool.y[i] - y);
    if (far > reach) continue;
    const worth = (DEFS[pool.species[i]].mass + 0.3) / (1 + far / 25);
    if (worth <= most) continue;
    most = worth;
    best = i;
  }
  return best;
}

/** Where a dragon flies next; null = nothing is worth getting up for. */
export function choose(s: Sim, d: Dragon): Aim | null {
  let best: Aim | null = null;
  let most: number = aims.least;
  for (const c of s.cities.list) {
    if (c.members.length === 0 || Math.hypot(c.x - d.lairX, c.y - d.lairY) > aims.far) continue;
    const reasons = weighCity(d, c, s.rng.range(0, aims.luck), s.tick);
    const points = sumOf(reasons);
    if (points <= most) continue;
    most = points;
    best = { city: c, prey: NONE, reasons };
  }
  const prey = preyNear(s, d.lairX, d.lairY, aims.far * 0.7);
  if (prey < 0) return best;
  const { pool } = s.animals;
  const reasons: Aim['reasons'] = [
    { key: 'hunger', points: d.hunger * aims.hunger },
    { key: 'way', points: Math.hypot(pool.x[prey] - d.lairX, pool.y[prey] - d.lairY) * aims.way },
  ];
  return sumOf(reasons) > most ? { city: null, prey, reasons } : best;
}
