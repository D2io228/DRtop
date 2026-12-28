import { MIST, WATER } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { smooth } from '../sim/Fronts';
import { landHeight } from '../world/World';

const { every: EVERY } = MIST;
/** Of so many rows one is worked out per run. */
const ROWS = 2;

/**
 * Fog that stays: the clear, still nights below a high cool the damp ground until the air above it fills with drops,
 * first in the hollows; and over cold currents it lies whenever warm air drifts across. Wind and sun take it away.
 * Cells are those of `Pressure`.
 */
export class Mist implements System {
  readonly id = 'mist';
  readonly every = EVERY / ROWS;
  /** 0..1 per cell. */
  share = new Float32Array(0);
  any = false;
  /** Counts the runs, for whoever draws it. */
  runs = 0;
  private cols = 0;
  private rows = 0;
  private side = 1;

  init({ planet, world }: Sim): void {
    this.cols = planet.pressure.cols;
    this.rows = planet.pressure.rows;
    this.side = world.w / this.cols;
    this.share = new Float32Array(this.cols * this.rows);
    this.any = false;
    this.runs = 0;
  }

  tick(s: Sim): void {
    const { cols, rows, share, side } = this;
    let any = 0;
    for (let cy = this.runs++ % ROWS; cy < rows; cy += ROWS) {
      for (let cx = 0, c = cy * cols; cx < cols; cx++, c++) {
        const goal = this.goalAt(s, c, (cx + 0.5) * side, (cy + 0.5) * side);
        share[c] += (goal - share[c]) * (goal > share[c] ? MIST.comes : MIST.goes);
        if (share[c] < 0.02) share[c] = 0;
        any += share[c];
      }
    }
    this.any = any > 0 || (this.any && this.runs % ROWS !== 0);
  }

  /** Between the middles of four cells it changes evenly. */
  at(x: number, y: number): number {
    if (!this.any) return 0;
    const { cols, rows, share, side } = this;
    const u = Math.max(0, Math.min(cols - 1.001, x / side - 0.5));
    const v = Math.max(0, Math.min(rows - 1.001, y / side - 0.5));
    const cx = Math.floor(u);
    const cy = Math.floor(v);
    const c = cy * cols + cx;
    const top = share[c] + (share[c + 1] - share[c]) * (u - cx);
    const bottom = share[c + cols] + (share[c + cols + 1] - share[c + cols]) * (u - cx);
    return top + (bottom - top) * (v - cy);
  }

  private goalAt({ world, air, weather, planet, seasons, kit }: Sim, c: number, x: number, y: number): number {
    const still = 1 - air.forceAt(x, y) / MIST.wind;
    if (still <= 0) return 0;
    const i = world.at(x, y);
    const clear = 1 - weather.cloudAt(x, y);
    if (world.water[i] === WATER.ocean) {
      const cold = -kit.climate.currents.heatAt(x, y);
      return smooth((cold - MIST.cold[0]) / (MIST.cold[1] - MIST.cold[0])) * smooth(still * 2) * clear;
    }
    const { pressure } = planet;
    const high = smooth((pressure.field[c] - MIST.clear[0]) / (MIST.clear[1] - MIST.clear[0]));
    if (high <= 0) return 0;
    const cools = seasons.airAt(world, i);
    const mild = smooth((cools - MIST.air[0]) / MIST.soft) * smooth((MIST.air[1] - cools) / MIST.soft);
    const damp = Math.max(pressure.bog[c], world.water[i] !== WATER.none ? 1 : 0, smooth((world.moisture[i] - MIST.damp[0]) / (MIST.damp[1] - MIST.damp[0])));
    return high * mild * damp * clear * smooth(still * 2) * this.hollow(world.height, world.w, world.h, i);
  }

  /** Cold air runs down and gathers: more in a hollow than on a hill. */
  private hollow(height: Float32Array, w: number, h: number, i: number): number {
    const x = i % w;
    const y = (i / w) | 0;
    const { side } = this;
    let around = 0;
    for (let k = 0; k < 4; k++) {
      const nx = Math.max(0, Math.min(w - 1, x + (k === 0 ? side : k === 1 ? -side : 0)));
      const ny = Math.max(0, Math.min(h - 1, y + (k === 2 ? side : k === 3 ? -side : 0)));
      around += Math.max(0, landHeight(height[ny * w + nx]));
    }
    return smooth(0.6 + (around / 4 - Math.max(0, landHeight(height[i]))) * 16);
  }
}
