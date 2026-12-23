import { NATURE_POWERS, ROAD, STAGE, TREE, WATER, secondsToTicks } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { hash01 } from '../engine/Rng';
import type { World } from '../world/World';
import { speciesFor } from '../world/Woods';
import { setTree, treesAround } from './Trees';

/** Planted trees grow up within seconds; from then on they age like all others. */
export class Planting implements System {
  readonly id = 'planting';
  readonly every = 2;
  private readonly tiles: number[] = [];
  private readonly due: number[] = [];

  init(): void {
    this.tiles.length = this.due.length = 0;
  }

  tick(s: Sim): void {
    const { tiles, due } = this;
    for (let k = tiles.length - 1; k >= 0; k--) {
      if (s.tick < due[k]) continue;
      const i = tiles[k];
      tiles[k] = tiles[tiles.length - 1];
      due[k] = due[due.length - 1];
      tiles.length = due.length = tiles.length - 1;
      // Eaten, burnt or drowned in the meantime.
      if (s.world.treeStage[i] !== STAGE.sapling) continue;
      setTree(s.world, i, s.world.treeSpecies[i], STAGE.mature);
      s.effects.burst('leaves', (i % s.world.w) + 0.5, ((i / s.world.w) | 0) + 0.5, 0.7, 1);
    }
  }

  plant(s: Sim, i: number): void {
    const species = plantable(s.world, i);
    if (species === TREE.none) return;
    const [from, to] = NATURE_POWERS.sprout;
    setTree(s.world, i, species, STAGE.sapling);
    this.tiles.push(i);
    this.due.push(s.tick + secondsToTicks(s.rng.range(from, to)));
  }
}

/** Is there nothing on a tile that keeps a tree from standing there? */
export const isBare = (world: World, i: number): boolean =>
  world.water[i] === WATER.none && world.treeStage[i] === STAGE.none && world.fire[i] === 0 && world.building[i] === 0 && world.field[i] === 0 && world.road[i] === ROAD.none;

/** Species that would grow on a free tile, or none. */
export function plantable(world: World, i: number): number {
  if (!isBare(world, i)) return TREE.none;
  return speciesFor(world, i, hash01(i % world.w, (i / world.w) | 0, 823));
}

/**
 * Is this tile one of those that get a tree? The highest of a random field among its direct
 * neighbors: spread like blue noise, never in rows, and the same for the preview and the deed.
 */
export function isPlot(world: World, i: number): boolean {
  const x = i % world.w;
  const y = (i / world.w) | 0;
  const own = hash01(x, y, 827);
  // Two rounds: the peaks themselves, and gaps that no peak shades.
  if (own < 0.4) return false;
  for (let d = 0; d < 4; d++) {
    const nx = x + (d === 0 ? 1 : d === 1 ? -1 : 0);
    const ny = y + (d === 2 ? 1 : d === 3 ? -1 : 0);
    if (hash01(nx, ny, 827) > own) return false;
  }
  return treesAround(world, x, y) <= NATURE_POWERS.crowd;
}
