import { BIOMES, BUILDING, FIRST_RACE, RACES, SETTLE, STAGE, secondsToTicks, WATER } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { HIGH_TIDE } from '../planet/Hydrosphere';
import { passable } from '../sim/Ground';
import { DEFS, MATURITY, WALK } from '../sim/Kinds';
import { goToward, idle } from '../sim/Travel';
import type { World } from '../world/World';
import { honorBody } from '../folk/Deeds';
import { bountyOf } from './Fields';

/** Which biomes each race calls home. */
const HOME = Uint8Array.from({ length: RACES.length * BIOMES.length }, (_, k) => {
  const habitat: readonly string[] = DEFS[FIRST_RACE + ((k / BIOMES.length) | 0)].habitat;
  return habitat.includes(BIOMES[k % BIOMES.length].key) ? 1 : 0;
});
/** Offsets of the tiles looked at around a place, in rings. */
const LOOK: Array<readonly [number, number]> = [[0, 0]];
for (const [r, n] of [[3, 8], [6, 12], [10, 16]]) {
  for (let k = 0; k < n; k++) LOOK.push([Math.round(Math.cos((k * 2 * Math.PI) / n) * r), Math.round(Math.sin((k * 2 * Math.PI) / n) * r)]);
}
/** Water farther away than this does not help. */
const THIRST = 14;

/** How good a place is for a settlement of a race, 0..1: soil and the summers above it, fresh water, wood, room and familiar land. */
export function worthOf(world: World, race: number, x: number, y: number): number {
  const at = world.at(x, y);
  if (at < 0 || !passable(world, at, false)) return 0;
  const land = world.landmass[at];
  let fertile = 0;
  let room = 0;
  let wood = 0;
  let home = 0;
  let ore = 0;
  for (const [dx, dy] of LOOK) {
    const i = world.at(x + dx, y + dy);
    if (i < 0 || world.landmass[i] !== land || world.height[i] < HIGH_TIDE) continue;
    room++;
    fertile += world.fertility[i];
    home += HOME[race * BIOMES.length + world.biome[i]];
    if (world.treeStage[i] !== STAGE.none) wood++;
    if (world.resource[i] !== 0) ore++;
  }
  const n = LOOK.length;
  const water = Math.max(0, 1 - world.riverDistance[at] / THIRST);
  const open = room / n;
  if (open < 0.55) return 0;
  const soil = (fertile / room) * (1 - SETTLE.air * (1 - bountyOf(world.temperature[at])));
  const woods = Math.min(1, (wood / n) * 4);
  // A clearing is better than a thicket.
  const thicket = Math.max(0, wood / n - 0.5) * 0.4;
  return Math.max(0, Math.min(1, (soil * 0.8 + water * 0.22 + woods * 0.18 + Math.min(1, ore / 3) * 0.08 + (home / room) * 0.3) * open - 0.12 - thicket));
}

/** A free, level spot for the first fire, as good as can be found around a point. Null if there is none. */
export function findSite(s: Sim, race: number, x: number, y: number, reach: number): { x: number; y: number; worth: number } | null {
  const { world, rng } = s;
  const from = world.at(x, y);
  if (from < 0) return null;
  let best: { x: number; y: number; worth: number } | null = null;
  for (let n = 0; n < SETTLE.tries; n++) {
    const angle = rng.range(0, Math.PI * 2);
    const away = reach * Math.sqrt(rng.float());
    const tx = Math.floor(x + Math.cos(angle) * away);
    const ty = Math.floor(y + Math.sin(angle) * away);
    if (!world.inside(tx, ty) || world.landmass[ty * world.w + tx] !== world.landmass[from]) continue;
    if (world.water[ty * world.w + tx] !== WATER.none || s.cities.tooClose(tx, ty, SETTLE.apart) || !s.buildings.fits(world, BUILDING.hearth, tx, ty)) continue;
    // Nobody walks past a good place to a slightly better one.
    const worth = worthOf(world, race, tx + 1, ty + 1);
    const appeal = worth - (away / reach) * 0.12;
    if (worth <= 0 || (best && appeal <= best.worth)) continue;
    best = { x: tx, y: ty, worth: appeal };
  }
  return best;
}

/** People without a home look for one: with their own kind nearby, or they light a fire themselves. */
export function settle(s: Sim, i: number): void {
  const { pool } = s.animals;
  if (!idle(s, i)) return;
  const race = pool.species[i] - FIRST_RACE;
  const near = s.cities.nearest(race, pool.x[i], pool.y[i], SETTLE.join);
  if (near) return s.cities.join(s, i, near);
  if (pool.age[i] < MATURITY[pool.species[i]]) return;
  const site = findSite(s, race, pool.x[i], pool.y[i], SETTLE.reach);
  if (site) {
    const city = s.cities.found(s, race, site.x + 1, site.y + 1, null, s.folk.of(s, i).culture);
    honorBody(s, i, 'settler', city.name);
    return s.cities.join(s, i, city);
  }
  // Nothing here: on to other lands.
  goToward(s, i, s.rng.range(-1, 1), s.rng.range(-1, 1), SETTLE.reach, WALK[pool.species[i]], 20);
}

/** People look around a little before they settle. */
export const RESTLESS = secondsToTicks(SETTLE.after);
