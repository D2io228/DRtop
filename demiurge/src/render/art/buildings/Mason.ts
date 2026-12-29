import type { Dress } from './dress';
import type { RampId } from '../../../engine/config';
import { hash01 } from '../../../engine/Rng';
import type { PixelImage } from '../../ascii';
import { ramp, SHADOW_EDGE_PIXEL, SHADOW_PIXEL, type Ramp } from '../../Palette';
import { OPEN, RIM } from '../snowfall';
import { gather, type LightKind, type LightSpot } from './lights';

/** Free pixels around a building: overhanging roofs, poles, the outline and the shadow. */
const SIDE = 5;
const BELOW = 5;
const ABOVE = 34;
/** Light from the north-west, slightly toward the viewer: the same as on trees. */
const LX = -0.55;
const LY = -0.62;
const LZ = 0.56;

/** What a surface is made of: turns a place on it into a step of the ramp, 0 dark to 4 light. */
export type Texture = (dx: number, dy: number, w: number, h: number, seed: number) => number;

export interface BuildingImage extends PixelImage {
  /** Pixel of the south-west corner of the footprint. */
  readonly ax: number;
  readonly ay: number;
  /** Where snow can lie: see `snowed`. */
  readonly tops: Uint8Array;
  /** What can shine at night, wherever nothing was drawn over it. */
  readonly lights: readonly LightSpot[];
}

/**
 * Draws one building from the front, seen slightly from above. x runs east from the west edge of
 * the footprint, y runs up from its south edge. Surfaces are laid over each other like cards.
 */
export class Mason {
  readonly w: number;
  readonly h: number;
  /** Everything is drawn this many pixels higher: for what stands on a quay. */
  lift = 0;
  private readonly pixels: Uint32Array;
  /** Color the outline takes next to each pixel. */
  private readonly rims: Uint32Array;
  /** Step + 1 of surfaces that face the sky; walls have 0. */
  private readonly sky: Uint8Array;
  /** Number of the light a pixel belongs to, and the kind of each; 0 = none. */
  private readonly glows: Uint8Array;
  private readonly kinds: LightKind[] = [];

  constructor(
    /** Footprint in art pixels. */
    readonly wide: number,
    readonly deep: number,
    readonly seed: number,
  ) {
    this.w = wide + SIDE * 2;
    this.h = deep + ABOVE + BELOW;
    this.pixels = new Uint32Array(this.w * this.h);
    this.rims = new Uint32Array(this.w * this.h);
    this.sky = new Uint8Array(this.w * this.h);
    this.glows = new Uint8Array(this.w * this.h);
  }

  /** What the custom of a people makes walls and roofs of; null = whatever the plan says. */
  dress: Dress | null = null;

  private dressed(own: Ramp, made: Texture): readonly [Ramp, Texture] {
    return this.dress ? [ramp(this.dress.roof[0]), this.dress.roof[1]] : [own, made];
  }

  private at(x: number, y: number): number {
    const px = Math.round(x) + SIDE;
    const py = this.h - BELOW - 1 - Math.round(y + this.lift);
    return px < 1 || py < 1 || px >= this.w - 1 || py >= this.h - 1 ? -1 : py * this.w + px;
  }

  put(x: number, y: number, r: Ramp, step: number): void {
    const i = this.at(x, y);
    if (i < 0) return;
    this.pixels[i] = r.pixels[step < 0 ? 0 : step > 4 ? 4 : Math.round(step)];
    this.rims[i] = r.pixels[0];
    this.sky[i] = this.glows[i] = 0;
  }

