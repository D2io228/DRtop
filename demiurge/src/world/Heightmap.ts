import { PRESETS, REFERENCE_AREA, SEA, type PresetId } from '../engine/config';
import { Noise } from '../engine/Noise';
import type { Rng } from '../engine/Rng';
import type { World } from './World';

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Domain warp in noise units: large bends for the outline, small ones for bays. */
const WARP = { broad: 0.3, fine: 0.1 } as const;
/** Where the continental shelf starts to sink, as distance from the center (0.5 = edge). */
const SHELF = { from: 0.3, to: 0.46, depth: 1.4 } as const;
/** Width and depth of the channel between continents, in mask units. */
const STRAIT = { width: 0.45, depth: 0.9 } as const;

interface Blob {
  x: number;
  y: number;
  rx: number;
  ry: number;
  cos: number;
  sin: number;
}

/** Large-scale layout of the land, about -1 (open sea) to 1 (heart of a continent). */
class ContinentMask {
  private readonly blobs: Blob[] = [];
  private readonly straitCos: number;
  private readonly straitSin: number;

  constructor(
    private readonly preset: PresetId,
    rng: Rng,
  ) {
    const count = preset === 'continents' ? rng.int(2, 4) : 1;
    const start = rng.float() * Math.PI * 2;
    for (let i = 0; i < count; i++) {
      const angle = start + ((i + rng.range(-0.18, 0.18)) / count) * Math.PI * 2;
      const away = count === 1 ? rng.range(0, 0.05) : rng.range(0.2, 0.25);
      const radius = count === 1 ? rng.range(0.36, 0.42) : rng.range(0.2, 0.27) * (count === 2 ? 1.25 : 1);
      const stretch = rng.range(0.8, 1.25);
      const turn = rng.float() * Math.PI;
      this.blobs.push({
        x: 0.5 + Math.cos(angle) * away,
        y: 0.5 + Math.sin(angle) * away,
        rx: radius * stretch,
        ry: radius / stretch,
        cos: Math.cos(turn),
        sin: Math.sin(turn),
      });
    }
    const strait = rng.float() * Math.PI * 2;
    this.straitCos = Math.cos(strait);
    this.straitSin = Math.sin(strait);
  }

  at(u: number, v: number): number {
    if (this.preset === 'archipelago') return 0;
    if (this.preset === 'inlandSea') return this.ring(u - 0.5, v - 0.5);
    let best = -1;
    let second = -1;
    for (const b of this.blobs) {
      const dx = u - b.x;
      const dy = v - b.y;
      const px = (dx * b.cos + dy * b.sin) / b.rx;
      const py = (dy * b.cos - dx * b.sin) / b.ry;
      const value = Math.max(-1, 1 - Math.sqrt(px * px + py * py));
      if (value > best) {
        second = best;
        best = value;
      } else if (value > second) second = value;
    }
    // Where two continents would touch, a strait runs along the line between them.
    if (this.blobs.length > 1) best -= STRAIT.depth * (1 - smooth(0, STRAIT.width, best - second));
    return best;
  }

  /** Land around a central sea, opened to the ocean by one strait. */
  private ring(dx: number, dy: number): number {
    const d = Math.sqrt(dx * dx + dy * dy);
    const land = 1 - Math.abs(d - 0.31) / 0.15;
    const along = dx * this.straitCos + dy * this.straitSin;
    const across = Math.abs(dy * this.straitCos - dx * this.straitSin);
    const strait = along > 0 ? 1 - smooth(0.015, 0.06, across) : 0;
    return Math.max(-1, land) - strait * 1.8;
  }
}

/**
 * Domain-warped fBm coasts under a continent mask, cut at the quantile that gives the wanted land
 * share, with ridged mountain belts added on land. Coordinates are normalized by the map size, so
 * one seed gives the same shapes at every size.
 */
