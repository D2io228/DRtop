import { STAGE, TREE } from '../engine/config';
import { hash2 } from '../engine/Rng';
import type { World } from '../world/World';
import { RIPE, TREE_VARIANTS } from './art/trees';

/** Where on its tile a tree stands, in native pixels from the tile's corner: never on a grid. */
export const spotX = (x: number, y: number): number => 2 + (hash2(x, y, 173) % 5);
export const spotY = (x: number, y: number): number => 3 + ((hash2(x, y, 173) >>> 8) % 4);
export const variantAt = (x: number, y: number): number => (hash2(x, y, 173) >>> 16) % TREE_VARIANTS;

/** Picture slot of the tree on tile i: its life stage, or a bush with ripe fruit. */
export function slotOf(world: World, i: number): number {
  const stage = world.treeStage[i];
  return world.berries[i] !== 0 && world.treeSpecies[i] === TREE.berry && (stage === STAGE.mature || stage === STAGE.old) ? RIPE : stage;
}
