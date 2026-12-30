import { CHUNK, SHADING, WATER } from '../engine/config';
import { hash2 } from '../engine/Rng';
import type { World } from '../world/World';
import { ChunkWindow, MAT, REACH, SPAN } from './ChunkWindow';
import { FOAM_BRIGHT, FOAM_CODE, frostCode, ink, LAKE_LIGHT_CODE, poolCode, riverCode, stepCode, WATER_LAST, waterCode } from './Codes';
import { paintCrops } from './Crops';
import { paintDecals } from './Decals';
import { BAYER_4 } from './dither';
import {
  buildMasks, MASK_VARIANTS, PATCH_MASK, PATCH_SHIFT, PATCHES, TEX_MASK, textureIndex, TEXTURES,
} from './GroundTextures';
import { ramp } from './Palette';
import { paintRivers, RIVER } from './RiverPainter';
import { paintDikes, paintDitches, paintRoads } from './Roads';

const SOIL = ink('soil');
const ROCK = ink('rock');
/** Share of the patch pattern that still glows in ash. */
const GLOWING = 249;
/** Ash and scorched ground this thick is still hot. What falls out of the sky is not. */
const FRESH = 180;
/** Marks such a spot among the inks. */
const HOT = 254;
const ASH = ink('ash');
/** Marks the ice of a glacier: blue in every season, whatever snow lies around it. */
const ICY = 253;
const ICE_TEX = textureIndex('glacier');
const ICE_CODES = Uint16Array.from(ramp('glacier').pixels, (pixel) => frostCode(pixel, pixel));
const EMBER = stepCode(ink('ember'), 1);
const SOIL_TEX = textureIndex('soil');
const SAND = ink('desert');
const SAND_TEX = textureIndex('dunes');
/** From this patch on mud stands under water. */
const PUDDLE = 214;
const MARSH_TEX = textureIndex('marsh');
/** Swamp ground above this patch value lies under water. */
const POOL = 176;
/** Marks water in the ink buffer; its shade is a step of the water ramp, or a pool color on land. */
const WET = 255;

/**
 * Bakes one 32×32-tile chunk at `np` native pixels per tile. The render grid is shifted by half a
 * tile, so every cell has a tile center in each corner (dual grid): the cell takes the highest
 * material whose mask covers the pixel. Runs in slices; the result is in `codes` and `foam`.
 */
export class ChunkBaker {
  readonly side: number;
  readonly codes: Uint16Array;
  /** Two sets of outer foam pixels that breathe in turns; `hasFoam` is false inland. */
  readonly foam: readonly [Uint32Array, Uint32Array];
  hasFoam = false;

  private readonly window = new ChunkWindow();
  /** Buffers include half a cell of margin on every side. */
  private readonly wide: number;
  private readonly pad: number;
  private readonly material: Uint8Array;
  private readonly inks: Uint8Array;
  private readonly shades: Uint8Array;
  private readonly river: Uint8Array;
  private readonly masks: Uint8Array;
  /** Per pixel of a cell: interpolation weight, corner picked by dithering, Bayer threshold. */
  private readonly weight: Float32Array;
  private readonly pick: Uint8Array;
  private readonly bayer: Float32Array;

  constructor(readonly np: number) {
    this.side = CHUNK * np;
    this.pad = np / 2;
    this.wide = this.side + np;
    this.codes = new Uint16Array(this.side * this.side);
    this.foam = [new Uint32Array(this.side * this.side), new Uint32Array(this.side * this.side)];
    this.material = new Uint8Array(this.wide * this.wide);
    this.inks = new Uint8Array(this.wide * this.wide);
    this.shades = new Uint8Array(this.wide * this.wide);
    this.river = new Uint8Array(this.wide * this.wide);
    this.masks = buildMasks(np);
    this.weight = Float32Array.from({ length: np }, (_, i) => (i + 0.5) / np);
    this.pick = new Uint8Array(np * np);
    this.bayer = new Float32Array(np * np);
    for (let y = 0; y < np; y++) {
      for (let x = 0; x < np; x++) {
        const a = (BAYER_4[((y & 3) << 2) | (x & 3)] + 0.5) / 16;
        const b = (BAYER_4[((x & 3) << 2) | (y & 3)] + 0.5) / 16;
        const right = this.weight[x] + (a - 0.5) * 0.85 > 0.5 ? 1 : 0;
        const down = this.weight[y] + (b - 0.5) * 0.85 > 0.5 ? 2 : 0;
        this.pick[y * np + x] = right + down;
        this.bayer[y * np + x] = 0.5 + (a - 0.5) * SHADING.dither;
      }
    }
  }

