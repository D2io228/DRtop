import { BIOME, CANALS, DITCH, LORE, ROAD, STAGE, WATER } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { radiusOf, type City } from '../civ/City';
import { passable } from '../sim/Ground';
import { Heap } from '../world/Heap';
import { DX, DY, type World } from '../world/World';

/** A ditch from a river to the fields, or from a bog to the next water. */
export interface Canal {
  readonly city: number;
  readonly kind: 'canal' | 'drain';
  readonly planned: number;
  /** The water it hangs on: a tile of a river or a lake, for a drain any water. */
  source: number;
  /** From that water on to the fields, or to the bog. */
  readonly tiles: number[];
  /** Tick on which the water was let in, -1 = still being dug. */
  opened: number;
  /** Does it carry water now, and since when it does or does not. */
  runs: boolean;
  since: number;
  /** How often the river has failed it. */
  failed: number;
  /** Tiles of fields that drink from it, or of bog that it has dried. */
  serves: number;
}

const { look } = CANALS;
const SIDE = look * 2 + 1;
const cost = new Float32Array(SIDE * SIDE);
/** The highest ground on the way so far. */
const crest = new Float32Array(SIDE * SIDE);
const from = new Int16Array(SIDE * SIDE);
const heap = new Heap(SIDE * SIDE * 9);

/** Fresh water that stands or runs all year. */
export const isFresh = (world: World, i: number): boolean => world.water[i] === WATER.river || world.water[i] === WATER.lake;

/** Ground too wet to plow or to live on. */
export const isBog = (world: World, i: number): boolean => world.biome[i] === BIOME.swamp || world.bog[i] > CANALS.wet;

/** Can a ditch be dug here? Not through houses, fields and the land of others. */
function digs(world: World, c: City, i: number, land: number): boolean {
  return world.water[i] === WATER.none && world.building[i] === 0 && world.field[i] === 0 && world.lava[i] === 0 && world.ice[i] === 0
    && world.landmass[i] === land && (world.owner[i] === c.id || world.owner[i] === 0) && passable(world, i, false);
}

/** How much a field lacks water in the years to come, 0..1. */
const thirstOf = (world: World, i: number): number => CANALS.thirst - Math.min(1, world.moisture[i]) + (world.dry[i] / 255) * CANALS.drought;

/**
 * The cheapest way from any of the starts to water that suits. A canal needs ground that is nowhere much higher than the
 * water it comes from, a drain has to end below the place it begins at. Returns its tiles, the one at the water first.
 */
function wayTo(s: Sim, c: City, starts: readonly number[], kind: Canal['kind']): { source: number; tiles: number[] } | null {
  const { world } = s;
  const { w, height } = world;
  const [x0, y0] = [Math.floor(c.x) - look, Math.floor(c.y) - look];
  const land = world.landmass[world.at(c.x, c.y)];
  const deep = CANALS.cut + CANALS.lifts * c.ages[LORE.farming];
  cost.fill(Infinity);
  heap.clear();
  const cell = (i: number): number => ((i / w) | 0) * SIDE - y0 * SIDE + (i % w) - x0;
  for (const i of starts) {
    const at = cell(i);
    if (!digs(world, c, i, land) || cost[at] === 0) continue;
    cost[at] = 0;
    crest[at] = height[i];
    from[at] = -1;
    heap.push(0, i);
  }
  while (heap.size > 0) {
    const i = heap.pop();
    const at = cell(i);
    if (heap.key > cost[at] + 1e-4) continue;
    if (heap.key > CANALS.longest * 3) break;
    const x = i % w;
    const y = (i / w) | 0;
    for (let d = 0; d < 8; d += 2) {
      const [nx, ny] = [x + DX[d], y + DY[d]];
      if (nx <= x0 || ny <= y0 || nx >= x0 + SIDE - 1 || ny >= y0 + SIDE - 1 || !world.inside(nx, ny)) continue;
      const j = ny * w + nx;
      if (world.water[j] !== WATER.none) {
        if (kind === 'canal' ? !isFresh(world, j) || height[j] + deep < crest[at] : height[j] > height[startOf(at, i, w)] + 0.0005) continue;
        const tiles = [i];
        for (let k = at, t = i; from[k] >= 0; k = cell(t)) tiles.push((t += DX[from[k]] + DY[from[k]] * w));
        return tiles.length > CANALS.longest ? null : { source: j, tiles };
      }
      const to = cell(j);
      if (!digs(world, c, j, land)) continue;
      const stage = world.treeStage[j];
      const next = cost[at] + 1 + Math.max(0, height[j] - height[i]) * CANALS.climb + (world.road[j] !== ROAD.none ? CANALS.road : 0)
        + (stage !== STAGE.none ? CANALS.wood : 0) + (world.ditch[j] !== DITCH.none ? 2 : 0);
      if (next >= cost[to]) continue;
      cost[to] = next;
      crest[to] = Math.max(crest[at], height[j]);
      // The way back to where it came from.
      from[to] = d ^ 4;
      heap.push(next, j);
    }
  }
  return null;
}

