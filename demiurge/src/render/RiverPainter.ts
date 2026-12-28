import { fallAt } from '../planet/Falls';
import { HYDRO, REFERENCE_AREA, RIVER_LOOK, WATER } from '../engine/config';
import { hash01 } from '../engine/Rng';
import { DX, DY, NO_FLOW, type World } from '../world/World';
import { BAYER_4 } from './dither';

/** What the painter leaves in the buffer; higher values win. */
export const RIVER = { none: 0, bank: 1, edge: 2, body: 3, deep: 4, plume: 5, fall: 6 } as const;

/** A river tile as one piece of a Catmull-Rom curve through tile centers in flow order. */
export class RiverCurve {
  /** Control points in tiles, and the half widths at both ends in tiles. */
  readonly px = new Float32Array(4);
  readonly py = new Float32Array(4);
  r0 = 0;
  r1 = 0;
  /** The curve runs into a lake or the sea. */
  mouth = false;
  x = 0;
  y = 0;

  /** Returns false if the tile holds no drawable river. */
  load(world: World, i: number): boolean {
    if (world.water[i] !== WATER.river) return false;
    const next = follow(world, i);
    if (next < 0) return false;
    this.mouth = world.water[next] !== WATER.river;
    this.place(world, 1, i, true);
    this.place(world, 2, next, !this.mouth);
    const before = mainSource(world, i);
    if (before >= 0) this.place(world, 0, before, true);
    else this.mirror(0, 1, 2);
    const after = this.mouth ? -1 : follow(world, next);
    if (after >= 0) this.place(world, 3, after, world.water[after] === WATER.river);
    else this.mirror(3, 2, 1);
    // A spring starts as a thread.
    this.r0 = before < 0 ? 0.08 : halfWidth(world, i);
    this.r1 = this.mouth ? halfWidth(world, i) * 1.7 : halfWidth(world, next);
    return true;
  }

  /** Point on the curve at t in [0, 1] → `x`, `y`. */
  at(t: number): void {
    const { px, py } = this;
    const t2 = t * t;
    const t3 = t2 * t;
    const a = -0.5 * t3 + t2 - 0.5 * t;
    const b = 1.5 * t3 - 2.5 * t2 + 1;
    const c = -1.5 * t3 + 2 * t2 + 0.5 * t;
    const d = 0.5 * t3 - 0.5 * t2;
    this.x = a * px[0] + b * px[1] + c * px[2] + d * px[3];
    this.y = a * py[0] + b * py[1] + c * py[2] + d * py[3];
  }

  private place(world: World, slot: number, i: number, jitter: boolean): void {
    const x = i % world.w;
    const y = (i / world.w) | 0;
    const sway = jitter ? RIVER_LOOK.jitter / 8 : 0;
    this.px[slot] = x + 0.5 + (hash01(x, y, 61) - 0.5) * 2 * sway;
    this.py[slot] = y + 0.5 + (hash01(x, y, 67) - 0.5) * 2 * sway;
  }

  private mirror(slot: number, center: number, other: number): void {
    this.px[slot] = 2 * this.px[center] - this.px[other];
    this.py[slot] = 2 * this.py[center] - this.py[other];
  }
}

function follow(world: World, i: number): number {
  const d = world.flowDir[i];
  if (d === NO_FLOW) return -1;
  const x = (i % world.w) + DX[d];
  const j = i + DY[d] * world.w + DX[d];
  return x < 0 || x >= world.w || j < 0 || j >= world.size ? -1 : j;
}

/** The strongest river tile that flows into this one. */
function mainSource(world: World, i: number): number {
  let best = -1;
  let most = 0;
  const x = i % world.w;
  for (let d = 0; d < 8; d++) {
    const j = i + DY[d] * world.w + DX[d];
    const nx = x + DX[d];
    if (nx < 0 || nx >= world.w || j < 0 || j >= world.size) continue;
    if (world.flowDir[j] !== ((d + 4) & 7) || world.water[j] === WATER.none) continue;
    if (world.flow[j] <= most) continue;
    most = world.flow[j];
    best = j;
  }
  return best;
}

