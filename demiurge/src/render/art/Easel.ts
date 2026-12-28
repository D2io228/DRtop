import { hash01, type Rng } from '../../engine/Rng';
import type { PixelImage } from '../ascii';
import { SHADOW_EDGE_PIXEL, SHADOW_PIXEL, SNOW, type Pixel } from '../Palette';

/** A tree picture and the pixel that stands on the ground. */
export interface TreeImage extends PixelImage {
  readonly ax: number;
  readonly ay: number;
}

/** Rest, blown west, blown east; then two steps of falling west and two of falling east; bent by a gale to the west and to the east. */
export const TREE_POSES = 9;
export const POSE = { rest: 0, west: 1, east: 2, fallWest: 3, fallEast: 5, galeWest: 7, galeEast: 8 } as const;
/** Pixels by which a gale pushes the top of a tree aside, and how much more it is the higher up. */
const BENT = 4.4;
const CURVE = 1.55;
/** Light from the north-west, slightly toward the viewer. */
const LX = -0.55;
const LY = -0.62;
const LZ = 0.56;
/** What a pixel asks of the outline around it: nothing, the dark rim of the plant, the pale one of snow. */
const EDGE = { none: 0, rim: 1, snow: 2 } as const;
/** How open to the sky a pixel of the crown is, in steps; `SKY` is as open as it gets. */
export const SKY = 15;