export function* raiseContinents(world: World, rng: Rng): Generator<number> {
  const { w, h, height, params } = world;
  const preset = PRESETS[params.preset];
  const mask = new ContinentMask(params.preset, rng);
  const coast = new Noise(rng);
  const relief = new Noise(rng);
  const f = preset.frequency;
  const uplift = new Float32Array(world.size);

  for (let y = 0; y < h; y++) {
    const v = (y + 0.5) / h;
    for (let x = 0; x < w; x++) {
      const u = (x + 0.5) / w;
      // Two layers of warp: the second one bends coordinates that are already bent.
      coast.warp(u * f, v * f, WARP.broad, 2);
      coast.warp(coast.wx, coast.wy, WARP.fine, 3);
      const px = coast.wx;
      const py = coast.wy;
      const shift = 0.35 / f;
      const m = mask.at(u + (px / f - u) * shift * 2, v + (py / f - v) * shift * 2);
      const raw = m * preset.mask + coast.fbm(px, py, 6) * 0.95;
      const i = y * w + x;
      // A rounded, noise-bent falloff keeps land away from the frame before the hard border does.
      const bend = (px / f - u + py / f - v) * 0.5;
      const ex = Math.abs(u - 0.5);
      const ey = Math.abs(v - 0.5);
      const out = Math.cbrt(ex * ex * ex + ey * ey * ey) + bend;
      height[i] = raw - smooth(SHELF.from, SHELF.to, out) * SHELF.depth - (1 - world.borderFade(x, y)) * 3;

      // Belts follow the zero lines of a slow noise field, so they form chains, not blobs.
      const line = 1 - Math.abs(relief.fbm(u * 2.1 + 7.3, v * 2.1 - 3.1, 2)) * 2.6;
      const broken = smooth(-0.35, 0.3, relief.simplex(u * 4.3 - 11.7, v * 4.3 + 5.9));
      const belt = smooth(1 - preset.belts * 1.25, 0.94, line) * broken;
      uplift[i] = belt <= 0 ? 0 : belt * (0.38 + 1.05 * relief.ridged(px * 2.7 + 31, py * 2.7, 5));
    }
    if ((y & 7) === 7) yield (y / h) * 0.9;
  }

  const land = Math.min(0.8, Math.max(0.06, preset.land * (1 - params.seaLevel * 0.55)));
  const { cut, low, high } = quantile(height, 1 - land);
  for (let i = 0; i < world.size; i++) {
    if (height[i] > cut) {
      const t = (height[i] - cut) / (high - cut);
      const base = preset.base * Math.pow(t, 1.15);
      const inland = smooth(0.03, 0.28, t);
      const rise = uplift[i] * inland * preset.mountains * params.mountains;
      height[i] = SEA + (1 - SEA) * Math.min(1, 0.004 + base + rise * (1 - base * 0.6));
    } else {
      const t = (cut - height[i]) / Math.min(cut - low, 2.2);
      height[i] = SEA - 0.001 - (SEA - 0.02) * Math.min(1, Math.pow(t, 1.25) * 1.5);
    }
  }
  yield 0.95;
  smoothLowlands(world);
}

/** Histogram quantile: value below which `share` of the tiles lie. */
function quantile(values: Float32Array, share: number): { cut: number; low: number; high: number } {
  let low = Infinity;
  let high = -Infinity;
  for (let i = 0; i < values.length; i++) {
    low = Math.min(low, values[i]);
    high = Math.max(high, values[i]);
  }
  const bins = new Uint32Array(4096);
  const scale = (bins.length - 1) / (high - low || 1);
  for (let i = 0; i < values.length; i++) bins[((values[i] - low) * scale) | 0]++;
  let sum = 0;
  let bin = 0;
  while (bin < bins.length - 1 && sum + bins[bin] < share * values.length) sum += bins[bin++];
  return { cut: low + bin / scale, low, high };
}

function smoothLowlands(world: World): void {
  const { w, h, height } = world;
  const before = height.slice();
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const land = (before[i] - SEA) / (1 - SEA);
      if (land <= 0 || land > 0.22) continue;
      const mean = (before[i - 1] + before[i + 1] + before[i - w] + before[i + w]) / 4;
      // Never move the coastline itself.
      if (mean > SEA) height[i] += (mean - before[i]) * 0.5 * (1 - land / 0.22);
    }
  }
}

/** How much a count tuned for the L map must shrink on this one. */
export function areaScale(world: World): number {
  return world.size / REFERENCE_AREA;
}
