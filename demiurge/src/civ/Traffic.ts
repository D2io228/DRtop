import { GOOD, LORE, ROAD, ROADS, STAGE, WATER } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { clearTree, isTall, uproot } from '../sim/Trees';
import type { World } from '../world/World';
import { radiusOf, take, type City } from './City';

const { up, down, keep, slices } = ROADS;
const FULL = 65535;

/**
 * Desire paths. Every footstep leaves a trace that weathers with time; where many people walk, the
 * grass gives way to a path, the path to a road, and towns pave their busiest roads.
 */
export class Traffic implements System {
  readonly id = 'traffic';
  readonly every = 1;
  /** Tiles of every level, for `stats` and the tests. */
  readonly tiles = new Int32Array(ROAD.stone + 1);

  init(s: Sim): void {
    this.tiles.fill(0);
    const { road } = s.world;
    for (let i = 0; i < road.length; i++) this.tiles[road[i]]++;
  }

  /** Somebody sets foot on a tile. */
  tread(s: Sim, i: number, trace: number): void {
    const { world } = s;
    if (world.crop[i] !== 0 || world.water[i] === WATER.ocean || world.water[i] === WATER.lake) return;
    const sum = world.traffic[i] + trace;
    world.traffic[i] = sum > FULL ? FULL : sum;
    if (world.grass[i] === 0) return;
    const level = world.grassLevel(i);
    world.grass[i] = Math.max(0, world.grass[i] - ROADS.trample);
    if (world.grassLevel(i) !== level) world.touchGrass(i);
  }

  tick(s: Sim): void {
    const { world } = s;
    const { traffic, road, size } = world;
    for (let i = s.tick % slices; i < size; i += slices) {
      if (traffic[i] === 0 && road[i] === ROAD.none) continue;
      traffic[i] = traffic[i] * keep;
      const now = road[i];
      let next = now;
      if (now < ROAD.stone && traffic[i] >= up[now + 1] && (now > ROAD.none || this.spans(world, i))) next = now + 1;
      else if (now > ROAD.none && traffic[i] < down[now]) next = now - 1;
      if (next !== now && (next !== ROAD.stone || now > next || this.pave(s, i))) this.lay(s, i, next);
    }
  }

  /** Changes the level of a tile. What grew there gives way. */
  lay(s: Sim, i: number, level: number): void {
    const { world } = s;
    this.tiles[world.road[i]]--;
    this.tiles[level]++;
    world.road[i] = level;
    world.touchGrass(i);
    if (level === ROAD.none) return;
    world.grass[i] = 0;
    const stage = world.treeStage[i];
    if (stage === STAGE.none) return;
    if (level >= ROAD.road && isTall(world, i)) uproot(s, i, (i % world.w) + 0.5, ((i / world.w) | 0) + 0.5, i & 1 ? 1 : -1);
    if (stage === STAGE.sapling || level >= ROAD.road) clearTree(world, i);
  }

  /** One crossing is enough: no river tile turns into a ford close to another one. */
  private spans(world: World, i: number): boolean {
    if (world.water[i] !== WATER.river) return true;
    const x = i % world.w;
    const y = (i / world.w) | 0;
    const { apart } = ROADS;
    for (let dy = -apart; dy <= apart; dy++) {
      for (let dx = -apart; dx <= apart; dx++) {
        const j = world.at(x + dx, y + dy);
        if (j >= 0 && world.water[j] === WATER.river && world.road[j] !== ROAD.none) return false;
      }
    }
    return true;
  }

  /** A town spends stone on its busiest ways. */
  private pave(s: Sim, i: number): boolean {
    const { w } = s.world;
    const x = (i % w) + 0.5;
    const y = ((i / w) | 0) + 0.5;
    let payer: City | null = null;
    for (const c of s.cities.list) {
      const reach = radiusOf(c);
      if (c.rank < ROADS.paver || c.ages[LORE.building] < ROADS.era || c.stock[GOOD.stone] < ROADS.spare || (c.x - x) ** 2 + (c.y - y) ** 2 > reach * reach) continue;
      if (!payer || c.stock[GOOD.stone] > payer.stock[GOOD.stone]) payer = c;
    }
    if (!payer) return false;
    take(payer, GOOD.stone, ROADS.stone);
    s.effects.burst('dust', x, y, 0.5);
    return true;
  }
}

/** Nothing is left of the traces on a tile: the ground has moved, or a house stands there now. */
export function wipeTraces(s: Sim, i: number): void {
  const { world } = s;
  world.traffic[i] = 0;
  if (world.road[i] !== ROAD.none) s.traffic.lay(s, i, ROAD.none);
}

/** How inviting a tile looks to a walker, 0..1.3: worn ground promises an easy way. */
export function invites(world: World, i: number): number {
  // Nobody likes wet feet: a bridge draws walkers from both banks.
  if (world.water[i] === WATER.river) return world.road[i] === ROAD.none ? 0 : 1.4;
  return world.road[i] * 0.3 + Math.min(1, world.traffic[i] / up[ROAD.path]) * 0.4;
}

/** People that set foot on a tile in a year, about. */
export const yearly = (world: World, i: number): number => (world.traffic[i] * (1 - keep) * 4) / ROADS.step;
