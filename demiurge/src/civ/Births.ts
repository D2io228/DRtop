import { CITY, FATE, FIRST_RACE, RACES, yearsToTicks } from '../engine/config';
import type { Rng } from '../engine/Rng';
import type { Sim } from '../engine/Sim';
import { motherIn } from '../folk/Couples';
import { DEFS } from '../sim/Kinds';
import type { City } from './City';
import { blockersOf } from './Growth';

/** Skin from one parent, hair from the other, and now and then from a forgotten ancestor. */
function inherit(rng: Rng, race: number, a: number, b: number): number {
  const { skins, hairs } = RACES[race];
  const [one, two] = rng.chance(0.5) ? [a, b] : [b, a];
  const skin = rng.chance(CITY.ancestor) ? rng.int(0, skins.length - 1) : one % skins.length;
  const hair = rng.chance(CITY.ancestor) ? rng.int(0, hairs.length - 1) : Math.floor(two / skins.length) % hairs.length;
  return hair * skins.length + skin;
}

/** At most one child per decision: couples need a bed for it, food in store, and time. */
export function birth(s: Sim, c: City): void {
  const { rng, animals, ecology } = s;
  const { pool } = animals;
  const kind = c.race + FIRST_RACE;
  // Who comes first changes, so that not always the same ones have children.
  const from = c.members.length > 0 ? rng.int(0, c.members.length - 1) : 0;
  let mother = -1;
  c.couples = 0;
  for (let n = 0; n < c.members.length; n++) {
    const i = c.members[(from + n) % c.members.length];
    if (!motherIn(s, c, i)) continue;
    c.couples++;
    if (mother < 0 && s.tick >= pool.cooldown[i] && pool.hunger[i] <= CITY.starving) mother = i;
  }
  if (mother < 0 || blockersOf(c) !== 0) return;
  const world = Math.max(0, (ecology.people - CITY.worldFrom) / (CITY.worldMost - CITY.worldFrom));
  if (rng.float() < world) return;
  const luck = FATE.births[s.auras.at(s.world, pool.x[mother], pool.y[mother])];
  if (luck < 1 && rng.float() > luck) return;
  pool.cooldown[mother] = s.tick + yearsToTicks((DEFS[kind].cooldown * rng.range(0.85, 1.2)) / luck);
  const [hers, his] = [pool.handle(mother), pool.mate[mother]];
  const looks = inherit(rng, c.race, pool.variant[mother], pool.variant[pool.resolve(his)]);
  const child = animals.spawn(s, kind, pool.x[mother], pool.y[mother]);
  if (child < 0) return;
  // Spawning may have replaced the arrays; the pool itself stays.
  pool.age[child] = 0;
  pool.hunger[child] = 0.1;
  pool.mother[child] = hers;
  pool.father[child] = his;
  pool.variant[child] = looks;
  pool.city[child] = c.id;
  pool.home[child] = pool.home[mother];
  c.members.push(child);
  c.births++;
  ecology.births[kind]++;
  s.effects.burst('heart', pool.x[child], pool.y[child], 1, 1);
  s.effects.sound('cradle', pool.x[child], pool.y[child]);
}
