import { BIOMES, FIRST_RACE, RACES, ROAD, SETTLE, SITES, STAGE, WATER, type SiteKey } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { bountyOf } from '../civ/Fields';
import { sumOf, type Reason } from '../realm/Opinions';
import { HIGH_TIDE } from '../planet/Hydrosphere';
import { passable } from '../sim/Ground';
import { DEFS } from '../sim/Kinds';
import type { World } from '../world/World';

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
/** Difference in height at which ground counts as a slope, and how far above the water a place is safe from floods. */
const STEEP = 0.05;
const SAFE = 0.045;

/** What speaks for a settlement of a race at a place, and what against it. Null = nobody can live there. */
export function weighSite(world: World, race: number, x: number, y: number, s: Sim | null = null): Array<Reason<SiteKey>> | null {
  const at = world.at(x, y);
  if (at < 0 || !passable(world, at, false)) return null;
  const land = world.landmass[at];
  const height = world.height[at];
  let [fertile, room, wood, home, ore, level, low, wet, worn] = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (const [dx, dy] of LOOK) {
    const i = world.at(x + dx, y + dy);
    if (i < 0) continue;
    if (world.water[i] !== WATER.none) wet++;
    if (world.landmass[i] !== land || world.height[i] < HIGH_TIDE) continue;
    room++;
    fertile += world.fertility[i];
    home += HOME[race * BIOMES.length + world.biome[i]];
    if (world.treeStage[i] !== STAGE.none) wood++;
    if (world.resource[i] !== 0) ore++;
    if (world.road[i] !== ROAD.none) worn++;
    if (Math.abs(world.height[i] - height) < STEEP) level++;
    if (world.height[i] < height - STEEP) low++;
  }
  const n = LOOK.length;
  const open = room / n;
  if (open < 0.55) return null;
  const water = Math.max(0, 1 - world.riverDistance[at] / THIRST);
  const soil = fertile / room;
  const air = -soil * SETTLE.air * (1 - bountyOf(world.temperature[at]));
  const woods = Math.min(1, (wood / n) * 4);
  const mine = Math.min(1, ore / 3);
  // Low ground beside a river is wet every few springs.
  const flood = water > 0.6 && height < HIGH_TIDE + SAFE ? (1 - (height - HIGH_TIDE) / SAFE) * water : 0;
  // A height with a view, or water at the back.
  const guard = Math.min(1, (low / n) * 1.6 + Math.min(0.5, (wet / n) * 1.5));
  const reasons: Array<Reason<SiteKey>> = [];
  const add = (key: SiteKey, points: number): void => {
    if (points !== 0) reasons.push({ key, points });
  };
  add('soil', soil * SITES.soil * open);
  add('air', air * SITES.soil * open);
  add('water', water * SITES.water * open);
  // A clearing is better than a thicket.
  add('wood', woods * SITES.wood * open - Math.max(0, wood / n - 0.5) * 0.4);
  add('ore', mine * SITES.ore * open);
  add('home', (home / room) * SITES.home * open);
  add('relief', (level / room) * SITES.relief);
  add('flood', flood * SITES.flood);
  add('guard', guard * SITES.guard);
  add('ways', Math.min(1, worn / 4 + (wet > 0 && water > 0.5 ? 0.6 : 0)) * SITES.ways);
  // Every people builds as its grandparents did: by a stream, among trees, against the rock, under an open sky.
  add('custom', [water, woods, Math.min(1, low / n + mine), Math.max(0, open - woods)][race] * SITES.custom);
  if (s) add('kin', kinNear(s, race, x, y) * SITES.kin);
  return reasons;
}

/** Friends within a day's walk, but not in each other's way: 0 or 1. */
function kinNear(s: Sim, race: number, x: number, y: number): number {
  const [from, to] = SITES.near;
  for (const c of s.cities.list) {
    if (c.race !== race) continue;
    const d = Math.hypot(c.x - x, c.y - y);
    if (d > from && d < to) return 1;
  }
  return 0;
}

/** How good a place is for a settlement of a race, 0..1. */
export function worthOf(world: World, race: number, x: number, y: number, s: Sim | null = null): number {
  const reasons = weighSite(world, race, x, y, s);
  return reasons ? Math.max(0, Math.min(1, sumOf(reasons) + SITES.base)) : 0;
}
