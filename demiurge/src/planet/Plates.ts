import { CRUST, PLOT, ROCKS } from '../engine/config';
import type { Rng } from '../engine/Rng';
import { Heap } from '../world/Heap';
import { landHeight, type World } from '../world/World';

export interface Plate {
  /** Tiles per year. */
  readonly vx: number;
  readonly vy: number;
  /** Most of it lies under the sea: it dives below the others. */
  readonly oceanic: boolean;
  readonly cells: number;
}

/** What two plates do to each other. Part of the save format: only append. */
export const SEAM = { none: 0, fold: 1, rift: 2, slip: 3 } as const;

/** One value per cell of PLOT × PLOT tiles. */
export interface PlateMap {
  readonly wide: number;
  readonly high: number;
  readonly plates: Plate[];
  readonly plate: Uint8Array;
  readonly seam: Uint8Array;
  /** Tiles per year by which the two sides move past or toward each other. */
  readonly rate: Float32Array;
  /** Height units per year that the ground rises. */
  readonly lift: Float32Array;
}

const SIDES = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const;

/** Plates grow from their seeds over the cells; high ground slows them down, so they meet at the ranges. */
function grow(wide: number, high: number, ground: Float32Array, rng: Rng, count: number): Uint8Array {
  const cells = wide * high;
  const plate = new Uint8Array(cells).fill(255);
  const cost = new Float32Array(cells).fill(Infinity);
  const heap = new Heap(cells * 4);
  const seeds: number[] = [];
  for (let k = 0; k < count; k++) {
    let best = 0;
    let far = -1;
    // Far from the others, or else some plates would be slivers.
    for (let t = 0; t < 12; t++) {
      const c = rng.int(0, cells - 1);
      const d = Math.min(...seeds.map((o) => Math.hypot((o % wide) - (c % wide), ((o / wide) | 0) - ((c / wide) | 0))), wide);
      if (d > far) [best, far] = [c, d];
    }
    seeds.push(best);
    cost[best] = 0;
    plate[best] = k;
    heap.push(0, best);
  }
  const done = new Uint8Array(cells);
  while (heap.size > 0) {
    const c = heap.pop();
    if (done[c] !== 0) continue;
    done[c] = 1;
    for (const [dx, dy] of SIDES) {
      const x = (c % wide) + dx;
      const y = ((c / wide) | 0) + dy;
      if (x < 0 || y < 0 || x >= wide || y >= high) continue;
      const n = y * wide + x;
      const next = cost[c] + 1 + Math.max(0, landHeight(ground[n]) - 0.25) * CRUST.ridge + rng.float() * 0.8;
      if (next >= cost[n]) continue;
      cost[n] = next;
      plate[n] = plate[c];
      heap.push(next, n);
    }
  }
  return plate;
}

/** The plates of a world: drawn from its seed and its mountains, so that they explain what is there. */
export function platesOf(world: World, rng: Rng): PlateMap {
  const wide = Math.ceil(world.w / PLOT);
  const high = Math.ceil(world.h / PLOT);
  const cells = wide * high;
  const ground = new Float32Array(cells);
  for (let c = 0; c < cells; c++) {
    const x = Math.min(world.w - 1, (c % wide) * PLOT + PLOT / 2);
    const y = Math.min(world.h - 1, ((c / wide) | 0) * PLOT + PLOT / 2);
    ground[c] = world.height[y * world.w + x];
  }
  const count = CRUST.plates + Math.round(cells / CRUST.perCells);
  const plate = grow(wide, high, ground, rng, count);
  const area = new Int32Array(count);
  const dry = new Int32Array(count);
  let mean = 0;
  for (let c = 0; c < cells; c++) {
    area[plate[c]]++;
    if (landHeight(ground[c]) > 0) dry[plate[c]]++;
    mean += ground[c] / cells;
  }

  // Of many ways to drift, the one that presses where it is high and parts where it is deep.
  const pairs: number[] = [];
  for (let c = 0; c < cells; c++) {
    if (c % wide < wide - 1 && plate[c] !== plate[c + 1]) pairs.push(c, c + 1, 0);
    if (c + wide < cells && plate[c] !== plate[c + wide]) pairs.push(c, c + wide, 1);
  }
  let drifts: [number, number][] = [];
  let best = -Infinity;
  for (let t = 0; t < CRUST.tries; t++) {
    const tried = Array.from({ length: count }, (): [number, number] => {
      const a = rng.range(0, Math.PI * 2);
      const v = rng.range(CRUST.drift[0], CRUST.drift[1]);
      return [Math.cos(a) * v, Math.sin(a) * v];
    });
    let score = 0;
    for (let k = 0; k < pairs.length; k += 3) {
      const [a, b, axis] = [pairs[k], pairs[k + 1], pairs[k + 2]];
      score += (tried[plate[a]][axis] - tried[plate[b]][axis]) * ((ground[a] + ground[b]) / 2 - mean);
    }
    if (score > best) [best, drifts] = [score, tried];
  }
  const plates = drifts.map(([vx, vy], k): Plate => ({ vx, vy, oceanic: dry[k] < area[k] * 0.35, cells: area[k] }));

  return seamsOf(wide, high, plates, plate);
}

