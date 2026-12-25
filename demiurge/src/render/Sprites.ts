import { isPerson, SPECIES, STAGE, TREE, TREES } from '../engine/config';
import { bakeAscii, type PixelImage } from './ascii';
import { PUFF_SIZES, PUFF_VARIANTS, shapePuff } from './art/clouds';
import { FLAME_FRAMES, FLAME_SIZES, shapeFlame } from './art/flames';
import { BIRD_ROWS, BUTTERFLY_ROWS, CREATURE_ART } from './art/creatures';
import { bakeCreature, FRAMES, framesOf, haloed, mirrored, whitened } from './art/poses';
import { castShadow, POSE, TREE_POSES } from './art/Easel';
import { RIPE, TREE_SLOTS, TREE_VARIANTS, TreeArt } from './art/trees';
import { Gear } from './Gear';
import { Masonry } from './Masonry';
import { ramp } from './Palette';
import { SpriteAtlas } from './SpriteAtlas';
import { Wardrobe } from './Wardrobe';
import { Workshop } from './Workshop';

export const COATS = 3;
/** Per frame: facing right, facing left, then both again as a white flash and with a halo. */
const LOOKS = 6;
export const LOOK = { plain: 0, flash: 2, halo: 4 } as const;
/** Half widths of the round shadows under creatures, in native pixels. */
const SHADOW_SIZES = [2, 3.4, 5] as const;
/** Single glowing pixels: on burnt trunks, the stars around a dazed head, and what a mad one sees, small and large. */
export const SPARK = { ember: 0, lava: 1, star: 2, bigStar: 3, haze: 4, bigHaze: 5 } as const;
const SPARKS = [
  { color: ramp('ember').pixels[2], w: 1 },
  { color: ramp('lava').pixels[2], w: 1 },
  { color: ramp('gold').pixels[4], w: 1 },
  { color: ramp('gold').pixels[4], w: 3 },
  { color: ramp('gems').pixels[3], w: 1 },
  { color: ramp('gems').pixels[2], w: 2 },
] as const;
const BUTTERFLY_RAMPS = ['blossom', 'gold', 'info'] as const;
const BIRD_FRAMES = BIRD_ROWS.length;
const BUTTERFLY_FRAMES = BUTTERFLY_ROWS.length;

/** Half axes of the ring of light around a hero, in native pixels. */
const GLORY = { w: 7, h: 3.5 } as const;

/** A thin ring of light on the ground, full of loose dots. */
function shapeGlory(): PixelImage {
  const { w, h } = GLORY;
  const image = { w: w * 2, h: h * 2, pixels: new Uint32Array(w * h * 4) };
  const { pixels: gold } = ramp('gold');
  for (let y = 0; y < image.h; y++) {
    for (let x = 0; x < image.w; x++) {
      const d = Math.hypot((x + 0.5 - w) / w, (y + 0.5 - h) / h);
      if (d > 1) continue;
      if (d > 0.74) image.pixels[y * image.w + x] = gold[d > 0.88 ? 3 : 4];
      else if ((x + y) % 2 === 0) image.pixels[y * image.w + x] = (gold[4] & 0xffffff) | 0x70000000;
    }
  }
  return image;
}

/** Every sprite of the game and how to find it. Baked once per page. */
class Sprites {
  readonly atlas = new SpriteAtlas();
  readonly wardrobe = new Wardrobe(this.atlas);
  readonly masonry = new Masonry(this.atlas);
  readonly workshop = new Workshop(this.atlas);
  readonly gear: Gear;
  readonly bakeMs: number;
  private readonly creatures: number;
  private readonly trees = new Int32Array(TREES.length * TREE_SLOTS * TREE_VARIANTS * TREE_POSES).fill(-1);
  private readonly birds: number;
  private readonly butterflies: number;
  private readonly puffs: number;
  private readonly flames: number;
  private readonly shadows: number;
  private readonly sparks: number;
  /** Light on the ground around a hero. */
  readonly glory: number;

