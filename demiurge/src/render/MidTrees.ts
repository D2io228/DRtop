import { BIOMES, CHUNK, NP_MID, STAGE, TREES } from '../engine/config';
import type { Building } from '../world/Building';
import type { World } from '../world/World';
import { CROWN, RIPE, TREE_SLOTS, TREE_VARIANTS, TreeArt } from './art/trees';
import { type CodeImage, lay, smallCode } from './CodeImage';
import { type BARED, frostCode, ink, type InkId, LIES, stepCode } from './Codes';
import { shedsAt } from './Foliage';
import { smallPicture } from './Masonry';
import { ramp, SNOW } from './Palette';
import { slotOf, spotX, spotY, variantAt } from './TreeSpot';

/** Rows below the chunk whose buildings can still reach into it. */
const ROOFS = 8;

const cache = new Map<number, CodeImage>();

/** What a tree stands on in winter, when one can see through its crown. */
type Ground = (typeof BARED)[number] & ('floor' | 'grass');
const GROUNDS = BIOMES.map(({ material, key }): Ground => (material === 'forest' || key === 'swamp' ? 'floor' : 'grass'));

/** The ink of the crowns of a species: trees that shed their leaves have one for each variant. */
export const crownInk = (species: number, variant: number, falling: boolean): number =>
  ink(falling ? (`${TREES[species].leaf}:${variant}` as InkId) : TREES[species].leaf);

/** `ground` = what is seen through the crown in winter; null for a tree that keeps its leaves. */
function midTree(species: number, slot: number, variant: number, ground: Ground | null): CodeImage {
  const key = ((species * TREE_SLOTS + slot) * TREE_VARIANTS + variant) * 3 + (ground === null ? 0 : ground === 'floor' ? 1 : 2);
  let image = cache.get(key);
  if (!image) cache.set(key, (image = ground && slot <= STAGE.old ? falling(species, slot, variant, ground) : steady(species, slot, variant)));
  return image;
}

/** A tree that looks the same all year, until snow falls on it. */
function steady(species: number, slot: number, variant: number): CodeImage {
  const { w, h, ax, ay, pixels } = new TreeArt(species, slot, variant, NP_MID / 8).pose(0);
  // Snow lies where the near tier has it, in the same colors.
  const snowy = new TreeArt(species, slot, variant, NP_MID / 8, CROWN.snowy).pose(0).pixels;
  const leaf = ramp(TREES[species].leaf).pixels;
  const crown = crownInk(species, variant, false);
  const codes = Uint16Array.from(pixels, (pixel, k) => {
    if (pixel >>> 24 === 255 && SNOW.pixels.includes(snowy[k])) return frostCode(pixel, snowy[k]) | LIES.top;
    const step = slot <= STAGE.old || slot === RIPE ? leaf.indexOf(pixel) : -1;
    return step < 0 ? smallCode(pixel, false) : stepCode(crown, step) | LIES.never;
  });
  return { w, h, ax, ay, codes };
}

/** One that sheds its leaves: what they hide is known from the bare tree of the near tier, four of its pixels to one here. */
function falling(species: number, slot: number, variant: number, ground: Ground): CodeImage {
  const { w, h, ax, ay, pixels } = new TreeArt(species, slot, variant, NP_MID / 8).pose(0);
  const bare = new TreeArt(species, slot, variant, 1, CROWN.bare).pose(0);
  const leaf = ramp(TREES[species].leaf).pixels;
  const bark = ramp(TREES[species].bark).pixels;
  const crown = `${TREES[species].leaf}:${variant}`;
  const [limb, twig, gap] = ['limb', 'twig', ground].map((what) => ink(`${what}:${crown}` as InkId));
  const codes = Uint16Array.from(pixels, (pixel, k) => {
    const step = leaf.indexOf(pixel);
    if (step < 0) return smallCode(pixel, false);
    let limbs = 0;
    let twigs = 0;
    for (let n = 0; n < 4; n++) {
      const x = bare.ax + ((k % w) - ax) * 2 + (n & 1);
      const y = bare.ay + (Math.floor(k / w) - ay) * 2 - (n >> 1);
      const under = x < 0 || y < 0 || x >= bare.w || y >= bare.h ? 0 : bare.pixels[y * bare.w + x];
      if (under >>> 24 !== 255) continue;
      if (bark.indexOf(under) > 0) limbs++;
      else twigs++;
    }
    return stepCode(limbs > 1 ? limb : twigs > 1 ? twig : gap, step) | LIES.top;
  });
  return { w, h, ax, ay, codes };
}

/** Bakes the trees and buildings of a chunk, and those leaning in from its neighbors, into a mid-tier image. */
export function paintMidTrees(world: World, codes: Uint16Array, side: number, cx: number, cy: number): void {
  const trees = (cy + 1) * CHUNK + 3;
  const x0 = Math.max(0, cx * CHUNK - 3);
  const y0 = Math.max(0, cy * CHUNK - 1);
  const x1 = Math.min(world.w, (cx + 1) * CHUNK + 2);
  const y1 = Math.min(world.h, (cy + 1) * CHUNK + ROOFS);
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = y * world.w + x;
      if (world.building[i] !== 0) {
        const b = world.buildings[world.building[i]];
        // Drawn once, with the south-west corner of its plot.
        if (b && b.x === x && b.y + b.h - 1 === y) paintBuilding(b, codes, side, cx, cy);
      }
      if (world.treeStage[i] === STAGE.none || y >= trees) continue;
      const tree = midTree(world.treeSpecies[i], slotOf(world, i), variantAt(x, y), shedsAt(world, i, x, y) ? GROUNDS[world.biome[i]] : null);
      const left = (x - cx * CHUNK) * NP_MID + (spotX(x, y) >> 1) - tree.ax;
      const top = (y - cy * CHUNK) * NP_MID + (spotY(x, y) >> 1) - tree.ay;
      lay(tree, codes, side, left, top);
    }
  }
}

function paintBuilding(b: Building, codes: Uint16Array, side: number, cx: number, cy: number): void {
  const picture = smallPicture(b);
  lay(picture, codes, side, (b.x - cx * CHUNK) * NP_MID - picture.ax, (b.y + b.h - cy * CHUNK) * NP_MID - picture.ay);
}
