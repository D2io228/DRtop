import { MEANDER, ROCKS, SEA, WATER } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { hash01 } from '../engine/Rng';
import { DX, DY, type World } from '../world/World';
import { downstream } from '../world/WorldGen';
import { besideLake } from './Relief';

const SOFT = Float32Array.from(ROCKS, ({ hard }) => (1 - hard) / 0.88);

/** The tile whose river runs into this one, the largest of them; -1 = a spring. */
export function sourceOf(world: World, i: number): number {
  const { w, flowDir, water, flow } = world;
  const x = i % w;
  const y = (i / w) | 0;
  let best = -1;
  for (let d = 0; d < 8; d++) {
    const nx = x + DX[d];
    const ny = y + DY[d];
    if (!world.inside(nx, ny)) continue;
    const n = ny * w + nx;
    if (water[n] === WATER.river && flowDir[n] === ((d + 4) & 7) && (best < 0 || flow[n] > flow[best])) best = n;
  }
  return best;
}

/** Eighths of a circle by which the river turns on a tile, -4..3; positive = to the right. */
export function turnAt(world: World, i: number, from: number): number {
  return from < 0 ? 0 : ((world.flowDir[i] - world.flowDir[from] + 12) & 7) - 4;
}

/**
 * Rivers on flat land wander: the water runs against the outer bank of a bend and takes it away, so the bend grows,
 * until its ends meet. Then the river takes the short way, and the old bend stays behind as a lake.
 */
export class Meanders {
  /** Rivers may run elsewhere since the last look. */
  changed = false;
  /** Since the world began. */
  moved = 0;
  cutOff = 0;
  captured = 0;
  /** Bends that have eaten their bank: tile of the river → tile it moves to. */
  private readonly ready = new Map<number, number>();
  /** Tile where the water of each tile of a river reaches the sea, plus 1. */
  private mouth: Int32Array = new Int32Array(0);
  /** Nothing to compare with yet. What rivers do after somebody has shaped the land is no news either. */
  private quiet = true;

  init(world: World): void {
    this.moved = this.cutOff = this.captured = 0;
    this.changed = false;
    this.quiet = true;
    this.ready.clear();
    this.mouth = mouthsOf(world);
  }

  /** The banks of one block lose what the river takes in so many years. */
  gnaw(s: Sim, x0: number, y0: number, x1: number, y1: number, years: number): void {
    const { world, land } = s;
    const { w, water, height, flow, rock } = world;
    const base = s.kit.hydrology.riverThreshold();
    for (let y = Math.max(3, y0); y < Math.min(world.h - 3, y1); y++) {
      for (let x = Math.max(3, x0); x < Math.min(w - 3, x1); x++) {
        const i = y * w + x;
        if (water[i] !== WATER.river || flow[i] < base * MEANDER.flow) continue;
        const out = this.outerBank(world, i);
        if (out < 0 || !this.free(world, out) || besideLake(world, i)) continue;
        const next = downstream(world, i);
        if (next < 0 || water[next] !== WATER.river || Math.abs(height[i] - height[next]) > MEANDER.slope) continue;
        const bite = MEANDER.gnaws * this.swing * SOFT[rock[out]] * Math.min(3, Math.sqrt(flow[i] / base)) * years;
        const to = Math.max(height[i] + MEANDER.left * 0.5, SEA + 0.0009, height[out] - bite);
        if (to < height[out]) land.settle(out, to);
        if (height[out] <= Math.max(height[i], SEA + 0.0005) + MEANDER.left) this.ready.set(i, out);
      }
    }
  }

  /** How hard the water swings at the tile that was looked at last. */
  private swing = 0;

  /** The land beside a river that its water runs against, or -1. */
  private outerBank(world: World, i: number): number {
    const from = sourceOf(world, i);
    if (from < 0) return -1;
    let turn = 0;
    let at = i;
    let up = from;
    for (const weight of MEANDER.lag) {
      if (up < 0) break;
      turn += weight * turnAt(world, at, up);
      at = up;
      up = sourceOf(world, up);
    }
    const { w } = world;
    // On a straight stretch a bar on one side is enough to push the water to the other.
    const straight = Math.abs(turn) < 0.5;
    const side = straight ? (hash01((i % w) >> 3, ((i / w) | 0) >> 3, 1433) < 0.5 ? 1 : -1) : Math.sign(turn);
    this.swing = straight ? MEANDER.straight : Math.min(2.5, Math.abs(turn));
    const d = (world.flowDir[from] + (side > 0 ? 6 : 2)) & 7;
    const out = i + DY[d] * w + DX[d];
    return world.water[out] === WATER.none ? out : -1;
  }

  /** Rivers keep out of the way of what people have built: they line the banks there with stone. */
  private free(world: World, i: number): boolean {
    const { w, building, bank } = world;
    const r = MEANDER.apart;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (building[i + dy * w + dx] !== 0 || bank[i + dy * w + dx] !== 0) return false;
    return true;
  }

  /** Everything that is ready moves over at once, before the rivers are looked for anew. Returns how much has changed. */
  settle(s: Sim): number {
    const { world } = s;
    const { w, water, height } = world;
    let n = 0;
    const touched = new Set<number>();
    for (const [i, out] of this.ready) {
      const from = sourceOf(world, i);
      const next = downstream(world, i);
      if (from < 0 || next < 0 || water[i] !== WATER.river || water[next] !== WATER.river || water[out] !== WATER.none) continue;
      if (touched.has(i) || touched.has(from) || touched.has(next) || touched.has(out)) continue;
      const way = [...stepsTo(w, from, out), out, ...stepsTo(w, out, next)];
      if (way.includes(i) || way.some((k) => water[k] !== WATER.none || !this.free(world, k))) continue;
      const bankHeight = this.bankAround(world, i);
      way.forEach((k, step) => {
        s.land.settle(k, height[from] + ((height[next] - height[from]) * (step + 1)) / (way.length + 1));
        touched.add(k);
      });
      // The inner side of the bend fills with sand.
      s.land.settle(i, Math.max(height[i] + 0.001, bankHeight - 0.001));
      for (const k of [i, from, next]) touched.add(k);
      n++;
    }
    this.ready.clear();
    this.moved += n;
    n += this.shorten(s, touched);
    return n;
  }