/** Width grows with the square root of the flow; returned as half of it, in tiles. */
export function halfWidth(world: World, i: number): number {
  const threshold = (HYDRO.riverFlow * world.size) / REFERENCE_AREA;
  const strength = Math.sqrt(world.flow[i] / threshold);
  const width = RIVER_LOOK.minWidth + (strength - 1) * RIVER_LOOK.growth;
  return Math.min(RIVER_LOOK.maxWidth, Math.max(RIVER_LOOK.minWidth, width)) / 16;
}

const curve = new RiverCurve();

/** Stamps the rivers around a chunk into a buffer of native pixels whose origin is (x0, y0) tiles. */
export function paintRivers(
  world: World,
  out: Uint8Array,
  side: number,
  np: number,
  originX: number,
  originY: number,
): boolean {
  out.fill(RIVER.none);
  let any = false;
  const tiles = side / np;
  const fromX = Math.max(0, Math.floor(originX) - 2);
  const fromY = Math.max(0, Math.floor(originY) - 2);
  const toX = Math.min(world.w - 1, Math.ceil(originX + tiles) + 2);
  const toY = Math.min(world.h - 1, Math.ceil(originY + tiles) + 2);
  const steps = RIVER_LOOK.samples;
  for (let y = fromY; y <= toY; y++) {
    for (let x = fromX; x <= toX; x++) {
      const i = y * world.w + x;
      if (world.water[i] !== WATER.river || !curve.load(world, i)) continue;
      any = true;
      const falls = fallAt(world, i) > 0;
      const run = curve.mouth ? steps + RIVER_LOOK.plume : steps;
      for (let k = 0; k <= run; k++) {
        const t = k / steps;
        curve.at(Math.min(1, t));
        let cx = curve.x;
        let cy = curve.y;
        if (t > 1) {
          // Beyond the mouth the plume goes on straight ahead.
          cx += (curve.px[2] - curve.px[1]) * (t - 1);
          cy += (curve.py[2] - curve.py[1]) * (t - 1);
        }
        const r = (curve.r0 + (curve.r1 - curve.r0) * Math.min(1.4, t)) * np;
        // Fresh water thins out in the sea, the farther the more.
        const fresh = curve.mouth && t > 0.55 ? 1 - Math.max(0, k - steps * 0.8) / (steps * 0.2 + RIVER_LOOK.plume) : 0;
        stamp(out, side, (cx - originX) * np, (cy - originY) * np, r, fresh, np, originX * np, originY * np, falls && t > 0.3 && t < 0.85);
      }
    }
  }
  return any;
}

function stamp(out: Uint8Array, side: number, cx: number, cy: number, r: number, fresh: number, np: number, left: number, top: number, falls: boolean): void {
  const bank = r + (np > 4 ? 1.1 : 0.7);
  const x0 = Math.max(0, Math.floor(cx - bank));
  const x1 = Math.min(side - 1, Math.ceil(cx + bank));
  const y0 = Math.max(0, Math.floor(cy - bank));
  const y1 = Math.min(side - 1, Math.ceil(cy + bank));
  const r2 = Math.max(0.3, r * r);
  const inner = Math.max(0, r - 1);
  const deep = r - np * 0.22;
  for (let y = y0; y <= y1; y++) {
    const dy = y + 0.5 - cy;
    for (let x = x0; x <= x1; x++) {
      const dx = x + 0.5 - cx;
      const d = dx * dx + dy * dy;
      let value: number;
      if (d > r2) {
        if (d > bank * bank) continue;
        value = RIVER.bank;
      } else if (fresh > 0) value = fresh * (1.3 - (1.1 * d) / r2) > (BAYER_4[(((y + top) & 3) << 2) | ((x + left) & 3)] + 0.5) / 16 ? RIVER.plume : RIVER.body;
      else if (falls && d < Math.max(0.6, inner * inner) && ((x + left) * 5 + ((y + top) >> 1) * 3) % 7 !== 0) value = RIVER.fall;
      else if (deep > 0.8 && d < deep * deep) value = RIVER.deep;
      else value = d < inner * inner || r < 1.6 ? RIVER.body : RIVER.edge;
      const p = y * side + x;
      if (out[p] < value) out[p] = value;
    }
  }
}
