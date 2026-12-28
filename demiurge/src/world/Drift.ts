import { AGES, CRUST, PLOT, ROCK, SEA } from '../engine/config';
import { Noise } from '../engine/Noise';
import type { Rng } from '../engine/Rng';
import { seamsOf, SEAM, type Plate, type PlateMap } from '../planet/Plates';

const NONE = 255;

/** The land as it was when an age began. */
export interface Past {
  /** Years of the calendar when the age ends, and years it lasted. */
  readonly until: number;
  readonly years: number;
  readonly beats: number;
  readonly height: Float32Array;
  readonly rock: Uint8Array;
  map: PlateMap;
  /** Who lived when it began: towns, people, and the greatest town. */
  readonly cities: number;
  readonly people: number;
  readonly greatest: string;
}

/** Plates carry their land with them: it parts, meets, piles up and dives. */
export class Drift {
  /** Plate of every tile. */
  plate: Uint8Array;
  height: Float32Array;
  rock: Uint8Array;
  map: PlateMap;
  private readonly plates: Plate[];
  private readonly offX: Float64Array;
  private readonly offY: Float64Array;
  private nextPlate: Uint8Array;
  private nextHeight: Float32Array;
  private nextRock: Uint8Array;
  private readonly thick: Float32Array;
  private readonly spare: Float32Array;
  private readonly queue: Int32Array;
  private readonly spots: number[] = [];
  private beat = 0;

