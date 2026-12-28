import { AQUIFER as A, PLOT, SOIL, TICKS_PER_YEAR, WATER } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { poresOf } from './Crust';
import { between } from './between';

/**
 * Water below the ground. It takes in what stands in soaked soil, gives it to the streams, creeps from cell to cell where
 * the rock lets it through, and fails after years of drought: then the small rivers run dry.
 */
export class Aquifers implements System {
  readonly id = 'aquifers';
  readonly every = A.every;
  wide = 0;
  high = 0;
  /** Fill of every cell; `world.ground` is the same array. */
  fill: Float32Array = new Float32Array(0);
  /** The same when the rivers were looked for last. */
  private counted: Float32Array = new Float32Array(0);
  /** Soaked ground that a cell has every year. */
  private norm: Float32Array = new Float32Array(0);
  private turn = 0;
  private when = 0;

  init({ world }: Sim): void {
    this.wide = Math.ceil(world.w / PLOT);
    this.high = Math.ceil(world.h / PLOT);
    this.fill = world.ground;
    this.fill.fill(A.usual);
    this.counted = this.fill.slice();
    this.norm = this.fill.slice();
    for (let c = 0; c < this.norm.length; c++) {
      const i = Math.min(world.h - 1, Math.floor(c / this.wide) * PLOT + 4) * world.w + Math.min(world.w - 1, (c % this.wide) * PLOT + 4);
      this.norm[c] = A.normal[0] + A.normal[1] * world.moisture[i];
    }
    this.turn = this.when = 0;
  }

  /** Fill of the wells, even between the middles of the cells. */
  smoothAt(x: number, y: number): number {
    return between(this.fill, this.wide, this.high, x / PLOT - 0.5, y / PLOT - 0.5);
  }

  tick(s: Sim): void {
    const { world, climes } = s;
    const { fill, norm, wide, high } = this;
    this.turn = (this.turn + 1) % A.parts;
    const years = (A.every * A.parts) / TICKS_PER_YEAR;
    const warmer = climes.offset;
    for (let c = this.turn; c < fill.length; c += A.parts) {
      const x = c % wide;
      const y = (c / wide) | 0;
      const i = Math.min(world.h - 1, y * PLOT + 4) * world.w + Math.min(world.w - 1, x * PLOT + 4);
      const { [c]: now } = fill;
      if (world.water[i] === WATER.ocean) {
        fill[c] = A.usual;
        continue;
      }
      // Four places speak for the whole cell.
      let wet = 0;
      let dry = 0;
      for (let k = 0; k < 4; k++) {
        const j = i - (k & 1) * 3 - (k >> 1) * 3 * world.w;
        const usual = world.moisture[j] * SOIL.usual;
        if (world.water[j] === WATER.none) wet += Math.max(0, world.soak[j] - usual) / 255;
        dry += world.dry[j] / 255;
      }
      const pores = Math.min(1.4, poresOf(world, i));
      let sum = 0;
      if (x > 0) sum += fill[c - 1] - now;
      if (x < wide - 1) sum += fill[c + 1] - now;
      if (y > 0) sum += fill[c - wide] - now;
      if (y < high - 1) sum += fill[c + wide] - now;
      wet /= 4;
      // What a place gets every year is its usual; only more or less than that fills or empties the wells.
      const { [c]: known } = norm;
      norm[c] += (wet - known) * Math.min(1, years / A.learns);
      const gains = (wet - known) * A.drinks * pores - (dry / 4) * A.thirst - Math.max(-6, warmer) * A.heat * A.back;
      fill[c] = Math.max(0, Math.min(1, now + years * (gains + (A.usual - now) * A.back + (sum / 4) * A.even * pores)));
    }
    if (this.turn === 0) this.compare(s);
  }

  /** Streams come and go with the wells. */
  private compare(s: Sim): void {
    const year = s.tick / TICKS_PER_YEAR;
    if (year - this.when < A.years || s.land.busy || s.world.params.kind === 'ocean') return;
    const { fill, counted } = this;
    let far = 0;
    for (let c = 0; c < fill.length; c++) far += Math.abs(fill[c] - counted[c]);
    if (far / fill.length < A.recount) return;
    this.when = year;
    counted.set(fill);
    s.land.owe();
  }
}
