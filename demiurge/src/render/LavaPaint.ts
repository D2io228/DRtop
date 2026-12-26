import { LAVA } from '../engine/config';
import { hash01 } from '../engine/Rng';
import type { World } from '../world/World';
import { BAYER_4 } from './dither';
import { tiledNoise } from './GroundTextures';
import { HIGHLIGHT_PIXEL, ramp } from './Palette';

/** Pixels after which the patterns repeat, 8 to a tile. */
const SIDE = 128;
const MASK = SIDE - 1;
const PLATE = 8;

/** Patterns of the crust and of the swirls below it, made once. */
interface Patterns {
  /** How far a pixel is from the seam of its plate, 0..255, and how willing that plate is to form. */
  readonly seam: Uint8Array;
  readonly will: Uint8Array;
  /** Light on a plate: 0 shade, 1 plain, 2 lit from the north-west. */
  readonly relief: Uint8Array;
  readonly swirl: Uint8Array;
}
let patterns: Patterns | null = null;

/** Plates are the cells around scattered points; where two of them meet the crust stays open. */
function makePatterns(): Patterns {
  const [seam, will, relief, swirl] = [new Uint8Array(SIDE * SIDE), new Uint8Array(SIDE * SIDE), new Uint8Array(SIDE * SIDE), new Uint8Array(SIDE * SIDE)];
  const n = SIDE / PLATE;
  const wrap = (v: number): number => ((v % n) + n) % n;
  for (let y = 0; y < SIDE; y++) {
    for (let x = 0; x < SIDE; x++) {
      const px = x + (tiledNoise(x, y, 8, 1301, SIDE) - 0.5) * 7;
      const py = y + (tiledNoise(x, y, 8, 1303, SIDE) - 0.5) * 7;
      const [cx, cy] = [Math.floor(px / PLATE), Math.floor(py / PLATE)];
      let [near, next, cell] = [Infinity, Infinity, 0];
      for (let gy = cy - 1; gy <= cy + 1; gy++) {
        for (let gx = cx - 1; gx <= cx + 1; gx++) {
          const [wx, wy] = [wrap(gx), wrap(gy)];
          const d = Math.hypot((gx + hash01(wx, wy, 1307)) * PLATE - px, ((gy + hash01(wx, wy, 1319)) * PLATE - py) * 1.25);
          if (d < near) [near, next, cell] = [d, near, wy * n + wx];
          else if (d < next) next = d;
        }
      }
      const i = y * SIDE + x;
      seam[i] = Math.min(255, (next - near) * 40);
      will[i] = Math.floor(hash01(cell, 7, 1321) * 255);
      swirl[i] = Math.floor((tiledNoise(x, y, 16, 1327, SIDE) * 0.6 + tiledNoise(x, y, 8, 1361, SIDE) * 0.4) * 255);
    }
  }
  for (let y = 0; y < SIDE; y++) {
    for (let x = 0; x < SIDE; x++) {
      const i = y * SIDE + x;
      const rise = seam[i] - seam[(((y - 1) & MASK) * SIDE) | ((x - 1) & MASK)];
      relief[i] = rise > 26 ? 2 : rise < -26 ? 0 : 1;
    }
  }
  return { seam, will, relief, swirl };
}

/** Makes the patterns before the first lava runs. */
export const warmLava = (): Patterns => (patterns ??= makePatterns());

const px = (id: 'basalt' | 'lava' | 'ember', step: number): number => ramp(id).pixels[step];
const CRUST = Uint32Array.of(px('basalt', 0), px('basalt', 1), px('basalt', 2));
/** From a dull glow to white heat. */
const HEAT = Uint32Array.of(px('lava', 0), px('lava', 0), px('lava', 1), px('lava', 2), px('lava', 3), px('ember', 2), px('ember', 3), px('ember', 4), HIGHLIGHT_PIXEL);
const HOTTEST = HEAT.length - 1;
const RIM = ((px('basalt', 0) & 0xffffff) | (150 << 24)) >>> 0;
const FAR = Uint32Array.of(px('basalt', 1), px('lava', 0), px('lava', 1), px('lava', 2), px('lava', 3), px('ember', 2), px('ember', 4));

/** Cycles of the light per unit of height, and per second: fronts run downhill. */
const BANDS = 26;
const PACE = 0.95;

/** Between two waves of light: bright front, long tail. */
function front(phase: number): number {
  const f = phase - Math.floor(phase);
  return (1 - f) * (1 - f);
}

/**
 * Paints the lava of `tiles`² tiles from (tx, ty) on, `n` pixels to a tile, into `out` (cleared before).
 * Its shape, its heat and its surface run smoothly from tile to tile, so no edge of a tile shows.
 */
