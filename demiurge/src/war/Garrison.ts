import { BUILDING, SIEGE } from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { City } from '../civ/City';
import { radiusOf } from '../civ/City';
import { within } from '../civ/Ring';
import { passable } from '../sim/Ground';
import { STAND, type Building } from '../world/Building';
import type { World } from '../world/World';
import type { Army } from './Army';
import { footing, trail, type Scout } from './Scout';
import type { Siege } from './Siege';

/** Most places along the wall that are looked for. */
const NESTS = 40;

/** Tiles from a point to the wall of a city, or to its last houses if it has none. */
export function apart(world: World, c: City, x: number, y: number): number {
  if (!c.ring || c.walls.length === 0) return Math.hypot(c.x - x, c.y - y) - radiusOf(c);
  let least = Infinity;
  for (const i of c.ring.tiles) least = Math.min(least, ((i % world.w) + 0.5 - x) ** 2 + (((i / world.w) | 0) + 0.5 - y) ** 2);
  return Math.sqrt(least);
}

/** A way from the plaza out of the city. Empty = nothing is in the way; null = the wall is closed. */
export function wayOut({ world }: Sim, scout: Scout, c: City): number[] | null {
  const { ring } = c;
  if (!ring || c.walls.length === 0) return [];
  return scout.way(world, footing(world, c.x, c.y), c.x, c.y, (x, y) => !within(ring, x, y));
}

/** Tiles beside pieces of a wall, with the number of the piece. */
function sills(world: World, pieces: readonly Building[]): Map<number, number> {
  const tiles = new Map<number, number>();
  for (const b of pieces) {
    const i = b.y * world.w + b.x;
    for (const j of [i - world.w, i + 1, i + world.w, i - 1]) if (!tiles.has(j)) tiles.set(j, b.id);
  }
  return tiles;
}

/** The gate that is reached first from outside, or any piece of the wall, and the way there. */
export function wayTo({ world }: Sim, scout: Scout, c: City, x: number, y: number): { readonly tiles: number[]; readonly goal: Building } | null {
  const start = footing(world, x, y);
  const whole = c.walls.filter((b) => b.stand === STAND.whole);
  for (const pieces of [whole.filter((b) => b.type === BUILDING.gate), whole]) {
    if (pieces.length === 0) continue;
    const beside = sills(world, pieces);
    const tiles = scout.way(world, start, c.x, c.y, (tx, ty) => beside.has(ty * world.w + tx));
    const goal = tiles && world.buildings[beside.get(tiles[tiles.length - 1]) ?? 0];
    if (tiles && goal) return { tiles, goal };
  }
  return null;
}

/** Those who defend a city gather behind the place that is in danger, with archers all along the wall. */
export function station(s: Sim, scout: Scout, siege: Siege, c: City, army: Army): void {
  const { world } = s;
  const { ring } = c;
  const plaza = footing(world, c.x, c.y);
  const goal = world.buildings[siege.goal];
  const beside = goal ? sills(world, [goal]) : null;
  const open = siege.goal === 0 || goal?.stand !== STAND.whole;
  const foe = s.armies.get(siege.army);
  const out = open && foe ? footing(world, foe.x, foe.y) : -1;
  const tiles = open
    ? scout.way(world, plaza, c.x, c.y, (x, y) => y * world.w + x === out)
    : scout.way(world, plaza, c.x, c.y, (x, y) => beside?.has(y * world.w + x) === true);
  const marks = tiles && trail(world, tiles);
  // From the plaza outward: the last mark that is still inside, and a few steps back.
  let n = 0;
  const inside = (x: number, y: number): boolean => (ring && c.walls.length > 0 ? within(ring, Math.floor(x), Math.floor(y)) : Math.hypot(x - c.x, y - c.y) < radiusOf(c) * 0.8);
  if (marks) while (n < marks.length / 2 - 1 && inside(marks[n * 2 + 2], marks[n * 2 + 3])) n++;
  const at = Math.max(0, n - SIEGE.behind);
  army.x = marks ? marks[at * 2] : c.x;
  army.y = marks ? marks[at * 2 + 1] : c.y + 1;
  const [tx, ty] = open && foe ? [foe.x, foe.y] : [siege.gx, siege.gy];
  const d = Math.max(0.5, Math.hypot(tx - army.x, ty - army.y));
  army.dx = (tx - army.x) / d;
  army.dy = (ty - army.y) / d;
  siege.nests = open || !ring ? [] : nestsAt(world, c, siege.gx, siege.gy);
}

/** Places behind the wall for archers, the nearest to a point first. */
function nestsAt(world: World, c: City, x: number, y: number): number[] {
  const { ring } = c;
  if (!ring) return [];
  const { w } = world;
  const taken = new Set(ring.tiles);
  const far = (i: number): number => ((i % w) + 0.5 - x) ** 2 + (((i / w) | 0) + 0.5 - y) ** 2;
  const spots: number[] = [];
  for (const i of [...ring.tiles].sort((a, b) => far(a) - far(b) || a - b)) {
    for (const j of [i - w, i + 1, i + w, i - 1]) {
      if (taken.has(j) || !within(ring, j % w, (j / w) | 0) || !passable(world, j, false)) continue;
      taken.add(j);
      spots.push((j % w) + 0.5, ((j / w) | 0) + 0.5);
    }
    if (spots.length >= NESTS * 2) break;
  }
  return spots;
}