  constructor(
    past: Past,
    private readonly w: number,
    private readonly h: number,
    private readonly rng: Rng,
  ) {
    const n = w * h;
    this.height = past.height.slice();
    this.rock = past.rock.slice();
    this.map = past.map;
    this.plates = past.map.plates.map((p) => ({ ...p }));
    this.plate = new Uint8Array(n);
    this.nextPlate = new Uint8Array(n);
    this.nextHeight = new Float32Array(n);
    this.nextRock = new Uint8Array(n);
    this.thick = new Float32Array(n);
    this.spare = new Float32Array(n);
    this.queue = new Int32Array(n);
    this.offX = new Float64Array(this.plates.length);
    this.offY = new Float64Array(this.plates.length);
    const { wide, high, plate } = past.map;
    const noise = new Noise(rng);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        // Edges of plates wind like coasts, not along the cells of the map.
        const u = x + noise.fbm(x / 40, y / 40, 4) * AGES.winding;
        const v = y + noise.fbm(x / 40 + 90, y / 40 + 40, 4) * AGES.winding;
        const c = Math.max(0, Math.min(high - 1, (v / PLOT) | 0)) * wide + Math.max(0, Math.min(wide - 1, (u / PLOT) | 0));
        this.plate[y * w + x] = plate[c];
      }
    }
    for (let k = 0; k < AGES.spots; k++) this.spots.push(rng.range(0.25, 0.75) * w, rng.range(0.25, 0.75) * h);
  }

  /** One beat, in pieces: everything moves, the ground rises and sinks at the seams, and fire comes up. */
  *step(): Generator<void> {
    this.steer();
    this.move();
    yield;
    this.survey();
    this.lift();
    this.sag();
    this.fires();
    this.beat++;
  }

  /** Plates turn slowly; one whose land would leave the world comes back. */
  private steer(): void {
    const { w, h, plates, plate, height, rng } = this;
    const count = plates.length;
    const [sx, sy, sum] = [new Float64Array(count), new Float64Array(count), new Float64Array(count)];
    for (let i = 0; i < plate.length; i += 3) {
      if (height[i] < SEA) continue;
      const { [i]: p } = plate;
      sx[p] += i % w;
      sy[p] += (i / w) | 0;
      sum[p]++;
    }
    const { from, back } = AGES.home;
    for (let p = 0; p < count; p++) {
      const a = rng.range(-AGES.turn, AGES.turn);
      let { vx, vy } = plates[p];
      [vx, vy] = [vx * Math.cos(a) - vy * Math.sin(a), vx * Math.sin(a) + vy * Math.cos(a)];
      if (sum[p] > 0) {
        const [x, y] = [sx[p] / sum[p] / w, sy[p] / sum[p] / h];
        if ((x < from && vx < 0) || (x > 1 - from && vx > 0)) vx += (Math.sign(0.5 - x) * Math.abs(vx) - vx) * back;
        if ((y < from && vy < 0) || (y > 1 - from && vy > 0)) vy += (Math.sign(0.5 - y) * Math.abs(vy) - vy) * back;
      }
      plates[p] = { ...plates[p], vx, vy };
    }
  }

  private move(): void {
    const { w, h, plates, plate, height, rock, nextPlate, nextHeight, nextRock, thick, offX, offY } = this;
    const pace = (AGES.stride * w) / 256 / CRUST.drift[1];
    const [stepX, stepY] = [new Int32Array(plates.length), new Int32Array(plates.length)];
    let any = false;
    for (let p = 0; p < plates.length; p++) {
      offX[p] += plates[p].vx * pace;
      offY[p] += plates[p].vy * pace;
      offX[p] -= stepX[p] = Math.round(offX[p]);
      offY[p] -= stepY[p] = Math.round(offY[p]);
      any ||= stepX[p] !== 0 || stepY[p] !== 0;
    }
    if (!any) return;
    nextPlate.fill(NONE);
    thick.fill(0);
    const deep = SEA - AGES.dives;
    for (let i = 0; i < plate.length; i++) {
      const { [i]: p } = plate;
      const x = (i % w) + stepX[p];
      const y = ((i / w) | 0) + stepY[p];
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      const j = y * w + x;
      if (nextPlate[j] !== NONE) {
        // The lower of the two dives. Land is too light for that: it goes into the height of the range.
        const low = Math.min(nextHeight[j], height[i]);
        if (low > deep) thick[j] += (low - deep) * AGES.piles;
        if (nextHeight[j] >= height[i]) continue;
      }
      nextPlate[j] = p;
      nextHeight[j] = height[i];
      nextRock[j] = rock[i];
    }
    this.part(stepX, stepY);
    this.spread();
    [this.plate, this.nextPlate] = [nextPlate, plate];
    [this.height, this.nextHeight] = [nextHeight, height];
    [this.rock, this.nextRock] = [nextRock, rock];
  }

  /** Where plates have parted new floor of the ocean comes up between them. */
  private part(stepX: Int32Array, stepY: Int32Array): void {
    const { w, h, nextPlate: plate, nextHeight: height, nextRock: rock, queue, rng } = this;
    let tail = 0;
    for (let i = 0; i < plate.length; i++) {
      if (plate[i] === NONE) continue;
      const x = i % w;
      const y = (i / w) | 0;
      if ((x > 0 && plate[i - 1] === NONE) || (x < w - 1 && plate[i + 1] === NONE) || (y > 0 && plate[i - w] === NONE) || (y < h - 1 && plate[i + w] === NONE)) queue[tail++] = i;
    }
    for (let head = 0; head < tail; head++) {
      const { [head]: i } = queue;
      const x = i % w;
      const y = (i / w) | 0;
      for (let d = 0; d < 4; d++) {
        const nx = x + (d === 0 ? 1 : d === 1 ? -1 : 0);
        const ny = y + (d === 2 ? 1 : d === 3 ? -1 : 0);
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const j = ny * w + nx;
        if (plate[j] !== NONE) continue;
        plate[j] = plate[i];
        // What comes in from beyond the edge of the world is old floor, what wells up between plates is young.
        const { [plate[i]]: dx } = stepX;
        const { [plate[i]]: dy } = stepY;
        const beyond = nx - dx < 0 || ny - dy < 0 || nx - dx >= w || ny - dy >= h;
        // Land that parts is stretched first: it goes down to the new floor tile by tile, and small rents close.
        const floor = (beyond ? AGES.floor.old : AGES.floor.young) + rng.range(-0.012, 0.012);
        height[j] = height[i] + (floor - height[i]) * AGES.stretch;
        rock[j] = height[j] < SEA - 0.03 ? ROCK.basalt : rock[i];
        queue[tail++] = j;
      }
    }
  }

  /** What was pressed together makes a broad range, not a wall. */
  private spread(): void {
    const { w, h, thick, spare, nextHeight } = this;
    const reach = Math.max(2, Math.round((3 * w) / 256));
    for (let pass = 0; pass < 2; pass++) {
      blurRows(thick, spare, w, h, reach);
      blurColumns(spare, thick, w, h, reach);
    }
    for (let i = 0; i < thick.length; i++) if (thick[i] > 0) nextHeight[i] = Math.min(0.97, nextHeight[i] + thick[i] * (1 - nextHeight[i]) * 1.4);
  }

  /** Reads the cells of the map of plates back from the tiles. */
  private survey(): void {
    const { w, h, plates, plate, height } = this;
    const { wide, high } = this.map;
    const cells = new Uint8Array(wide * high);
    const area = new Int32Array(plates.length);
    const dry = new Int32Array(plates.length);
    for (let c = 0; c < cells.length; c++) {
      const i = Math.min(h - 1, ((c / wide) | 0) * PLOT + PLOT / 2) * w + Math.min(w - 1, (c % wide) * PLOT + PLOT / 2);
      cells[c] = plate[i];
      area[plate[i]]++;
      if (height[i] > SEA) dry[plate[i]]++;
    }
    for (let p = 0; p < plates.length; p++) plates[p] = { ...plates[p], oceanic: dry[p] < area[p] * 0.35, cells: area[p] };
    this.map = seamsOf(wide, high, [...plates], cells, true);
  }

  private lift(): void {
    const { w, h, height, rock, map: { wide, high, lift } } = this;
    const { old, sinks } = AGES.floor;
    const up = AGES.beatYears * AGES.rises;
    const down = AGES.beatYears * AGES.sinks;
    for (let y = 0; y < h; y++) {
      const fy = Math.min(high - 1.001, Math.max(0, (y + 0.5) / PLOT - 0.5));
      const row = (fy | 0) * wide;
      const v = fy - (fy | 0);
      for (let x = 0; x < w; x++) {
        const fx = Math.min(wide - 1.001, Math.max(0, (x + 0.5) / PLOT - 0.5));
        const c = row + (fx | 0);
        const u = fx - (fx | 0);
        const by = (lift[c] * (1 - u) + lift[c + 1] * u) * (1 - v) + (lift[c + wide] * (1 - u) + lift[c + wide + 1] * u) * v;
        const i = y * w + x;
        let at = height[i];
        // The higher a range, the heavier it lies.
        at += by > 0 ? by * up * (1 - at) : by * down;
        if (at < (rock[i] === ROCK.basalt ? SEA - 0.05 : SEA - 0.16)) at += (old - at) * sinks;
        height[i] = at < 0.03 ? 0.03 : at > 0.97 ? 0.97 : at;
      }
    }
  }

  /** A range too heavy for its roots flows out to all sides below, and lifts the land and the shelves around it. */
  private sag(): void {
    const { w, h, height, thick, spare } = this;
    let any = false;
    for (let i = 0; i < height.length; i++) {
      const over = Math.max(0, height[i] - AGES.heavy) * AGES.flows;
      thick[i] = over;
      height[i] -= over;
      any ||= over > 0;
    }
    if (!any) return;
    const reach = Math.max(2, Math.round((AGES.apart * w) / 256));
    for (let pass = 0; pass < 2; pass++) {
      blurRows(thick, spare, w, h, reach);
      blurColumns(spare, thick, w, h, reach);
    }
    for (let i = 0; i < height.length; i++) height[i] += thick[i];
  }

  /** Islands of fire: in rows where ocean floor dives, and in chains where plates pass over a hot spot. */
  private fires(): void {
    const { w, h, rng, map, spots, beat } = this;
    if (rng.chance(AGES.arcs)) {
      const seams: number[] = [];
      for (let c = 0; c < map.seam.length; c++) if (map.seam[c] === SEAM.fold && map.plates[map.plate[c]].oceanic) seams.push(c);
      if (seams.length > 0) {
        const c = rng.pick(seams);
        this.cone(((c % map.wide) + rng.range(-1, 2)) * PLOT, (((c / map.wide) | 0) + rng.range(-1, 2)) * PLOT);
      }
    }
    if (beat % AGES.rest === 0) for (let k = 0; k < spots.length; k += 2) this.cone(Math.min(w - 1, spots[k] + rng.range(-2, 2)), Math.min(h - 1, spots[k + 1] + rng.range(-2, 2)));
  }

  private cone(x: number, y: number): void {
    const { w, h, height, rock, rng } = this;
    const { radius, high } = AGES.cone;
    const r = (rng.range(radius[0], radius[1]) * w) / 256;
    const up = rng.range(high[0], high[1]);
    for (let ty = Math.max(0, Math.floor(y - r)); ty <= Math.min(h - 1, y + r); ty++) {
      for (let tx = Math.max(0, Math.floor(x - r)); tx <= Math.min(w - 1, x + r); tx++) {
        const d = Math.hypot(tx - x, ty - y) / r;
        if (d >= 1) continue;
        const i = ty * w + tx;
        height[i] = Math.min(0.95, height[i] + up * (1 - d) ** 1.5);
        if (d < 0.75) rock[i] = ROCK.basalt;
      }
    }
  }
}

function blurRows(from: Float32Array, to: Float32Array, w: number, h: number, r: number): void {
  const share = 1 / (2 * r + 1);
  for (let y = 0; y < h; y++) {
    let sum = 0;
    for (let x = -r; x < w + r; x++) {
      if (x + r < w) sum += x + r >= 0 ? from[y * w + x + r] : 0;
      if (x - r - 1 >= 0) sum -= from[y * w + x - r - 1];
      if (x >= 0 && x < w) to[y * w + x] = Math.max(0, sum * share);
    }
  }
}

function blurColumns(from: Float32Array, to: Float32Array, w: number, h: number, r: number): void {
  const share = 1 / (2 * r + 1);
  const sum = new Float64Array(w);
  for (let y = -r; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (y + r < h) sum[x] += from[(y + r) * w + x];
      if (y - r - 1 >= 0) sum[x] -= from[(y - r - 1) * w + x];
      if (y >= 0) to[y * w + x] = Math.max(0, sum[x] * share);
    }
  }
}