/** Where a way began that has come to a cell. */
function startOf(cell: number, tile: number, w: number): number {
  let [k, i] = [cell, tile];
  while (from[k] >= 0) {
    const d = from[k];
    i += DX[d] + DY[d] * w;
    k += DX[d] + DY[d] * SIDE;
  }
  return i;
}

/** Tiles beside thirsty fields from which a canal reaches most of them. */
function rimOf(world: World, c: City, tiles: readonly number[], share: number): number[] {
  const land = world.landmass[world.at(c.x, c.y)];
  const rim = new Set<number>();
  for (const i of tiles) for (let d = 0; d < 8; d += 2) {
    const [x, y] = [(i % world.w) + DX[d], ((i / world.w) | 0) + DY[d]];
    if (world.inside(x, y) && digs(world, c, y * world.w + x, land)) rim.add(y * world.w + x);
  }
  const reach = [...rim].map((i) => tiles.filter((j) => Math.abs((i % world.w) - (j % world.w)) <= CANALS.waters
    && Math.abs(((i / world.w) | 0) - ((j / world.w) | 0)) <= CANALS.waters).length);
  const least = Math.max(...reach, 0) * share;
  return [...rim].filter((_, k) => reach[k] >= least);
}

const inView = (world: World, c: City, i: number): boolean =>
  Math.abs((i % world.w) - Math.floor(c.x)) < look - 1 && Math.abs(((i / world.w) | 0) - Math.floor(c.y)) < look - 1;

/** Fields of a town that lack water and have no ditch yet. */
export function thirsty(s: Sim, c: City): number[] {
  const { world } = s;
  const list: number[] = [];
  for (const b of c.buildings) for (const i of b.land) if (world.watered[i] === 0 && thirstOf(world, i) > 0 && inView(world, c, i)) list.push(i);
  return list;
}

/** Bog in the land around a town. */
export function bogsOf(s: Sim, c: City): number[] {
  const { world } = s;
  const r = Math.min(look - 2, Math.ceil(radiusOf(c)));
  const list: number[] = [];
  for (let y = Math.floor(c.y) - r; y <= c.y + r; y++) for (let x = Math.floor(c.x) - r; x <= c.x + r; x++) {
    if (!world.inside(x, y)) continue;
    const i = y * world.w + x;
    if (world.owner[i] === c.id && world.water[i] === WATER.none && isBog(world, i)) list.push(i);
  }
  return list;
}

/** The tile of a list that lies closest to the middle of all of them. */
function heartOf({ w }: World, tiles: readonly number[]): number {
  let [mx, my] = [0, 0];
  for (const i of tiles) {
    mx += (i % w) / tiles.length;
    my += ((i / w) | 0) / tiles.length;
  }
  let [best, least] = [tiles[0], Infinity];
  for (const i of tiles) {
    const d = Math.hypot((i % w) - mx, ((i / w) | 0) - my);
    if (d < least) [best, least] = [i, d];
  }
  return best;
}

/** What a town would dig next, or null. */
export function planCanal(s: Sim, c: City): Canal | null {
  const { world } = s;
  const own = s.waterworks.of(c.id);
  if (own.length >= CANALS.most || own.some(({ opened }) => opened < 0)) return null;
  const fields = thirsty(s, c);
  if (fields.length >= CANALS.fields) {
    const way = wayTo(s, c, rimOf(world, c, fields, CANALS.heart), 'canal') ?? wayTo(s, c, rimOf(world, c, fields, 0), 'canal');
    if (way) return { city: c.id, kind: 'canal', planned: s.tick, ...way, opened: -1, runs: false, since: s.tick, failed: 0, serves: 0 };
  }
  const bogs = bogsOf(s, c);
  if (bogs.length < CANALS.bog) return null;
  const way = wayTo(s, c, [heartOf(world, bogs)], 'drain');
  return way && way.tiles.length >= CANALS.least ? { city: c.id, kind: 'drain', planned: s.tick, ...way, opened: -1, runs: false, since: s.tick, failed: 0, serves: bogs.length } : null;
}