  /** Two arms of a bend that have come close: the river breaks through, and the bend becomes a lake. */
  private shorten(s: Sim, touched: Set<number>): number {
    const { world } = s;
    const { w, water, height, flow } = world;
    const base = s.kit.hydrology.riverThreshold() * MEANDER.flow;
    const steps = new Map<number, number>();
    let n = 0;
    for (let i = 0; i < world.size; i++) {
      if (water[i] !== WATER.river || flow[i] < base || touched.has(i)) continue;
      steps.clear();
      const way = [i];
      for (let at = downstream(world, i); at >= 0 && way.length < MEANDER.longest && water[at] === WATER.river && !touched.has(at); at = downstream(world, at)) {
        steps.set(at, way.push(at) - 1);
      }
      let end = -1;
      const x = i % w;
      const y = (i / w) | 0;
      const r = MEANDER.neck;
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          const j = world.inside(x + dx, y + dy) ? i + dy * w + dx : -1;
          const far = steps.get(j) ?? 0;
          if (far >= MEANDER.loop && far > (steps.get(end) ?? 0)) end = j;
        }
      }
      if (end < 0) continue;
      const cut = stepsTo(w, i, end);
      const old = way.slice(1, steps.get(end));
      if (old.length < MEANDER.loop - 2 || cut.some((k) => !this.free(world, k) || touched.has(k) || (water[k] !== WATER.none && !old.includes(k)))) continue;
      const rim = Math.max(...old.map((k) => this.bankAround(world, k)));
      cut.forEach((k, step) => s.land.settle(k, height[i] + ((height[end] - height[i]) * (step + 1)) / (cut.length + 1)));
      old.forEach((k, step) => {
        if (cut.includes(k)) return;
        // Mud closes both ends.
        const plug = step < 2 || step >= old.length - 2;
        s.land.settle(k, plug ? rim : Math.max(SEA + 0.0004, rim - MEANDER.lake));
      });
      for (const k of [...way, ...cut]) touched.add(k);
      this.cutOff++;
      n++;
      const mid = old[old.length >> 1];
      s.events.emit('river.cutoff', 1, { tiles: old.length }, (mid % w) + 0.5, ((mid / w) | 0) + 0.5);
    }
    return n;
  }

  /** Height of the land beside a bed. */
  private bankAround(world: World, i: number): number {
    const { w, water, height } = world;
    let sum = 0;
    let n = 0;
    for (let d = 0; d < 8; d++) {
      const j = i + DY[d] * w + DX[d];
      if (j < 0 || j >= world.size || water[j] !== WATER.none) continue;
      sum += height[j];
      n++;
    }
    return n === 0 ? height[i] + 0.004 : Math.max(height[i] + 0.002, sum / n);
  }

  /** Rivers have been counted anew: has one of them taken the water of another? */
  compare(s: Sim): void {
    const { world } = s;
    this.changed = false;
    const now = mouthsOf(world);
    const { mouth: before } = this;
    const quiet = this.quiet || s.land.shaped;
    this.mouth = now;
    this.quiet = s.land.shaped = false;
    if (quiet || before.length !== now.length) return;
    const { w, flow } = world;
    const worth = s.kit.hydrology.riverThreshold() * MEANDER.worth;
    let best = -1;
    for (let i = 0; i < now.length; i++) {
      if (now[i] === 0 || before[i] === 0 || flow[i] < worth || (best >= 0 && flow[i] <= flow[best])) continue;
      const [a, b] = [now[i] - 1, before[i] - 1];
      if (Math.hypot((a % w) - (b % w), ((a / w) | 0) - ((b / w) | 0)) >= MEANDER.captured) best = i;
    }
    if (best < 0) return;
    this.captured++;
    s.events.emit('river.captured', 2, {}, (best % w) + 0.5, ((best / w) | 0) + 0.5);
  }
}

/** Tiles between two others, in steps to all eight sides, without either of them. */
function stepsTo(w: number, from: number, to: number): number[] {
  const way: number[] = [];
  let x = from % w;
  let y = (from / w) | 0;
  const tx = to % w;
  const ty = (to / w) | 0;
  while (true) {
    x += Math.sign(tx - x);
    y += Math.sign(ty - y);
    if (x === tx && y === ty) return way;
    way.push(y * w + x);
  }
}

/** Where the water of every river tile ends, plus 1. */
function mouthsOf(world: World): Int32Array {
  const { size, water } = world;
  const mouth = new Int32Array(size);
  const way: number[] = [];
  for (let start = 0; start < size; start++) {
    if (water[start] !== WATER.river || mouth[start] !== 0) continue;
    way.length = 0;
    let at = start;
    let end = start;
    while (at >= 0 && water[at] !== WATER.ocean && mouth[at] === 0 && way.length < size) {
      way.push(at);
      end = at;
      at = downstream(world, at);
    }
    const found = at >= 0 && mouth[at] !== 0 ? mouth[at] : end + 1;
    for (const k of way) mouth[k] = found;
  }
  return mouth;
}
