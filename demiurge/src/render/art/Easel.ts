import { hash01, type Rng } from '../../engine/Rng';
import type { PixelImage } from '../ascii';
import { SHADOW_EDGE_PIXEL, SHADOW_PIXEL, type Pixel } from '../Palette';

/** A tree picture and the pixel that stands on the ground. */
export interface TreeImage extends PixelImage {
  readonly ax: number;
  readonly ay: number;
}

/** Rest, blown west, blown east; then two steps of falling west and two of falling east. */
export const TREE_POSES = 7;
export const POSE = { rest: 0, west: 1, east: 2, fallWest: 3, fallEast: 5 } as const;
/** Light from the north-west, slightly toward the viewer. */
const LX = -0.55;
const LY = -0.62;
const LZ = 0.56;

/** One plant while it is being drawn: trunk and crown apart, so that only the crown sways. */
export class Easel {
  readonly w: number;
  readonly h: number;
  readonly ax: number;
  readonly ay: number;
  readonly trunk: Uint32Array;
  readonly crown: Uint32Array;

  constructor(
    /** 1 = eight pixels per tile, 0.5 = four. */
    readonly k: number,
    readonly rng: Rng,
  ) {
    this.w = Math.round(22 * k) + 2;
    this.h = Math.round(22 * k) + 4;
    this.ax = this.w >> 1;
    this.ay = this.h - 3;
    this.trunk = new Uint32Array(this.w * this.h);
    this.crown = new Uint32Array(this.w * this.h);
  }

  /** Coordinates relative to the foot; y grows upward. */
  dot(layer: Uint32Array, x: number, y: number, color: Pixel): void {
    const px = this.ax + Math.round(x);
    const py = this.ay - Math.round(y);
    if (px < 1 || py < 1 || px >= this.w - 1 || py >= this.h - 1) return;
    layer[py * this.w + px] = color;
  }

  column(x: number, from: number, to: number, colors: Uint32Array, lean = 0): void {
    const { k } = this;
    const wide = k === 1 ? 2 : 1;
    for (let y = from * k; y <= to * k; y++) {
      const bend = lean * (y / (to * k)) ** 2 * k;
      for (let i = 0; i < wide; i++) this.dot(this.trunk, x * k + bend + i, y, colors[i === 0 ? 3 : 1]);
    }
  }

  /** Union of discs lit like balls. `disc` = x, y, radius triples in full-size pixels. */
  foliage(discs: readonly number[], colors: Uint32Array, ragged = 0.6): void {
    const { k, w, h, ax, ay } = this;
    for (let py = 1; py < h - 1; py++) {
      for (let px = 1; px < w - 1; px++) {
        const x = (px - ax) / k;
        const y = (ay - py) / k;
        let best = -1;
        let nx = 0;
        let ny = 0;
        for (let d = 0; d < discs.length; d += 3) {
          const r = discs[d + 2] + (hash01(px, py, d) - 0.5) * ragged;
          const dx = (x - discs[d]) / r;
          const dy = (discs[d + 1] - y) / r;
          const z = 1 - dx * dx - dy * dy;
          if (z <= best) continue;
          best = z;
          nx = dx;
          ny = dy;
        }
        if (best < 0) continue;
        const light = nx * LX + ny * LY + Math.sqrt(best) * LZ + (hash01(px, py, 77) - 0.5) * 0.34;
        const step = light > 0.72 ? 4 : light > 0.34 ? 3 : light > -0.12 ? 2 : 1;
        this.crown[py * w + px] = colors[step];
      }
    }
  }

  /** Threads hanging from the lower edge of the crown: vines and moss. */
  fringe(colors: Uint32Array, count: number, length: number): void {
    const { crown, w, h, rng, k } = this;
    for (let n = 0; n < count * k; n++) {
      const x = rng.int(2, w - 3);
      let y = h - 2;
      while (y > 0 && crown[y * w + x] === 0) y--;
      if (y <= 0) continue;
      const end = y + rng.int(1, Math.max(1, Math.round(length * k)));
      for (let py = y + 1; py <= end && py < this.ay - 1; py++) crown[py * w + x] = colors[py === end ? 3 : 2];
    }
  }

  /** Paints a color over crown pixels that face the sky. */
  cap(color: Pixel, chance: number): void {
    const { crown, w, h } = this;
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x;
        if (crown[i] !== 0 && (crown[i - w] === 0 || crown[i - 1] === 0) && hash01(x, y, 91) < chance) crown[i] = color;
      }
    }
  }

  speckle(color: Pixel, count: number): void {
    const { crown, w, h, rng } = this;
    for (let tries = 0, done = 0; tries < 200 && done < count; tries++) {
      const i = rng.int(1, h - 2) * w + rng.int(1, w - 2);
      if (crown[i] === 0 || crown[i] === color || crown[i - w] === 0 || crown[i + w] === 0) continue;
      crown[i] = color;
      done++;
    }
  }

  /** Puts both layers together for one pose, draws the outline and the shadow on the ground. */
  finish(pose: number, rim: Pixel, shadow: number): TreeImage {
    const { w, h, ax, ay, trunk, crown } = this;
    const wide = pose >= POSE.fallWest ? w + 12 : w;
    const shift = (wide - w) >> 1;
    const pixels = new Uint32Array(wide * h);
    const side = pose === POSE.west ? -1 : pose === POSE.east ? 1 : 0;
    for (let y = 0; y < h; y++) {
      const up = Math.max(0, ay - y);
      let slide = shift;
      let drop = 0;
      if (pose >= POSE.fallWest) {
        const east = pose >= POSE.fallEast ? 1 : -1;
        const far = (pose - POSE.fallWest) % 2 === 1;
        slide += Math.round(east * up * (far ? 0.75 : 0.3));
        drop = Math.round(up * (far ? 0.4 : 0.06));
      }
      const row = Math.min(h - 1, y + drop) * wide;
      for (let x = 0; x < w; x++) {
        const bark = trunk[y * w + x];
        if (bark !== 0) pixels[row + x + slide] = bark;
      }
      for (let x = 0; x < w; x++) {
        const leaf = crown[y * w + x];
        const px = x + slide + side;
        if (leaf !== 0 && px >= 0 && px < wide) pixels[row + px] = leaf;
      }
    }
    outline(pixels, wide, h, rim);
    if (pose < POSE.fallWest) castShadow(pixels, wide, h, ax, ay, shadow * this.k, 1.7 * this.k);
    return { w: wide, h, pixels, ax: ax + shift, ay };
  }
}

/** Soft ellipse on the ground, a little to the south-east of the foot, under the plant's own pixels. */
export function castShadow(pixels: Uint32Array, w: number, h: number, ax: number, ay: number, rx: number, ry: number): void {
  const cx = ax + rx * 0.3;
  const cy = ay + 0.6;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (pixels[i] !== 0) continue;
      const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
      if (d < 1) pixels[i] = SHADOW_PIXEL;
      else if (d < 1.55) pixels[i] = SHADOW_EDGE_PIXEL;
    }
  }
}

function outline(pixels: Uint32Array, w: number, h: number, rim: Pixel): void {
  const solid = pixels.slice();
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (solid[i] !== 0) continue;
      if ((x > 0 && solid[i - 1]) || (x < w - 1 && solid[i + 1]) || (y > 0 && solid[i - w]) || (y < h - 1 && solid[i + w])) {
        pixels[i] = rim;
      }
    }
  }
}