/** What the plates do to each other as they lie and move now. `even`: a seam that winds counts by its general course, not cell by cell. */
export function seamsOf(wide: number, high: number, plates: Plate[], plate: Uint8Array, even = false): PlateMap {
  const cells = wide * high;
  const pairs: number[] = [];
  for (let c = 0; c < cells; c++) {
    if (c % wide < wide - 1 && plate[c] !== plate[c + 1]) pairs.push(c, c + 1, 0);
    if (c + wide < cells && plate[c] !== plate[c + wide]) pairs.push(c, c + wide, 1);
  }
  const seam = new Uint8Array(cells);
  const rate = new Float32Array(cells);
  const push = new Float32Array(cells);
  const met = new Uint8Array(cells);
  for (let k = 0; k < pairs.length; k += 3) {
    const [a, b, axis] = [pairs[k], pairs[k + 1], pairs[k + 2]];
    const [p, q] = [plates[plate[a]], plates[plate[b]]];
    const dx = p.vx - q.vx;
    const dy = p.vy - q.vy;
    const closing = axis === 0 ? dx : dy;
    for (const c of [a, b]) {
      push[c] += closing;
      rate[c] += Math.hypot(dx, dy);
      met[c]++;
    }
  }
  for (let c = 0; c < cells; c++) {
    if (met[c] === 0) continue;
    push[c] = even ? closing(wide, high, plates, plate, c) : push[c] / met[c];
    rate[c] /= met[c];
    seam[c] = Math.abs(push[c]) < rate[c] * 0.35 ? SEAM.slip : push[c] > 0 ? SEAM.fold : SEAM.rift;
  }
  return { wide, high, plates, plate, seam, rate, lift: liftOf(wide, high, plates, plate, push) };
}

/** How fast the plate of a cell runs into the neighbor it has most of around here; the way there is that from its cells to the other's. */
function closing(wide: number, high: number, plates: Plate[], plate: Uint8Array, c: number): number {
  const { [c]: own } = plate;
  const cx = c % wide;
  const cy = (c / wide) | 0;
  const count = new Int32Array(plates.length);
  const [sx, sy] = [new Int32Array(plates.length), new Int32Array(plates.length)];
  for (let y = Math.max(0, cy - 3); y <= Math.min(high - 1, cy + 3); y++) {
    for (let x = Math.max(0, cx - 3); x <= Math.min(wide - 1, cx + 3); x++) {
      const { [y * wide + x]: p } = plate;
      count[p]++;
      sx[p] += x;
      sy[p] += y;
    }
  }
  let other = -1;
  for (let p = 0; p < count.length; p++) if (p !== own && count[p] > 0 && (other < 0 || count[p] > count[other])) other = p;
  if (other < 0) return 0;
  const nx = sx[other] / count[other] - sx[own] / count[own];
  const ny = sy[other] / count[other] - sy[own] / count[own];
  return ((plates[own].vx - plates[other].vx) * nx + (plates[own].vy - plates[other].vy) * ny) / Math.max(0.1, Math.hypot(nx, ny));
}

/** Seams lift or lower a strip beside them; a plate that dives draws its own edge down and pushes the other one up. */
function liftOf(wide: number, high: number, plates: Plate[], plate: Uint8Array, push: Float32Array): Float32Array {
  const lift = new Float32Array(wide * high);
  const { reach, lifts, sinks } = CRUST;
  for (let c = 0; c < push.length; c++) {
    if (push[c] === 0) continue;
    const cx = c % wide;
    const cy = (c / wide) | 0;
    for (let y = Math.max(0, cy - reach); y <= Math.min(high - 1, cy + reach); y++) {
      for (let x = Math.max(0, cx - reach); x <= Math.min(wide - 1, cx + reach); x++) {
        const n = y * wide + x;
        const near = Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / (reach * 0.9));
        const other = plate[n] !== plate[c];
        const dives = push[c] > 0 && plates[plate[n]].oceanic && (other ? !plates[plate[c]].oceanic : true);
        const by = push[c] > 0 ? push[c] * lifts * (dives ? -0.25 : 1) : push[c] * sinks;
        // Cells of a seam lie side by side: the strongest one decides, not the sum of them.
        if (Math.abs(by * near) > Math.abs(lift[n])) lift[n] = by * near;
      }
    }
  }
  return lift;
}

export const strengthOf = (rock: number): number => ROCKS[rock].bears;
