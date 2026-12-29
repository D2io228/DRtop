import { AURA_KIND, isPerson, PLAGUES, SICKNESS, TICKS_PER_YEAR, TOWN, yearsToTicks } from '../engine/config';
import type { City } from '../civ/City';
import type { Sim } from '../engine/Sim';
import { STATE } from '../sim/Creatures';
import { proof } from './Illness';
import type { Plague } from './Plague';

const REACH = SICKNESS.reach;

/** Somebody has caught it. Returns false if they are ill already, have had it, or are under the protection of a god. */
export function infect(s: Sim, i: number, plague: Plague, by: number): boolean {
  const { pool } = s.animals;
  if (!isPerson(pool.species[i]) || pool.alive[i] === 0 || pool.state[i] === STATE.dead || pool.ill[i] !== 0) return false;
  const p = s.folk.of(s, i);
  if (proof(p, plague.id)) return false;
  const { rng } = s;
  if (s.auras.list.length > 0 && (s.auras.at(s.world, pool.x[i], pool.y[i]) & (1 << AURA_KIND.bless)) !== 0 && rng.float() < SICKNESS.shield) return false;
  const { hatch, lasts } = PLAGUES[plague.kind];
  const from = s.tick + yearsToTicks(rng.range(hatch[0], hatch[1]));
  // Two throws of the dice: most cases are neither light nor bad.
  p.ills = [...p.ills, { plague: plague.id, since: s.tick, by, luck: rng.float() + rng.float() - 1, from, until: from + yearsToTicks(rng.range(lasts[0], lasts[1])), end: -1 }];
  pool.ill[i] = plague.id;
  pool.coughs[i] = from;
  plague.caught++;
  const handle = pool.handle(i);
  if (!s.plagues.sick.includes(handle)) s.plagues.sick.push(handle);
  arrive(s, i, plague, by);
  return true;
}

/** The first case in a city: a new name on its way. */
function arrive(s: Sim, i: number, plague: Plague, by: number): void {
  const { pool } = s.animals;
  const c = s.cities.get(pool.city[i]);
  if (!c || plague.towns.some(({ city }) => city === c.id)) return;
  plague.towns.push({ city: c.id, name: c.name, since: s.tick, by, dead: 0 });
  if (plague.towns.length === 1) return;
  const from = s.folk.get(by);
  s.events.emit('plague.reached', 1, { plague: plague.id, name: plague.name, city: c.id, town: c.name, by, person: from?.name ?? '', race: from?.race ?? c.race }, c.x, c.y);
}

/** Goods change hands between two cities, and rats with them. Returns whether somebody has caught it. */
export function stow(s: Sim, i: number, home: City, other: City): boolean {
  if ((home.sick === 0) === (other.sick === 0) || s.rng.float() >= SICKNESS.bales) return false;
  const plague = s.plagues.get(home.sick > 0 ? home.plague : other.plague);
  if (!plague || plague.kind !== 0 || s.rng.float() >= vigor(plague, s.tick)) return false;
  if (other.sick > 0) return infect(s, i, plague, 0);
  return other.members.length > 0 && infect(s, other.members[s.rng.int(0, other.members.length - 1)], plague, s.animals.pool.who[i]);
}

/** How catching a sickness still is, 1..0: people learn to live with it. */
export function vigor(plague: Plague, tick: number): number {
  const [from, to] = SICKNESS.wanes;
  return Math.max(0, Math.min(1, 1 - ((tick - plague.since) / TICKS_PER_YEAR - from) / (to - from)));
}

/** Half a second near somebody who is ill: who stands next to them, or sleeps under the same roof? */
export function spread(s: Sim, i: number, plague: Plague): void {
  const { rng } = s;
  const { pool, hash } = s.animals;
  const def = PLAGUES[plague.kind];
  // Filthy streets carry it from house to house, clean water keeps it away.
  const force = vigor(plague, s.tick) * (1 + (TOWN.usual - (s.cities.get(pool.city[i])?.clean ?? TOWN.usual)) * TOWN.shield);
  const { [i]: roof } = pool.inside;
  const { [i]: who } = pool.who;
  if (roof !== 0) {
    if (def.indoors === 0) return;
    const c = s.cities.get(pool.city[i]);
    if (!c) return;
    for (let k = 0; k < c.members.length; k++) {
      const j = c.members[k];
      if (pool.inside[j] === roof && pool.ill[j] === 0 && rng.float() < def.indoors * force) infect(s, j, plague, who);
    }
    return;
  }
  const chance = def.catches[s.tick >= pool.coughs[i] ? 1 : 0] * force;
  if (chance === 0) return;
  const [px, py] = [pool.x[i], pool.y[i]];
  const x1 = hash.highX(px, REACH);
  const y1 = hash.highY(py, REACH);
  for (let cy = hash.low(py, REACH); cy <= y1; cy++) {
    const end = hash.start[cy * hash.cols + x1 + 1];
    for (let k = hash.start[cy * hash.cols + hash.low(px, REACH)]; k < end; k++) {
      if (!isPerson(hash.kind[k])) continue;
      const dx = hash.x[k] - px;
      const dy = hash.y[k] - py;
      if (dx * dx + dy * dy > REACH * REACH) continue;
      const j = hash.items[k];
      if (j !== i && pool.ill[j] === 0 && rng.float() < chance) infect(s, j, plague, who);
    }
  }
}
