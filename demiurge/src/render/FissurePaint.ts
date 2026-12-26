import type { Fissure } from '../sim/Fissures';
import { hash01, Rng } from '../engine/Rng';
import { BAYER_4 } from './dither';
import { tiledNoise } from './GroundTextures';
import { hexToPixel, INK_PIXEL, ramp } from './Palette';

/** Tiles of room around a crack in its picture. */
export const MARGIN = 1;

const SOIL = ramp('soil');
const ROCK = ramp('rock');
const BASALT = ramp('basalt');
const LAVA = ramp('lava');
const TIMBER = ramp('timber');
const LIP = hexToPixel(SOIL.hex[4], 215);
const LEE = hexToPixel(SOIL.hex[0], 190);
/** What lies in the crack: at first the dark, later earth that has fallen in. */
const FLOOR = [SOIL.pixels[2], SOIL.pixels[1], SOIL.pixels[0], INK_PIXEL] as const;
const WALL = [SOIL.pixels[2], SOIL.pixels[1], SOIL.pixels[1], BASALT.pixels[1]] as const;

/** Paints a crack as far as it has run (`front`, in tiles), `gape` 0..1 wide, with `glow` 0..1 in the deep. */
export function paintFissure(canvas: HTMLCanvasElement, f: Fissure, n: number, front: number, gape: number, glow: number): { x: number; y: number } {
  const { xs, ys, wide, far } = f;
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let k = 0; k < xs.length; k++) {
    x0 = Math.min(x0, xs[k]);
    y0 = Math.min(y0, ys[k]);
    x1 = Math.max(x1, xs[k]);
    y1 = Math.max(y1, ys[k]);
  }
  x0 = Math.floor(x0) - MARGIN;
  y0 = Math.floor(y0) - MARGIN;
  const w = (Math.ceil(x1) + MARGIN - x0) * n;
  const h = (Math.ceil(y1) + MARGIN - y0) * n;
  canvas.width = w;
  canvas.height = h;
  // Depth below the lip in pixels, for every pixel near the line; negative outside.
  const depth = new Float32Array(w * h).fill(-9);
  for (let k = 0; k + 1 < xs.length && far[k] <= front; k++) {
    const [ax, ay] = [(xs[k] - x0) * n, (ys[k] - y0) * n];
    const [bx, by] = [(xs[k + 1] - x0) * n, (ys[k + 1] - y0) * n];
    const steps = Math.ceil(Math.hypot(bx - ax, by - ay) * 2);
    // Its tip is still opening.
    const fresh = Math.min(1, (front - far[k]) / 1.6);
    for (let m = 0; m < steps; m++) {
      const t = m / steps;
      const [cx, cy] = [ax + (bx - ax) * t, ay + (by - ay) * t];
      const half = Math.max(gape > 0.25 ? 0.62 : 0.3, (wide[k] + (wide[k + 1] - wide[k]) * t) * n * gape * fresh);
      const r = Math.ceil(half + 1.5);
      for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(h - 1, cy + r); y++) {
        for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(w - 1, cx + r); x++) {
          const d = half - Math.hypot(x + 0.5 - cx, y + 0.5 - cy) + (hash01(x, y, 1423) - 0.5) * Math.min(1.3, half * 0.9);
          if (d > depth[y * w + x]) depth[y * w + x] = d;
        }
      }
    }
  }
  const data = new ImageData(w, h);
  const pixels = new Uint32Array(data.data.buffer);
  const old = Math.min(3, Math.floor(gape * 4));
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      if (depth[i] > 0) {
        // The wall that looks to the north-west still gets some light.
        const wall = depth[i + 1] <= 0 || depth[i + w] <= 0;
        // Fire shows only in the deepest places, and not everywhere.
        const open = depth[i] / n - 0.07 + (tiledNoise(x + x0 * n, y + y0 * n, 3 * n, 1427) - 0.5) * 0.3;
        const heat = glow === 0 ? 0 : glow * open * 11 + (BAYER_4[((y & 3) << 2) | (x & 3)] - 7.5) / 13;
        pixels[i] = wall ? WALL[old] : heat > 0.7 ? LAVA.pixels[heat > 3.1 ? 3 : heat > 2.2 ? 2 : heat > 1.3 ? 1 : 0] : FLOOR[old];
      } else if (depth[i + 1] > 0 || depth[i + w] > 0) pixels[i] = LIP;
      else if ((depth[i - 1] > 0 || depth[i - w] > 0) && gape > 0.4) pixels[i] = LEE;
    }
  }
  canvas.getContext('2d')?.putImageData(data, 0, 0);
  return { x: x0, y: y0 };
}

export const RUBBLE = { variants: 10, w: 15, h: 8 } as const;

/** Stones, bricks and a broken beam. */
export function paintRubble(variant: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = RUBBLE.w;
  canvas.height = RUBBLE.h;
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  const rng = new Rng(7411 + variant * 13);
  const put = (x: number, y: number, w: number, h: number, color: string): void => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  if (variant % 3 === 0) {
    const [bx, by] = [rng.int(1, 6), rng.int(2, 4)];
    for (let k = 0; k < 6; k++) {
      put(bx + k, by + (k >> 1) + 1, 1, 1, TIMBER.hex[0]);
      put(bx + k, by + (k >> 1), 1, 1, TIMBER.hex[k === 0 ? 4 : 3]);
    }
  }
  const n = rng.int(4, 8);
  for (let k = 0; k < n; k++) {
    // Denser in the middle.
    const x = Math.round(RUBBLE.w / 2 - 1 + (rng.float() + rng.float() - 1) * 6);
    const y = Math.round(RUBBLE.h / 2 + (rng.float() + rng.float() - 1) * 3);
    const large = rng.float() < 0.45;
    const stone = rng.float() < 0.7 ? ROCK : TIMBER;
    if (large) {
      put(x, y, 2, 2, stone.hex[2]);
      put(x, y, 1, 1, stone.hex[4]);
      put(x + 1, y + 1, 1, 1, stone.hex[0]);
    } else put(x, y, 1, 1, stone.hex[rng.int(1, 3)]);
  }
  return canvas;
}