export function paintLava(out: Uint32Array, n: number, tiles: number, tx: number, ty: number, world: World, thick: (i: number) => number, time: number): void {
  out.fill(0);
  if (n === 1) paintFar(out, tiles, tx, ty, world, thick, time);
  else paintNear(out, n, tiles, tx, ty, world, thick, time);
}

/** How far a tile of lava bulges: no two alike, or its edge would follow the grid. */
const body = (heat: number, x: number, y: number): number => (heat === 0 ? 0 : 0.72 + 0.56 * hash01(x, y, 1433));

/** One pixel to a tile: a spark with its own pulse. */
function paintFar(out: Uint32Array, tiles: number, tx: number, ty: number, { w, h, lava, height }: World, thick: (i: number) => number, time: number): void {
  const x1 = Math.min(tiles, w - tx);
  const y1 = Math.min(tiles, h - ty);
  for (let y = 0; y < y1; y++) {
    for (let x = 0; x < x1; x++) {
      const i = (ty + y) * w + tx + x;
      if (lava[i] === 0) continue;
      const heat = lava[i] / 255;
      const wave = front((height[i] + thick(i)) * BANDS + hash01(tx + x, ty + y, 1367) * 0.5 + time * PACE);
      const level = heat < LAVA.crust ? (hash01(tx + x, ty + y, 1373) < heat * 1.6 ? 1 : 0) : 1 + (heat - LAVA.crust) * 5.4 + wave * 1.6;
      out[y * tiles + x] = FAR[Math.min(FAR.length - 1, Math.floor(level))];
    }
  }
}

function paintNear(out: Uint32Array, n: number, tiles: number, tx: number, ty: number, world: World, thick: (i: number) => number, time: number): void {
  const { w, h, lava, height } = world;
  const { seam, will, relief, swirl } = warmLava();
  const side = tiles * n;
  const half = n / 2;
  const grain = 8 / n;
  const beat = time * PACE;
  // Squares between the centers of four tiles: what lies at their corners is mixed inside.
  for (let cy = -1; cy < tiles; cy++) {
    const y0 = Math.max(0, Math.min(h - 1, ty + cy));
    const y1 = Math.max(0, Math.min(h - 1, ty + cy + 1));
    for (let cx = -1; cx < tiles; cx++) {
      const x0 = Math.max(0, Math.min(w - 1, tx + cx));
      const x1 = Math.max(0, Math.min(w - 1, tx + cx + 1));
      const [a, b, c, d] = [y0 * w + x0, y0 * w + x1, y1 * w + x0, y1 * w + x1];
      const [la, lb, lc, ld] = [lava[a], lava[b], lava[c], lava[d]];
      if ((la | lb | lc | ld) === 0) continue;
      const [pa, pb, pc, pd] = [body(la, x0, y0), body(lb, x1, y0), body(lc, x0, y1), body(ld, x1, y1)];
      const [sa, sb, sc, sd] = [height[a] + thick(a), height[b] + thick(b), height[c] + thick(c), height[d] + thick(d)];
      for (let k = 0; k < n; k++) {
        const py = cy * n + half + k;
        if (py < 0 || py >= side) continue;
        const v = (k + 0.5) / n;
        const row = (((ty * n + py) * grain) & MASK) * SIDE;
        for (let m = 0; m < n; m++) {
          const px = cx * n + half + m;
          if (px < 0 || px >= side) continue;
          const u = (m + 0.5) / n;
          const wd = u * v;
          const wb = u - wd;
          const wc = v - wd;
          const wa = 1 - u - wc;
          const p = row | (((tx * n + px) * grain) & MASK);
          const wild = swirl[p] / 255;
          const cover = pa * wa + pb * wb + pc * wc + pd * wd + (wild - 0.5) * 0.62;
          if (cover < 0.36) continue;
          const at = py * side + px;
          if (cover < 0.45) {
            out[at] = RIM;
            continue;
          }
          const heat = (la * wa + lb * wb + lc * wc + ld * wd) / 255;
          const wave = front((sa * wa + sb * wb + sc * wc + sd * wd) * BANDS + wild * 1.7 + beat);
          const gap = seam[p] / 255;
          // Cold plates grow from their middle until only the seams are open, and then those close, too.
          const cold = 1.08 - heat * 1.18;
          const closed = gap + (will[p] / 255) * 0.5 - wave * 0.16;
          const line = 1.36 - cold * 1.45;
          if (closed > line) {
            const seamGlow = heat > LAVA.crust * 0.5 && closed < line + 0.07;
            out[at] = seamGlow ? HEAT[1] : CRUST[relief[p]];
            continue;
          }
          const dither = (BAYER_4[((py & 3) << 2) | (px & 3)] - 7.5) / 22;
          const level = heat * 4.7 + wave * 2.3 * Math.min(1, heat * 1.6) - gap * 1.1 + dither;
          out[at] = HEAT[level <= 0 ? 0 : level >= HOTTEST ? HOTTEST : Math.floor(level)];
        }
      }
    }
  }
}
