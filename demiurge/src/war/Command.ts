import { ARM, BATTLE, secondsToTicks } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { personName } from '../civ/Naming';
import { NONE, STATE } from '../sim/Creatures';
import type { Army } from './Army';
import type { Battle } from './Battles';
import { bestLeader, skillOf } from './Levy';
import { overThere } from './Voyage';

const SHOCK = secondsToTicks(BATTLE.shock);

/** When the general falls, the best of the others takes the banner. */
export function succession(s: Sim, army: Army): void {
  const { pool } = s.animals;
  const i = pool.resolve(army.general);
  if (i >= 0 && pool.army[i] === army.id && pool.post[i] === 1 && pool.state[i] !== STATE.dead) return;
  const band: number[] = [];
  for (let j = 0; j < pool.count; j++) if (pool.army[j] === army.id && pool.alive[j] === 1 && pool.post[j] !== 0) band.push(j);
  // From front to back, as they stand now.
  band.sort((a, b) => pool.post[a] - pool.post[b]);
  if (band.length === 0) return;
  band.unshift(...band.splice(bestLeader(s, band), 1));
  for (const [n, j] of band.entries()) pool.post[j] = n + 1;
  if (army.battle !== 0) {
    army.shaken = s.tick + SHOCK;
    s.events.emit('general.fell', 2, { war: army.war, army: army.id, kingdom: army.kingdom, name: army.name, general: army.generalName, person: army.generalId, next: personName(s, band[0]) }, army.x, army.y);
  }
  army.general = pool.handle(band[0]);
  army.generalName = personName(s, band[0]);
  army.generalId = pool.who[band[0]];
  army.skill = skillOf(s, band[0]);
}

/** Closes the gaps before a battle: blades in front, bows behind. */
export function closeRanks(s: Sim, army: Army): void {
  const { pool } = s.animals;
  const band: number[] = [];
  for (let i = 0; i < pool.count; i++) if (pool.army[i] === army.id && pool.alive[i] === 1 && pool.post[i] > 1) band.push(i);
  band.sort((a, b) => (pool.arm[a] & ARM.bow) - (pool.arm[b] & ARM.bow) || pool.post[a] - pool.post[b]);
  for (const [n, i] of band.entries()) pool.post[i] = n + 2;
  army.wide = Math.max(3, Math.min(BATTLE.widest, Math.ceil(Math.sqrt(band.length * BATTLE.broad))));
}

/** Everybody runs, away from the battle and toward home. Some never come back under this banner. */
export function scatter(s: Sim, army: Army, battle: Battle): void {
  const { rng } = s;
  const { pool } = s.animals;
  // On a foreign shore the only way home begins at the boats.
  const base = overThere(army) ? army.voyage?.lane.beach : s.cities.get(army.base);
  let [dx, dy] = [army.midX - battle.x, army.midY - battle.y];
  const d = Math.max(0.5, Math.hypot(dx, dy));
  const home = base ? Math.max(1, Math.hypot(base.x - army.midX, base.y - army.midY)) : 1;
  dx = dx / d + (base ? (base.x - army.midX) / home : 0) * 0.8;
  dy = dy / d + (base ? (base.y - army.midY) / home : 0) * 0.8;
  const length = Math.max(0.1, Math.hypot(dx, dy));
  army.battle = 0;
  army.speed = 0;
  army.dx = dx / length;
  army.dy = dy / length;
  for (let i = 0; i < pool.count; i++) {
    if (pool.army[i] !== army.id || pool.alive[i] === 0 || pool.post[i] === 0) continue;
    pool.target[i] = NONE;
    if (pool.post[i] > 1 && rng.float() < BATTLE.scattered) pool.post[i] = 0;
  }
  s.effects.sound('horn', army.midX, army.midY, 0.7, 0.75);
}
