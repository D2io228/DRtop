import { CHUNK, MEANDER, RELIEF, ROAD, ROCKS, SEA, TICKS_PER_YEAR, WARMTH, WATER } from '../engine/config';
import type { Rect, System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { isTreeAlive } from '../sim/Trees';
import { downstream } from '../world/WorldGen';
import { DX, DY, type World } from '../world/World';
import { Meanders } from './Meanders';

const SOFT = Float32Array.from(ROCKS, ({ hard }) => (1 - hard) / 0.88);

export function besideLake({ water, w, size }: World, i: number): boolean {
  for (let d = 0; d < 8; d++) {
    const n = i + DY[d] * w + DX[d];
    const far = n + DY[d] * w + DX[d];
    if (water[n] === WATER.lake || (far >= 0 && far < size && water[far] === WATER.lake)) return true;
  }
  return false;
}

/**
 * The shape of the land over centuries: seams of the crust lift it, rivers cut into it by the hardness of its rock,
 * slopes creep, lakes silt up and rivers wander. One block at a time; each makes up for the years since its last turn.
 */
export class Relief implements System {
  readonly id = 'relief';
  readonly every = RELIEF.every;
  readonly meanders = new Meanders();
  /** Earth the rivers have taken since the world began, and of it what is still on its way to the sea (height units × tiles). */
  worn = 0;
  silt = 0;
  /** Height the seams have added, and taken. */
  risen = 0;
  /** What each cell of PLOT tiles has lost or gained since the world began. */
  private seen = new Float64Array(0);
  /** What a tile looked like when it was last painted. */
  private painted = new Float32Array(0);
  /** Height of every tile when the world began: the map of wear and silt compares with it. */
  first = new Float32Array(0);
  private turn = 0;
  private counted = 0;
  private dirty = 0;

  init(s: Sim): void {
    const { world } = s;
    this.worn = this.silt = this.risen = this.turn = this.counted = this.dirty = 0;
    this.seen = new Float64Array(world.chunksX * world.chunksY);
    this.painted = world.height.slice();
    this.first = world.height.slice();
    this.meanders.init(world);
  }

  onRegionEdited(_: Rect): void {
    this.meanders.changed = true;
  }

  tick(s: Sim): void {
    const { world, land } = s;
    if (this.meanders.changed) this.meanders.compare(s);
    const year = s.tick / TICKS_PER_YEAR;
    const block = this.turn++ % this.seen.length;
    this.age(s, block, Math.min(RELIEF.most, year - this.seen[block]));
    this.seen[block] = year;
    land.refresh(s);
    if (year - this.counted < RELIEF.recount || land.busy || world.params.kind === 'ocean') return;
    this.counted = year;
    if (this.meanders.settle(s) + this.dirty === 0) return;
    this.dirty = 0;
    land.owe();
  }

  /** One block lives through so many years. */
  age(s: Sim, block: number, years: number): void {
    const { world, land, planet: { crust } } = s;
    const { w, h, height, water, rock, building, road, bank, grass, lava, heaps, temperature } = world;
    const x0 = (block % world.chunksX) * CHUNK;
    const y0 = ((block / world.chunksX) | 0) * CHUNK;
    const x1 = Math.min(w - 1, x0 + CHUNK);
    const y1 = Math.min(h - 1, y0 + CHUNK);
    const base = s.kit.hydrology.riverThreshold();
    let shows = false;
    for (let y = Math.max(1, y0); y < y1; y++) {
      for (let x = Math.max(1, x0); x < x1; x++) {
        const i = y * w + x;
        const before = height[i];
        const lift = crust.liftAt(x, y) * years;
        this.risen += lift;
        let to = before + lift;
        const kind = water[i];
        const fixed = building[i] !== 0 || road[i] >= ROAD.road || bank[i] > 0 || lava[i] !== 0 || heaps.has(i);
        if (kind === WATER.river) {
          if (!heaps.has(i)) to -= this.cut(world, i, before, base, years);
          // Where the ground sinks, a river raises its bed as fast.
          to = Math.max(to, SEA + 0.0004);
        } else if (kind === WATER.lake) to = Math.min(world.level[i] - 0.0012, to + RELIEF.lakeMud * years);
        else if (kind === WATER.none && !fixed) {
          const around = (height[i - 1] + height[i + 1] + height[i - w] + height[i + w]) / 4 - before;
          if (around < -0.0002 || around > 0.0002) {
            const cover = isTreeAlive(world, i) ? RELIEF.woods : grass[i] > 60 ? RELIEF.meadow : 1;
            const moves = around * Math.min(0.5, RELIEF.creep * SOFT[rock[i]] * cover * years * splitting(temperature[i]));
            // Land stays land: only the sea and the crust take it below the water line.
            to = Math.max(to + moves, Math.min(before, SEA + 0.0012));
          }
        }
        if (to === before) continue;
        land.settle(i, to);
        if (Math.abs(to - this.painted[i]) > RELIEF.seen) {
          this.painted[i] = to;
          shows = true;
        }
      }
    }
    if (world.params.kind !== 'ocean') this.meanders.gnaw(s, x0, y0, x1, y1, years);
    if (shows) {
      this.dirty++;
      world.touchGrass(Math.min(h - 1, y0 + 1) * w + Math.min(w - 1, x0 + 1));
    }
  }

  /** What a river takes from its bed: more where it is steep and large, less from hard rock. Never below the tile it runs to. */
  private cut(world: World, i: number, bed: number, base: number, years: number): number {
    const next = downstream(world, i);
    if (next < 0) return 0;
    const drop = bed - Math.max(SEA + 0.0004, world.water[next] === WATER.lake ? world.level[next] : world.height[next]);
    if (drop <= 0) return 0;
    const power = Math.sqrt(world.flow[i] / base) * SOFT[world.rock[i]] * (besideLake(world, i) ? RELIEF.clear : 1);
    const cut = Math.min(drop * RELIEF.share, (RELIEF.cuts[0] * drop + RELIEF.cuts[1]) * power * years);
    this.worn += cut;
    this.silt += cut;
    return cut;
  }

  /** The sea has risen by so much, and everything measured from it has gone down: that wears nothing. */
  shifted(by: number): void {
    const { first, painted } = this;
    for (let i = 0; i < first.length; i++) {
      first[i] -= by;
      painted[i] -= by;
    }
  }

  /** Mud for whoever builds land with it. */
  takeSilt(most: number): number {
    const takes = Math.min(most, this.silt);
    this.silt -= takes;
    return takes;
  }

  /** How many years a river of this size needs to move by a tile here; for the Inspector. */
  static yearsToMove(rock: number, rivers: number): number {
    return Math.round(0.006 / (MEANDER.gnaws * SOFT[rock] * Math.sqrt(Math.max(1, rivers))));
  }
}

/** Water that freezes in the cracks and thaws again breaks the rock: most where the year goes to and fro around zero. */
const splitting = (mean: number): number => 1 + (WARMTH.frost - 1) * Math.max(0, 1 - Math.abs(mean) / WARMTH.splits);
