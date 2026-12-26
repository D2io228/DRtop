import { BUILDING, BUILDING_DEFS, HARBOR, ROAD, SAILING, TRADE, WATER } from '../engine/config';
import type { City } from '../civ/City';
import type { Sim } from '../engine/Sim';
import { passable } from '../sim/Ground';
import type { Building } from '../world/Building';
import type { World } from '../world/World';

/** Which way a pier runs out from the shore: -1 = to the north, 1 = to the south. */
export type Facing = -1 | 1;

const { w: WIDE, h: LONG } = BUILDING_DEFS[BUILDING.dock];

/** Tiles that can be reached from the foot of a pier before it counts as open land. */
const OPEN = 44;

/** The dry tile at the foot of a pier with this north-west corner. */
const footOf = (world: World, x: number, y: number, facing: Facing): number => (facing < 0 ? y + LONG : y - 1) * world.w + x + (WIDE >> 1);

const dry = (world: World, i: number): boolean => i >= 0 && i < world.size && world.landmass[i] > 0 && world.water[i] === WATER.none && passable(world, i, false);

/** Which way a dock on these tiles would run; 0 = there is no place for one. */
export function pierAt(world: World, x: number, y: number): Facing | 0 {
  let wet = 0;
  for (let ty = y; ty < y + LONG; ty++) {
    for (let tx = x; tx < x + WIDE; tx++) {
      const i = ty * world.w + tx;
      if (world.building[i] !== 0 || world.field[i] !== 0 || world.road[i] !== ROAD.none) return 0;
      if (world.water[i] !== WATER.none) wet++;
    }
  }
  if (wet < WIDE) return 0;
  // To the north if it can: then the hut does not hide the way in.
  if (dry(world, footOf(world, x, y, -1))) return -1;
  const head = (y + LONG) * world.w + x;
  return wet === WIDE * LONG && dry(world, footOf(world, x, y, 1)) && world.isDeep(head) && world.isDeep(head + 1) ? 1 : 0;
}

/** The free tile before a new dock. */
export function pierDoor(world: World, x: number, y: number): number {
  return footOf(world, x, y, pierAt(world, x, y) || -1);
}

/** Added to the variant of a dock: piers that run to the south look different. */
export const pierLook = (world: World, x: number, y: number): number => (pierAt(world, x, y) === 1 ? 8 : 0);

export const facingOf = (world: World, b: Building): Facing => (b.door < b.y * world.w ? 1 : -1);

/** Does a pier that starts at this dry tile and runs this way reach water with fish in it? */
function reaches({ water, fish, w, h }: World, i: number, facing: Facing): boolean {
  const step = facing * w;
  const row = Math.floor(i / w);
  if (row + facing * 3 < 0 || row + facing * 3 >= h || water[i] !== WATER.none || water[i + step] === WATER.none || water[i + step * 2] === WATER.none) return false;
  return Math.max(fish[i + step], fish[i + step * 2], fish[i + step * 3]) >= TRADE.fish.least;
}

/** What a dry tile is worth as the foot of a pier: 0 = nothing, 1 = for a rod, 2 = for boats. */
export function shoreAt(s: Sim, c: City, i: number): 0 | 1 | 2 {
  const { world } = s;
  const x = i % world.w;
  const y = (i / world.w) | 0;
  if (!reaches(world, i, -1) && !reaches(world, i, 1)) return 0;
  // Two docks need room between them for their boats.
  if (c.buildings.some((b) => b.type === BUILDING.dock && Math.abs(b.x + 1 - x) < HARBOR.apart && Math.abs(b.y + 1 - y) < HARBOR.apart)) return 0;
  let best: 0 | 1 | 2 = 0;
  for (const facing of [-1, 1] as const) {
    // A place where nothing fits any more would keep the whole city waiting for its dock.
    if (!reaches(world, i, facing) || !pierPlot(s, i, facing)) continue;
    // Piers to the south were not built before there were boats.
    if (facing < 0) best = 1;
    if (s.boats.ways.nearest(x + 0.5, y + 0.5 + facing * 3.5, HARBOR.gate - 2, SAILING.least) >= 0) return 2;
  }
  return best;
}

const found: number[] = [];

/** Is there a way from the foot of a pier to the rest of the land, and do other houses leave it room? */
function roomy(world: World, x: number, y: number, facing: Facing): boolean {
  for (let ty = y - 1; ty <= y + LONG; ty++) for (let tx = x - 1; tx <= x + WIDE; tx++) if (world.inside(tx, ty) && world.building[ty * world.w + tx] !== 0) return false;
  found.length = 0;
  found.push(footOf(world, x, y, facing));
  for (let n = 0; n < found.length; n++) {
    for (const step of [1, -1, world.w, -world.w]) {
      const j = found[n] + step;
      if (!passable(world, j, false) || found.includes(j)) continue;
      found.push(j);
      if (found.length >= OPEN) return true;
    }
  }
  return false;
}

/** Where a dock that begins at a shore tile, or right beside it, would stand. */
export function pierPlot(s: Sim, shore: number, only: Facing | 0 = 0): { x: number; y: number } | null {
  const { world } = s;
  const row = (shore / world.w) | 0;
  for (const facing of [-1, 1] as const) {
    if (only !== 0 && facing !== only) continue;
    const y = facing < 0 ? row - LONG : row + 1;
    for (const dx of [0, -1, 1]) {
      const x = (shore % world.w) - (WIDE >> 1) + dx;
      if (x < 1 || y < 1 || x + WIDE >= world.w || y + LONG >= world.h) continue;
      if (pierAt(world, x, y) === facing && roomy(world, x, y, facing)) return { x, y };
    }
  }
  return null;
}
