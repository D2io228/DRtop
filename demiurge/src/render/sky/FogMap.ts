import { BIOME, FOG, WATER, WEATHER } from '../../engine/config';
import type { Sim } from '../../engine/Sim';
import { smooth } from '../../sim/Fronts';
import { landHeight, type World } from '../../world/World';

const { cell: CELL } = WEATHER;

/**
 * Where fog gathers on a still morning, one value per cell of the weather: in valleys, along rivers,
 * over lakes and swamps, wherever the land is humid and the air neither freezing nor hot.
 */
export class FogMap {
  cols = 0;
  rows = 0;
  /** 0..1 */
  share = new Float32Array(0);
  private height = new Float32Array(0);
  private mean = new Float32Array(0);

  survey(s: Sim): void {
    const { world } = s;
    this.cols = Math.ceil(world.w / CELL);
    this.rows = Math.ceil(world.h / CELL);
    const n = this.cols * this.rows;
    if (this.share.length !== n) for (const key of ['share', 'height', 'mean'] as const) this[key] = new Float32Array(n);
    for (let c = 0; c < n; c++) this.height[c] = Math.max(0, landHeight(world.height[this.tileOf(world, c)]));
    this.blur();
    for (let c = 0; c < n; c++) this.share[c] = this.gather(s, c);
  }

  /** Between the middles of four cells it changes evenly. */
  at(x: number, y: number): number {
    const { cols, rows, share } = this;
    const u = Math.max(0, Math.min(cols - 1.001, x / CELL - 0.5));
    const v = Math.max(0, Math.min(rows - 1.001, y / CELL - 0.5));
    const cx = Math.floor(u);
    const cy = Math.floor(v);
    const c = cy * cols + cx;
    const top = share[c] + (share[c + 1] - share[c]) * (u - cx);
    const bottom = share[c + cols] + (share[c + cols + 1] - share[c + cols]) * (u - cx);
    return top + (bottom - top) * (v - cy);
  }

  /** The tile in the middle of a cell. */
  private tileOf({ w, h }: World, c: number): number {
    const x = Math.min(w - 1, (c % this.cols) * CELL + CELL / 2);
    const y = Math.min(h - 1, Math.floor(c / this.cols) * CELL + CELL / 2);
    return y * w + x;
  }

  private gather({ world, seasons }: Sim, c: number): number {
    const i = this.tileOf(world, c);
    const water = world.water[i];
    if (water === WATER.ocean) return 0;
    const air = seasons.airAt(world, i);
    const mild = smooth((air - FOG.air[0]) / FOG.soft + 1) * smooth((FOG.air[1] - air) / FOG.soft + 1);
    const humid = water === WATER.lake ? 1 : smooth((world.moisture[i] - FOG.moisture[0]) / (FOG.moisture[1] - FOG.moisture[0]));
    const wet = water !== WATER.none || world.biome[i] === BIOME.swamp ? 1 : 0.85 * (1 - Math.min(1, world.riverDistance[i] / FOG.bank));
    const low = smooth((this.mean[c] - this.height[c] - FOG.valley[0]) / (FOG.valley[1] - FOG.valley[0]));
    return mild * humid * Math.max(wet, low);
  }

  /** Mean height of the land around every cell: along rows, then along columns. */
  private blur(): void {
    const { cols, rows, height, mean } = this;
    const reach = FOG.around;
    const row = new Float32Array(cols * rows);
    for (let cy = 0; cy < rows; cy++) {
      for (let cx = 0; cx < cols; cx++) {
        let sum = 0;
        for (let d = -reach; d <= reach; d++) sum += height[cy * cols + Math.max(0, Math.min(cols - 1, cx + d))];
        row[cy * cols + cx] = sum;
      }
    }
    for (let cy = 0; cy < rows; cy++) {
      for (let cx = 0; cx < cols; cx++) {
        let sum = 0;
        for (let d = -reach; d <= reach; d++) sum += row[Math.max(0, Math.min(rows - 1, cy + d)) * cols + cx];
        mean[cy * cols + cx] = sum / (reach * 2 + 1) ** 2;
      }
    }
  }
}