  /** Yields between rows of cells, so the caller can stop when the frame budget is used up. */
  *bake(world: World, cx: number, cy: number): Generator<void> {
    this.window.gather(world, cx, cy);
    const cells = CHUNK + 1;
    for (let row = 0; row < cells; row++) {
      for (let col = 0; col < cells; col++) this.fillCell(col, row, cx, cy);
      if ((row & 3) === 3) yield;
    }
    this.cutCliffs(world, cx, cy);
    const half = this.pad / this.np;
    const hasRiver = paintRivers(world, this.river, this.wide, this.np, cx * CHUNK - half, cy * CHUNK - half);
    yield;
    this.hasFoam = false;
    this.foam[0].fill(0);
    this.foam[1].fill(0);
    for (let y = 0; y < this.side; y += 32) {
      this.colorRows(y, Math.min(this.side, y + 32), cx, cy, hasRiver);
      yield;
    }
    paintDitches(world, this.codes, this.side, this.np, cx, cy);
    paintRoads(world, this.codes, this.side, this.np, cx, cy);
    paintDikes(world, this.codes, this.side, this.np, cx, cy);
    paintDecals(world, this.codes, this.side, this.np, cx, cy);
    paintCrops(world, this.codes, this.side, this.np, cx, cy);
  }

  private fillCell(col: number, row: number, cx: number, cy: number): void {
    const { np, window: win, wide, masks, weight, pick, bayer, material, inks, shades } = this;
    const a = (row + REACH - 1) * SPAN + col + REACH - 1;
    const corners = CORNERS;
    corners[0] = a;
    corners[1] = a + 1;
    corners[2] = a + SPAN;
    corners[3] = a + SPAN + 1;
    const m0 = win.material[a];
    const m1 = win.material[a + 1];
    const m2 = win.material[a + SPAN];
    const m3 = win.material[a + SPAN + 1];
    const top = Math.max(m0, m1, m2, m3);
    const low = Math.min(m0, m1, m2, m3);
    const tileX = cx * CHUNK + col - 1;
    const tileY = cy * CHUNK + row - 1;
    const variant = hash2(tileX, tileY, 71) % MASK_VARIANTS;
    // World pixel of the cell's first pixel; textures are aligned to the world.
    const worldX = tileX * np + this.pad;
    const worldY = tileY * np + this.pad;
    const bareAny = win.bare[a] | win.bare[a + 1] | win.bare[a + SPAN] | win.bare[a + SPAN + 1];
    const floodAny = win.flood[a] | win.flood[a + 1] | win.flood[a + SPAN] | win.flood[a + SPAN + 1];
    const iceAny = win.glacier[a] | win.glacier[a + 1] | win.glacier[a + SPAN] | win.glacier[a + SPAN + 1];
    const mudAny = win.mud[a] | win.mud[a + 1] | win.mud[a + SPAN] | win.mud[a + SPAN + 1];
    const sandAny = win.sand[a] | win.sand[a + 1] | win.sand[a + SPAN] | win.sand[a + SPAN + 1];
    const ashAny = win.ash[a] | win.ash[a + 1] | win.ash[a + SPAN] | win.ash[a + SPAN + 1];

    for (let y = 0; y < np; y++) {
      const v = weight[y];
      const lightLeft = win.light[a] + (win.light[a + SPAN] - win.light[a]) * v;
      const lightStep = win.light[a + 1] + (win.light[a + SPAN + 1] - win.light[a + 1]) * v - lightLeft;
      let p = (row * np + y) * wide + col * np;
      const texRow = ((worldY + y) & TEX_MASK) << 6;
      const patchRow = ((worldY + y) & PATCH_MASK) << PATCH_SHIFT;
      for (let x = 0; x < np; x++, p++) {
        const q = y * np + x;
        let mat = low;
        if (top !== low) {
          for (let m = top; m > low; m--) {
            const bits = (m0 >= m ? 1 : 0) | (m1 >= m ? 2 : 0) | (m2 >= m ? 4 : 0) | (m3 >= m ? 8 : 0);
            if (masks[((bits * MASK_VARIANTS + variant) * np + y) * np + x] === 0) continue;
            // The mask covers "at least m"; the pixel shows the lowest such material present.
            mat = m;
            break;
          }
        }
        material[p] = mat;
        let corner = corners[pick[q]];
        if (win.material[corner] !== mat) corner = this.cornerOf(mat);
        const u = weight[x];
        if (mat === MAT.water) {
          const d0 = win.depth[a] + (win.depth[a + 1] - win.depth[a]) * u;
          const d1 = win.depth[a + SPAN] + (win.depth[a + SPAN + 1] - win.depth[a + SPAN]) * u;
          const step = Math.floor(d0 + (d1 - d0) * v + bayer[q]);
          inks[p] = WET;
          shades[p] = step < 0 ? 0 : step > WATER_LAST ? WATER_LAST : step;
          continue;
        }
        const at = texRow | ((worldX + x) & TEX_MASK);
        let color = win.ink[corner];
        let tex = win.texture[corner];
        const patch = PATCHES[patchRow | ((worldX + x) & PATCH_MASK)];
        if (tex === MARSH_TEX && patch > POOL) {
          inks[p] = WET;
          shades[p] = patch > POOL + 20 ? ((worldY + y) % 5 === 0 && patch > POOL + 40 ? 2 : 1) : 0;
          continue;
        }
        if (floodAny !== 0) {
          // It creeps in along the hollows; ripples show that it still runs.
          const depth = this.blend(win.flood, a, u, v) - (patch >> 1);
          if (depth > 40) {
            inks[p] = WET;
            shades[p] = (worldY + y + (patch >> 5)) % 5 === 0 && depth > 90 ? 2 : depth > 130 ? 0 : 1;
            continue;
          }
        }
        if (bareAny !== 0 && mat !== MAT.rock && mat !== MAT.snow && this.blend(win.bare, a, u, v) > patch) {
          color = SOIL;
          tex = SOIL_TEX;
        }
        if (mudAny !== 0 && mat !== MAT.rock && this.blend(win.mud, a, u, v) > 90 + (patch >> 1)) {
          // Puddles stand in the ruts.
          if (patch > PUDDLE) {
            inks[p] = WET;
            shades[p] = patch > PUDDLE + 16 ? 1 : 0;
            continue;
          }
          color = SOIL;
          tex = SOIL_TEX;
        }
        if (sandAny !== 0 && this.blend(win.sand, a, u, v) > 60 + (patch >> 1)) {
          color = SAND;
          tex = SAND_TEX;
        }
        let shift = TEXTURES[(tex << 12) | at];
        const ash = ashAny === 0 ? 0 : this.blend(win.ash, a, u, v);
        if (ash > 255 - patch) {
          color = ash > FRESH && patch > GLOWING ? HOT : ASH;
          shift = shift > 0 ? 1 : shift < 0 ? -1 : 0;
        }
        if (iceAny !== 0 && this.blend(win.glacier, a, u, v) > 70 + (patch >> 2)) {
          color = ICY;
          shift = TEXTURES[(ICE_TEX << 12) | at];
        }
        const shade = 2 + Math.floor(lightLeft + lightStep * u + bayer[q]) + shift;
        inks[p] = color;
        shades[p] = shade < 0 ? 0 : shade > 4 ? 4 : shade;
      }
    }
  }

