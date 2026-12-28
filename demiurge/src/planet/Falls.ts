import { SEA, WATER, WATERFALL } from '../engine/config';
import { downstream } from '../world/WorldGen';
import type { World } from '../world/World';

/** Height units by which a river falls at a tile; 0 = it just runs. */
export function fallAt(world: World, i: number): number {
  if (world.water[i] !== WATER.river) return 0;
  const next = downstream(world, i);
  if (next < 0) return 0;
  const drop = world.height[i] - Math.max(SEA, world.water[next] === WATER.river ? world.height[next] : world.level[next]);
  return drop >= WATERFALL.drop ? drop : 0;
}