  constructor() {
    const start = performance.now();
    this.creatures = this.atlas.count;
    this.bakeCreatures();
    this.bakeTrees();
    this.birds = this.atlas.count;
    for (const rows of BIRD_ROWS) {
      const image = bakeAscii({ primary: 'bird', secondary: 'gold', rows }, 1);
      this.atlas.add(image, image.w / 2, image.h / 2);
      this.atlas.add(mirrored(image), image.w / 2, image.h / 2);
    }
    this.butterflies = this.atlas.count;
    for (const primary of BUTTERFLY_RAMPS) {
      for (const rows of BUTTERFLY_ROWS) this.atlas.add(bakeAscii({ primary, rows, outline: false }, 0), 1, 1);
    }
    this.puffs = this.atlas.count;
    for (let size = 0; size < PUFF_SIZES.length; size++) {
      for (let v = 0; v < PUFF_VARIANTS; v++) {
        const image = shapePuff(size, v);
        this.atlas.add(image, image.w >> 1, image.h >> 1);
      }
    }
    this.flames = this.atlas.count;
    for (let size = 0; size < FLAME_SIZES.length; size++) {
      for (let frame = 0; frame < FLAME_FRAMES; frame++) {
        const image = shapeFlame(size, frame);
        this.atlas.add(image, image.w >> 1, image.h - 1);
      }
    }
    this.shadows = this.atlas.count;
    for (const r of SHADOW_SIZES) {
      const w = Math.ceil(r * 3) + 2;
      const h = Math.ceil(r) + 4;
      const pixels = new Uint32Array(w * h);
      castShadow(pixels, w, h, w / 2 - r * 0.3 - 0.5, h / 2 - 1.1, r, r * 0.45);
      this.atlas.add({ w, h, pixels }, w / 2, h / 2);
    }
    this.sparks = this.atlas.count;
    for (const { color, w } of SPARKS) this.atlas.add({ w, h: 1, pixels: new Uint32Array(w).fill(color) }, w >> 1, 0);
    this.glory = this.atlas.add(shapeGlory(), GLORY.w, GLORY.h);
    this.gear = new Gear(this.atlas);
    this.atlas.pack();
    this.bakeMs = performance.now() - start;
  }

  private bakeCreatures(): void {
    for (const { key } of SPECIES) {
      const art = CREATURE_ART[key];
      for (const young of [false, true]) {
        const frames = framesOf(key, young ? art.young : art.adult, young);
        for (let coat = 0; coat < COATS; coat++) {
          for (const rows of frames) {
            const image = bakeCreature(key, rows, coat);
            const mirror = mirrored(image);
            const ax = image.w / 2;
            const ay = image.h - 1;
            this.atlas.add(image, ax, ay);
            this.atlas.add(mirror, ax, ay);
            this.atlas.add(whitened(image), ax, ay);
            this.atlas.add(whitened(mirror), ax, ay);
            this.atlas.add(haloed(image), ax + 1, ay + 1);
            this.atlas.add(haloed(mirror), ax + 1, ay + 1);
          }
        }
      }
    }
  }

  private bakeTrees(): void {
    for (let species = 1; species < TREES.length; species++) {
      for (let slot: number = STAGE.sapling; slot < TREE_SLOTS; slot++) {
        if (slot === RIPE && species !== TREE.berry) continue;
        const living = slot <= STAGE.old || slot === RIPE;
        const poses = slot === STAGE.mature || slot === STAGE.old ? TREE_POSES : living ? POSE.fallWest : 1;
        for (let v = 0; v < TREE_VARIANTS; v++) {
          const art = new TreeArt(species, slot, v, 1);
          for (let pose = 0; pose < TREE_POSES; pose++) {
            const at = ((species * TREE_SLOTS + slot) * TREE_VARIANTS + v) * TREE_POSES + pose;
            if (pose >= poses) {
              this.trees[at] = this.trees[at - pose];
              continue;
            }
            const image = art.pose(pose);
            this.trees[at] = this.atlas.add(image, image.ax, image.ay);
          }
        }
      }
    }
  }

  /** `left`: 0 = facing right, 1 = facing left. `look` from LOOK. */
  creature(species: number, young: number, coat: number, frame: number, left: number, look: number): number {
    return this.creatures + (((species * 2 + young) * COATS + coat) * FRAMES + frame) * LOOKS + look + left;
  }

  /** A grown one of any kind, for previews. */
  anyone(kind: number, frame: number): number {
    return isPerson(kind) ? this.wardrobe.person(kind, 0, 0, 0, 0, frame, 0, LOOK.plain) : this.creature(kind, 0, 0, frame, 0, LOOK.plain);
  }

  tree(species: number, slot: number, variant: number, pose: number): number {
    return this.trees[((species * TREE_SLOTS + slot) * TREE_VARIANTS + variant) * TREE_POSES + pose];
  }

  bird(frame: number, left: number): number {
    return this.birds + (frame % BIRD_FRAMES) * 2 + left;
  }

  butterfly(kind: number, frame: number): number {
    return this.butterflies + (kind % BUTTERFLY_RAMPS.length) * BUTTERFLY_FRAMES + (frame % BUTTERFLY_FRAMES);
  }

  puff(size: number, variant: number): number {
    return this.puffs + size * PUFF_VARIANTS + (variant % PUFF_VARIANTS);
  }

  /** 0 = burning grass, 1 = bush, 2 = tree. */
  flame(size: number, frame: number): number {
    return this.flames + size * FLAME_FRAMES + (frame % FLAME_FRAMES);
  }

  /** 0 = small … 2 = large. */
  spark(which: number): number {
    return this.sparks + which;
  }

  shadow(size: number): number {
    return this.shadows + size;
  }
}

export type { Sprites };

let shared: Sprites | null = null;

/** Shared by all engines of a page; StrictMode must not bake twice. */
export function sprites(): Sprites {
  return (shared ??= new Sprites());
}
