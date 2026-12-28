import { BIOMES, FIRM, ROCKS, STAGE, WATER } from '../engine/config';
import type { World } from '../world/World';

const BASE = Float32Array.from(BIOMES, ({ material }) => FIRM.ground[material]);

/**
 * What the ground bears, 0..1: rock most, wet silt least. Roots, frost and feet make it firmer, water softer.
 * Houses on soft ground shake harder in a quake.
 */
export function firmnessAt(world: World, i: number): number {
  if (world.water[i] !== WATER.none) return 0;
  const { [world.biome[i]]: base } = BASE;
  const { bears } = ROCKS[world.rock[i]];
  const frozen = world.temperature[i] < FIRM.frost.below;
  const wet = (world.soak[i] / 255) * FIRM.wet * (frozen ? FIRM.frost.wet : 1);
  const wood = world.treeStage[i] >= STAGE.sapling && world.treeStage[i] <= STAGE.old ? FIRM.roots : 0;
  return Math.max(0.03, Math.min(1, base * (0.55 + 0.4 * bears) - wet + wood + (frozen ? FIRM.frost.adds : 0) + (world.packed[i] / 255) * FIRM.packed));
}