  private cornerOf(mat: number): number {
    const { material } = this.window;
    let best = CORNERS[0];
    for (let k = 0; k < 4; k++) {
      if (material[CORNERS[k]] === mat) return CORNERS[k];
      if (material[CORNERS[k]] > mat) best = CORNERS[k];
    }
    return best;
  }

  private blend(layer: Uint8Array, a: number, u: number, v: number): number {
    const top = layer[a] + (layer[a + 1] - layer[a]) * u;
    const bottom = layer[a + SPAN] + (layer[a + SPAN + 1] - layer[a + SPAN]) * u;
    return top + (bottom - top) * v;
  }

  /** Steep steps to the south show a rock face with a light lip. */
  private cutCliffs(world: World, cx: number, cy: number): void {
    const { np, wide, pad, inks, shades, material } = this;
    const { w, h, height, water } = world;
    for (let ty = 0; ty < CHUNK; ty++) {
      const y = cy * CHUNK + ty;
      if (y >= h - 1) break;
      for (let tx = 0; tx < CHUNK; tx++) {
        const x = cx * CHUNK + tx;
        const i = y * w + x;
        if (x >= w || water[i] !== WATER.none || height[i] - height[i + w] < SHADING.cliff) continue;
        // A lone step is a boulder, not a cliff.
        const left = x > 0 && height[i - 1] - height[i + w - 1] >= SHADING.cliff;
        const right = x < w - 1 && height[i + 1] - height[i + w + 1] >= SHADING.cliff;
        if (!left && !right) continue;
        for (let px = 0; px < np; px++) {
          const column = hash2(x * np + px, y, 73);
          const tall = np > 4 ? 2 + ((column >> 3) & 1) : 1;
          const foot = pad + ty * np + np - 1 - ((hash2((x * np + px) >> 2, y, 79) >> 2) & 1);
          for (let k = 0; k <= tall; k++) {
            const p = (foot - k) * wide + pad + tx * np + px;
            if (material[p] === MAT.water) continue;
            if (k === tall) {
              shades[p] = Math.min(4, shades[p] + 2);
              continue;
            }
            inks[p] = ROCK;
            shades[p] = k === 0 ? 0 : (column & 7) === 0 ? 2 : 1;
          }
        }
      }
    }
  }