/** One plant while it is being drawn: trunk and crown apart, so that only the crown sways. */
export class Easel {
  readonly w: number;
  readonly h: number;
  readonly ax: number;
  readonly ay: number;
  readonly trunk: Uint32Array;
  readonly crown: Uint32Array;
  /** For each pixel of the crown its step of light, and above that how much it faces the sky. 0 = always sheltered. */
  private readonly lie: Uint8Array;
  /** See `EDGE`; one for each layer. */
  private readonly trunkEdge: Uint8Array;
  private readonly crownEdge: Uint8Array;
  /** Pixels on the ground around the foot: place and color. */
  private readonly strewn: Array<readonly [at: number, color: Pixel]> = [];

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
    this.lie = new Uint8Array(this.w * this.h);
    this.trunkEdge = new Uint8Array(this.w * this.h).fill(EDGE.rim);
    this.crownEdge = new Uint8Array(this.w * this.h).fill(EDGE.rim);
  }

  private at(x: number, y: number): number {
    const px = this.ax + Math.round(x);
    const py = this.ay - Math.round(y);
    return px < 1 || py < 1 || px >= this.w - 1 || py >= this.h - 1 ? -1 : py * this.w + px;
  }

  /** Coordinates relative to the foot; y grows upward. */
  dot(layer: Uint32Array, x: number, y: number, color: Pixel): void {
    const i = this.at(x, y);
    if (i >= 0) layer[i] = color;
  }

  /** A pixel of the crown in a step of its ramp; `sky` 0..1 = how much snow it can catch. */
  leaf(x: number, y: number, colors: Uint32Array, step: number, sky: number): void {
    const i = this.at(x, y);
    if (i < 0) return;
    this.crown[i] = colors[step];
    this.lie[i] = (Math.max(0, Math.min(SKY, Math.round(sky * SKY))) << 3) | step;
  }

  /** The thick end of a limb. It stands still in the wind, and has no outline either. */
  limb(x: number, y: number, color: Pixel): void {
    const i = this.at(x, y);
    if (i < 0 || this.trunk[i] !== 0) return;
    this.trunk[i] = color;
    this.trunkEdge[i] = EDGE.none;
  }

  /** A twig: too thin for an outline. Where it would grow into a lump with others, it is left out. */
  twig(x: number, y: number, color: Pixel): void {
    const { w, trunk, crown } = this;
    const i = this.at(x, y);
    if (i < 0 || trunk[i] !== 0 || crown[i] !== 0) return;
    for (const side of [-1, 1]) {
      for (const up of [-w, w]) if (crown[i + side] !== 0 && crown[i + up] !== 0 && crown[i + side + up] !== 0) return;
    }
    crown[i] = color;
    this.crownEdge[i] = EDGE.none;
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
        this.lie[py * w + px] = (Math.max(0, Math.round((0.5 - ny * 0.5) * SKY)) << 3) | step;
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

  /** Exchanges the ramp in patches of leaves: outermost first. `share` 1 = everywhere. */
  turn(from: Uint32Array, to: Uint32Array, share: number, salt: number): void {
    const { crown, w, h } = this;
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x;
        const step = crown[i] === 0 ? -1 : from.indexOf(crown[i]);
        if (step < 0) continue;
        const patch = hash01(x >> 1, y >> 1, salt) * 0.65 + hash01(x, y, salt + 1) * 0.35;
        const out = crown[i - w] === 0 || crown[i - 1] === 0 || crown[i + 1] === 0 ? 0.12 : 0;
        if (patch - out < share) crown[i] = to[step];
      }
    }
  }

  /** Snow on everything that faces the sky. `thick` leaves only undersides free. */
  snow(thick: boolean): void {
    const { crown, trunk, lie, crownEdge, trunkEdge, w, h } = this;
    const from = thick ? 0.46 : 0.74;
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x;
        if (crown[i] !== 0 && crownEdge[i] !== EDGE.none) {
          const step = lie[i] & 7;
          const patch = (hash01(x >> 1, y >> 1, 97) - 0.5) * 0.3 + (hash01(x, y, 91) - 0.5) * 0.16;
          if ((lie[i] >> 3) / SKY + patch < from || lie[i] < 8) continue;
          // Right below an overhang snow lies in its shadow.
          const under = crown[i - w] !== 0 && crownEdge[i - w] !== EDGE.snow;
          crown[i] = SNOW.pixels[under ? Math.min(2, step) : step === 4 && hash01(x, y, 89) > 0.3 ? 3 : step];
          crownEdge[i] = EDGE.snow;
        } else if ((crown[i] !== 0 || trunk[i] !== 0) && trunk[i - w] === 0 && crown[i - w] === 0) {
          // On wood it lies as a thin ridge.
          const thin = crown[i] !== 0 || trunkEdge[i] === EDGE.none;
          if (hash01(x, y, 91) > (thick ? 0.8 : 0.4)) continue;
          if (thin) {
            crown[i - w] = SNOW.pixels[hash01(x, y, 89) < 0.3 ? 4 : 3];
            crownEdge[i - w] = EDGE.none;
          } else {
            trunk[i] = SNOW.pixels[x < this.ax ? 4 : 3];
            trunkEdge[i] = EDGE.snow;
          }
        }
      }
    }
  }

  /** Fallen leaves in a ring around the foot of a standing tree. */
  strew(colors: Uint32Array, count: number, reach: number): void {
    const { w, h, ax, ay, k, rng, strewn } = this;
    for (let n = 0; n < count; n++) {
      const angle = rng.range(0, Math.PI * 2);
      const far = rng.range(0.45, 1);
      const x = Math.round(ax + Math.cos(angle) * far * reach * k);
      const y = Math.round(ay + 0.6 + Math.sin(angle) * far * 2.4 * k);
      if (x >= 0 && x < w && y < h) strewn.push([y * w + x, colors[rng.int(1, 3)]]);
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
    const { w, h, ax, ay, trunk, crown, trunkEdge, crownEdge } = this;
    const gale = pose >= POSE.galeWest;
    const falls = pose >= POSE.fallWest && !gale;
    const wide = falls || gale ? w + 12 : w;
    const shift = (wide - w) >> 1;
    const pixels = new Uint32Array(wide * h);
    const edges = new Uint8Array(wide * h);
    const side = pose === POSE.west || pose === POSE.galeWest ? -1 : pose === POSE.east || pose === POSE.galeEast ? 1 : 0;
    for (let y = 0; y < h; y++) {
      const up = Math.max(0, ay - y);
      let slide = shift;
      let drop = 0;
      if (gale) {
        // It bends like a rod: the foot stands, and the top goes the farthest.
        slide += Math.round(side * BENT * this.k * (up / ay) ** CURVE);
        drop = up > ay * 0.45 ? 1 : 0;
      } else if (falls) {
        const east = pose >= POSE.fallEast ? 1 : -1;
        const far = (pose - POSE.fallWest) % 2 === 1;
        slide += Math.round(east * up * (far ? 0.75 : 0.3));
        drop = Math.round(up * (far ? 0.4 : 0.06));
      }
      const row = Math.min(h - 1, y + drop) * wide;
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (trunk[i] === 0) continue;
        pixels[row + x + slide] = trunk[i];
        edges[row + x + slide] = trunkEdge[i];
      }
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const px = x + slide + side;
        if (crown[i] === 0 || px < 0 || px >= wide) continue;
        pixels[row + px] = crown[i];
        edges[row + px] = crownEdge[i];
      }
    }
    outline(pixels, edges, wide, h, rim);
    if (!falls) {
      for (const [at, color] of this.strewn) {
        const p = Math.floor(at / w) * wide + (at % w) + shift;
        if (pixels[p] === 0) pixels[p] = color;
      }
      castShadow(pixels, wide, h, ax + shift, ay, shadow * this.k, 1.7 * this.k);
    }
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

/** The dark rim wins over the pale one, except above: there snow meets the sky. */
function outline(pixels: Uint32Array, edges: Uint8Array, w: number, h: number, rim: Pixel): void {
  const pale = SNOW.pixels[0];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (edges[i] !== EDGE.none || pixels[i] !== 0) continue;
      const below = y < h - 1 ? edges[i + w] : 0;
      if (below === EDGE.snow) {
        pixels[i] = pale;
        continue;
      }
      const west = x > 0 ? edges[i - 1] : 0;
      const east = x < w - 1 ? edges[i + 1] : 0;
      const above = y > 0 ? edges[i - w] : 0;
      if (below === EDGE.rim || west === EDGE.rim || east === EDGE.rim || above === EDGE.rim) pixels[i] = rim;
      else if (west !== EDGE.none || east !== EDGE.none || above !== EDGE.none) pixels[i] = pale;
    }
  }
}