  /** What is drawn in a rectangle shines at night: `kind` says like what. */
  shines(kind: LightKind, x: number, y: number, w = 1, h = 1): void {
    this.kinds.push(kind);
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        const i = this.at(x + dx, y + dy);
        if (i >= 0 && this.pixels[i] !== 0) this.glows[i] = this.kinds.length;
      }
    }
  }

  /** A torch in an iron ring on the wall; by day it is only a stick with a black tip. */
  torch(x: number, y: number): void {
    this.dot(x, y, 'timber', 3);
    this.dot(x, y + 1, 'iron', 2);
    this.dot(x, y + 2, 'ash', 1);
    this.shines('torch', x, y + 2);
  }

  /** A pixel of a surface on which snow can lie. */
  private lay(x: number, y: number, r: Ramp, step: number): void {
    this.put(x, y, r, step);
    const i = this.at(x, y);
    if (i >= 0) this.sky[i] = 1 + Math.max(0, Math.min(4, Math.round(step)));
  }

  /** Marks what is drawn in a rectangle as flat ground for snow: the treads of a stepped roof. */
  level(x: number, y: number, w: number, h: number): void {
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        const i = this.at(x + dx, y + dy);
        if (i >= 0 && this.pixels[i] !== 0) this.sky[i] = 4;
      }
    }
  }

  dot(x: number, y: number, id: RampId, step: number): void {
    this.put(x, y, ramp(id), step);
  }

  /** Lightens or darkens nothing, but tells whether something is drawn here. */
  has(x: number, y: number): boolean {
    const i = this.at(x, y);
    return i >= 0 && this.pixels[i] !== 0;
  }

  clear(x: number, y: number): void {
    const i = this.at(x, y);
    if (i >= 0) this.pixels[i] = this.glows[i] = 0;
  }

  /** Height of the drawing: the highest row with a pixel, plus one. */
  top(): number {
    for (let y = this.deep + ABOVE - 1; y > 0; y--) for (let x = -SIDE; x < this.wide + SIDE; x++) if (this.has(x, y)) return y + 1;
    return 0;
  }

  /** Every place that can carry a pixel, from the ground up. */
  *places(): Generator<readonly [x: number, y: number]> {
    for (let y = -BELOW; y < this.deep + ABOVE; y++) for (let x = -SIDE; x < this.wide + SIDE; x++) yield [x, y];
  }

  rect(x: number, y: number, w: number, h: number, id: RampId, step: number): void {
    const r = ramp(id);
    for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) this.put(x + dx, y + dy, r, step);
  }

  /** A front wall: textured, with the shadow of the eaves along its top and a dark foot. */
  wall(x: number, y: number, w: number, h: number, own: RampId, made: Texture): void {
    const [id, texture] = this.dress?.wall ?? [own, made];
    const r = ramp(id);
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        let step = texture(dx, dy, w, h, this.seed);
        if (dy === h - 1) step -= 1;
        if (dx === w - 1) step -= 1;
        this.put(x + dx, y + dy, r, step);
      }
    }
  }

  /**
   * A roof that slopes toward the viewer: `inset` pixels narrower on each side at the ridge.
   * The west side catches the light.
   */
  roof(x: number, y: number, w: number, h: number, inset: number, own: Ramp, made: Texture): void {
    const [r, texture] = this.dressed(own, made);
    for (let dy = 0; dy < h; dy++) {
      const cut = Math.round((dy / Math.max(1, h - 1)) * inset);
      const from = cut;
      const to = w - cut;
      for (let dx = from; dx < to; dx++) {
        let step = texture(dx, dy, w, h, this.seed);
        if (dy === h - 1) step = 4;
        else if (dy === 0) step -= 1;
        if (dx === from && dy < h - 1) step += 1;
        if (dx >= to - 1 - (w >> 3)) step -= 1;
        this.lay(x + dx, y + dy, r, Math.max(1, step));
      }
    }
  }

  /** A pointed front: from full width at the bottom to `tip` pixels at the top; `curve` > 1 bends it inward. */
  spire(x: number, y: number, w: number, h: number, tip: number, own: Ramp, made: Texture, curve = 1): void {
    const [r, texture] = this.dressed(own, made);
    const half = w / 2;
    for (let dy = 0; dy < h; dy++) {
      const t = dy / Math.max(1, h - 1);
      const reach = tip / 2 + (half - tip / 2) * (1 - t) ** curve;
      for (let dx = Math.ceil(half - reach); dx < Math.floor(half + reach + 0.001); dx++) {
        const side = (dx + 0.5 - half) / Math.max(1, reach);
        let step = texture(dx, dy, w, h, this.seed) + (side < -0.35 ? 1 : side > 0.4 ? -1 : 0);
        if (dy === 0) step -= 1;
        this.lay(x + dx, y + dy, r, Math.max(1, step));
      }
    }
  }

  /** Union of balls lit from the north-west: leaves, turf, boulders. `discs` = x, y, radius triples. */
  balls(discs: readonly number[], id: RampId, ragged = 0.6, floor = -Infinity): void {
    const r = ramp(id);
    for (let py = 1; py < this.h - 1; py++) {
      for (let px = 1; px < this.w - 1; px++) {
        const x = px - SIDE;
        const y = this.h - BELOW - 1 - py;
        if (y < floor) continue;
        let best = -1;
        let nx = 0;
        let ny = 0;
        for (let d = 0; d < discs.length; d += 3) {
          const radius = discs[d + 2] + (hash01(px, py, d + this.seed) - 0.5) * ragged;
          const dx = (x - discs[d]) / radius;
          const dy = (discs[d + 1] - y) / radius;
          const z = 1 - dx * dx - dy * dy;
          if (z <= best) continue;
          best = z;
          nx = dx;
          ny = dy;
        }
        if (best < 0) continue;
        const light = nx * LX + ny * LY + Math.sqrt(best) * LZ + (hash01(px, py, 77) - 0.5) * 0.3;
        const step = light > 0.72 ? 4 : light > 0.34 ? 3 : light > -0.12 ? 2 : 1;
        if (id === 'shallow') this.put(x, y, r, step);
        else this.lay(x, y, r, step);
      }
    }
  }

  /** A dark opening with a frame. `lit` lets the hearth shine through. */
  door(x: number, y: number, w: number, h: number, frame: RampId, round = false, lit = false): void {
    for (let dy = 0; dy <= h; dy++) {
      for (let dx = -1; dx <= w; dx++) {
        const corner = round && dy >= h - 1 && (dx <= -1 || dx >= w);
        if (corner) continue;
        const edge = dx < 0 || dx >= w || dy === h;
        if (round && dy === h && (dx === 0 || dx === w - 1) && w > 2) {
          this.dot(x + dx, y + dy - 1, frame, 2);
          continue;
        }
        if (edge) this.dot(x + dx, y + dy, frame, dx < 0 ? 3 : 2);
        else if (lit && dy < h - 1) this.dot(x + dx, y + dy, 'glow', dy === 0 ? 3 : 2);
        else this.dot(x + dx, y + dy, 'night', dy === h - 1 ? 0 : 1);
      }
    }
    this.shines('door', x, y, w, h - 1);
  }

  window(x: number, y: number, w = 2, h = 2, lit = false): void {
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) this.dot(x + dx, y + dy, lit ? 'glow' : 'slate', lit ? 3 : dx + (h - 1 - dy) === 0 ? 4 : 1);
    }
    this.shines('pane', x, y, w, h);
  }

  /** The finished picture with its selective outline and the shadow on the ground. */
  finish(shade = true): BuildingImage {
    const { w, h, pixels, rims, sky } = this;
    const out = pixels.slice();
    const tops = new Uint8Array(w * h);
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x;
        if (pixels[i] !== 0) {
          tops[i] = pixels[i - w] === 0 ? OPEN : sky[i];
          continue;
        }
        if (pixels[i + w] !== 0) tops[i] = RIM;
        // Below and to the right first: those neighbors give the darker, heavier edge.
        const from = pixels[i - w] !== 0 ? i - w : pixels[i - 1] !== 0 ? i - 1 : pixels[i + 1] !== 0 ? i + 1 : pixels[i + w] !== 0 ? i + w : -1;
        if (from >= 0) out[i] = rims[from];
      }
    }
    if (shade) this.shade(out);
    return { w, h, pixels: out, ax: SIDE, ay: h - BELOW, tops, lights: gather(this.glows, this.kinds, w, SIDE, h - BELOW - 1) };
  }

  /** The building's outline thrown a little to the south-east. */
  private shade(out: Uint32Array): void {
    const { w, h } = this;
    const solid = out.slice();
    const ground = h - BELOW - 1;
    for (let y = ground - 11; y < h; y++) {
      for (let x = 1; x < w; x++) {
        const i = y * w + x;
        if (solid[i] !== 0) continue;
        // Follow the light back up: what stands there throws its shadow here.
        let depth = 0;
        for (let k = 1; k <= 3; k++) {
          const px = x - k;
          const py = y - k;
          if (px > 0 && py > 0 && solid[py * w + px] !== 0 && y <= ground + 3) {
            depth = 4 - k;
            break;
          }
        }
        if (depth > 0) out[i] = depth > 1 ? SHADOW_PIXEL : SHADOW_EDGE_PIXEL;
      }
    }
  }
}