  private colorRows(from: number, to: number, cx: number, cy: number, hasRiver: boolean): void {
    const { side, wide, pad, material, inks, shades, river, codes, foam, np } = this;
    const worldX = cx * CHUNK * np;
    const worldY = cy * CHUNK * np;
    for (let y = from; y < to; y++) {
      let p = (y + pad) * wide + pad;
      let out = y * side;
      const patchRow = ((worldY + y) & PATCH_MASK) << PATCH_SHIFT;
      for (let x = 0; x < side; x++, p++, out++) {
        const mat = material[p];
        const shade = shades[p];
        const flow = hasRiver ? river[p] : 0;
        if (mat === MAT.water) {
          let code = waterCode(shade);
          if (material[p - wide] !== 0 || material[p - 1] !== 0 || material[p + 1] !== 0 || material[p + wide] !== 0) {
            code = shade < 4 ? FOAM_CODE : waterCode(shade - 1);
          } else if (material[p - 2 * wide] !== 0 || material[p - 2] !== 0 || material[p + 2] !== 0 || material[p + 2 * wide] !== 0) {
            this.hasFoam = true;
            foam[PATCHES[patchRow | ((worldX + x) & PATCH_MASK)] > 128 ? 0 : 1][out] = FOAM_BRIGHT;
            // North shores of calm water keep a lighter band.
            if (material[p - 2 * wide] !== 0) code = LAKE_LIGHT_CODE;
          }
          codes[out] = flow === RIVER.plume ? riverCode(3) : code;
          continue;
        }
        if (flow > RIVER.bank && inks[p] !== WET) {
          codes[out] = flow === RIVER.fall ? FOAM_CODE : riverCode(flow === RIVER.plume ? 1 : flow - 2);
          continue;
        }
        if (inks[p] === WET) {
          codes[out] = poolCode(shade);
          continue;
        }
        let step = shade;
        const south = material[p + wide];
        if (flow === RIVER.bank) step = Math.max(0, step - 1);
        else if (south < mat) step = step > 1 ? step - 2 : 0;
        else if (mat >= MAT.rock && material[p - wide] < mat) step = Math.min(4, step + 1);
        if (mat === MAT.sand && step > 0 && this.byWater(p)) step--;
        // Fresh ash still glows in small spots, whatever way the ground slopes.
        codes[out] = inks[p] === HOT ? EMBER : inks[p] === ICY ? ICE_CODES[step] : stepCode(inks[p], step);
      }
    }
  }

  /** Wet sand: within two pixels of the water line. */
  private byWater(p: number): boolean {
    const { material, wide } = this;
    return (
      material[p - 1] === 0 || material[p + 1] === 0 || material[p - wide] === 0 || material[p + wide] === 0 ||
      material[p - 2] === 0 || material[p + 2] === 0 || material[p - 2 * wide] === 0 || material[p + 2 * wide] === 0
    );
  }
}

const CORNERS = new Int32Array(4);
