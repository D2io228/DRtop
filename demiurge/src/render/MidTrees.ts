import { CHUNK, NP_MID, STAGE } from '../engine/config';
import type { World } from '../world/World';
import type { TreeImage } from './art/Easel';
import { TREE_SLOTS, TREE_VARIANTS, TreeArt } from './art/trees';
import { blendPixel } from './Palette';
import { slotOf, spotX, spotY, variantAt } from './TreeSpot';

const cache = new Map<number, TreeImage>();

function midTree(species: number, slot: number, variant: number): TreeImage {
  const key = (species * TREE_SLOTS + slot) * TREE_VARIANTS + variant;
  let image = cache.get(key);
  if (!image) {
    image = new TreeArt(species, slot, variant, NP_MID / 8).pose(0);
    cache.set(key, image);
  }
  return image;
}

/** Bakes the trees of a chunk, and those leaning in from its neighbors, into a mid-tier image. */
export function paintMidTrees(world: World, pixels: Uint32Array, side: number, cx: number, cy: number): void {
  const x0 = Math.max(0, cx * CHUNK - 2);
  const y0 = Math.max(0, cy * CHUNK - 1);
  const x1 = Math.min(world.w, (cx + 1) * CHUNK + 2);
  const y1 = Math.min(world.h, (cy + 1) * CHUNK + 3);
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = y * world.w + x;
      if (world.treeStage[i] === STAGE.none) continue;
      const tree = midTree(world.treeSpecies[i], slotOf(world, i), variantAt(x, y));
      const left = (x - cx * CHUNK) * NP_MID + (spotX(x, y) >> 1) - tree.ax;
      const top = (y - cy * CHUNK) * NP_MID + (spotY(x, y) >> 1) - tree.ay;
      for (let ty = Math.max(0, -top); ty < tree.h && top + ty < side; ty++) {
        for (let tx = Math.max(0, -left); tx < tree.w && left + tx < side; tx++) {
          const pixel = tree.pixels[ty * tree.w + tx];
          if (pixel === 0) continue;
          const at = (top + ty) * side + left + tx;
          pixels[at] = blendPixel(pixel, pixels[at]);
        }
      }
    }
  }
}
