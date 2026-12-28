import { SEA, SEAS, WATER } from '../engine/config';
import type { World } from '../world/World';

const { cell: CELL } = SEAS;
/** Rows whose tiles are read again in one run, so that whatever changes the land is noticed within seconds. */
const ROWS = 4;

/**
 * What the bed of the sea and its coasts do to waves, in cells of 4×4 tiles. Around the map lies
 * one more ring of cells: the ocean beyond the edge.
 */
export class SeaCells {
  /** Cells side by side, with the ring. */
  wide = 0;
  high = 0;
  /** Share of a cell that is water with waves, and how much of a wave gets through it. */
  open = new Float32Array(0);
  pass = new Float32Array(0);
  /** Mean depth of that water in height units. */
  depth = new Float32Array(0);
  /** Pace of the waves as a share of that over deep water. */
  pace = new Float32Array(0);
  /** Toward shallower water, longer where the bed is steeper. */
  bendX = new Float32Array(0);
  bendY = new Float32Array(0);
  /** Unit vector toward the land beside a cell; both 0 on the open sea. */
  landX = new Float32Array(0);
  landY = new Float32Array(0);
  /** How much land lies around: 0 = none, 1 = the end of a narrow bay. */
  bay = new Float32Array(0);
  /** The cells with waves are the first `count` entries. */
  list = new Int32Array(0);
  count = 0;
  private world: World | null = null;
  private row = 0;
  /** Water has become land or the other way round. */
  private stale = false;

  begin(world: World): void {
    this.world = world;
    this.wide = Math.ceil(world.w / CELL) + 2;
    this.high = Math.ceil(world.h / CELL) + 2;
    const n = this.wide * this.high;
    for (const key of ['open', 'pass', 'depth', 'pace', 'bendX', 'bendY', 'landX', 'landY', 'bay'] as const) this[key] = new Float32Array(n);
    this.list = new Int32Array(n);
    this.open.fill(1);
    this.pass.fill(1);
    this.depth.fill(SEA);
    this.pace.fill(1);
    this.row = 0;
    this.renew(1, 1, this.wide - 1, this.high - 1);
    this.gather();
  }

  /** Reads a few rows again. */
  tick(): void {
    this.renew(1, this.row + 1, this.wide - 1, Math.min(this.high - 1, this.row + 1 + ROWS));
    this.row += ROWS;
    if (this.row >= this.high - 2) this.row = 0;
  }

  /** The land between these tiles has been changed. */
  edited(x0: number, y0: number, x1: number, y1: number): void {
    const { wide, high } = this;
    this.renew(
      Math.max(1, Math.floor(x0 / CELL)), Math.max(1, Math.floor(y0 / CELL)),
      Math.min(wide - 1, Math.floor(x1 / CELL) + 3), Math.min(high - 1, Math.floor(y1 / CELL) + 3),
    );
  }

  /** Brings the list up to date. True when it has changed. */
  gather(): boolean {
    if (!this.stale) return false;
    const { wide, high, open, list } = this;
    this.stale = false;
    this.count = 0;
    for (let cy = 1; cy < high - 1; cy++) for (let cx = 1; cx < wide - 1; cx++) if (open[cy * wide + cx] > 0) list[this.count++] = cy * wide + cx;
    return true;
  }

  private renew(x0: number, y0: number, x1: number, y1: number): void {
    const { world } = this;
    if (!world) return;
    for (let cy = y0; cy < y1; cy++) for (let cx = x0; cx < x1; cx++) this.sound(world, cx, cy);
    for (let cy = y0; cy < y1; cy++) for (let cx = x0; cx < x1; cx++) this.shape(cx, cy);
  }

  /** Takes the depth of one cell. */
  private sound(world: World, cx: number, cy: number): void {
    const { w, h, water, level, height, landmass, lakes } = world;
    const c = cy * this.wide + cx;
    const x0 = (cx - 1) * CELL;
    const y0 = (cy - 1) * CELL;
    let wet = 0;
    let deep = 0;
    let all = 0;
    for (let y = y0; y < y0 + CELL && y < h; y++) {
      for (let x = x0; x < x0 + CELL && x < w; x++) {
        const i = y * w + x;
        all++;
        if (water[i] !== WATER.ocean && (water[i] !== WATER.lake || (lakes[-landmass[i] - 1]?.tiles ?? 0) < SEAS.lake)) continue;
        wet++;
        deep += Math.max(0, level[i] - height[i]);
      }
    }
    if ((this.open[c] > 0) !== wet > 0 || this.count === 0) this.stale = true;
    this.open[c] = wet / all;
    // A few rocks do not stop a wave, a cell that is mostly land does.
    this.pass[c] = Math.min(1, Math.max(0, (wet / all) * 1.5 - 0.25));
    this.depth[c] = wet === 0 ? 0 : deep / wet;
    this.pace[c] = Math.max(SEAS.drag, Math.sqrt(Math.min(1, this.depth[c] / SEAS.feel)));
  }

  private shape(cx: number, cy: number): void {
    const { wide, open, depth } = this;
    const c = cy * wide + cx;
    const here = Math.min(SEAS.feel, depth[c]);
    let bendX = 0;
    let bendY = 0;
    let landX = 0;
    let landY = 0;
    let land = 0;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const n = c + dy * wide + dx;
        const near = dx === 0 || dy === 0 ? 1 : 0.7;
        const rise = here - Math.min(SEAS.feel, depth[n]);
        bendX += dx * near * rise;
        bendY += dy * near * rise;
        landX += dx * near * (1 - open[n]);
        landY += dy * near * (1 - open[n]);
        land += 1 - open[n];
      }
    }
    this.bendX[c] = bendX / (SEAS.feel * 3.4);
    this.bendY[c] = bendY / (SEAS.feel * 3.4);
    const long = Math.hypot(landX, landY);
    this.landX[c] = long > 0.25 ? landX / long : 0;
    this.landY[c] = long > 0.25 ? landY / long : 0;
    this.bay[c] = Math.min(1, land / 5);
  }
}
