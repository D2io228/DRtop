import { AIR, STAGE, WATER } from '../engine/config';
import type { Rect } from '../engine/Scheduler';
import { landHeight, type World } from '../world/World';
import { settle, sweep } from './Flow';

const { cell: CELL, directions: DIRS, look: LOOK } = AIR;
/** Factors are kept in bytes: this is a factor of 1. */
export const ONE = 100;
/** Steps to the cell upwind, for a wind that blows toward each of the directions. */
const STEP_X = Float32Array.from({ length: DIRS }, (_, d) => -Math.cos((d / DIRS) * Math.PI * 2));
const STEP_Y = Float32Array.from({ length: DIRS }, (_, d) => -Math.sin((d / DIRS) * Math.PI * 2));

const PHASE = { rest: 0, look: 1, flow: 2, shade: 3 } as const;

/**
 * What the land makes of the wind, per cell of 4×4 tiles. The flow around mountains is linear in the
 * wind: it is worked out for one from the west and one from the north, and every other is their sum.
 * After the land has changed, all of this is worked out again, a little at a time.
 */
export class AirTerrain {
  cols = 0;
  rows = 0;
  /** The flow for a wind of 1 to the east (`ex`, `ey`), and for one to the south (`sx`, `sy`). */
  ex = new Float32Array(0);
  ey = new Float32Array(0);
  sx = new Float32Array(0);
  sy = new Float32Array(0);
  /** Per cell and direction: shelter behind high ground, and the pull over ridges. `ONE` = neither. */
  shade = new Uint8Array(0);
  /** How the ground lets the wind run, 1 = open land. */
  rough = new Float32Array(0);
  /** Mean height of the land in a cell, 0 = the sea. */
  land = new Float32Array(0);
  /** Depth of the layer of air that moves. */
  depth = new Float32Array(0);
  private east = new Float32Array(0);
  private south = new Float32Array(0);
  private phase: number = PHASE.rest;
  private at = 0;
  private moved = 0;

  init(world: World): void {
    this.cols = Math.ceil(world.w / CELL);
    this.rows = Math.ceil(world.h / CELL);
    const n = this.cols * this.rows;
    for (const key of ['ex', 'ey', 'sx', 'sy', 'rough', 'land', 'depth', 'east', 'south'] as const) this[key] = new Float32Array(n);
    this.shade = new Uint8Array(n * DIRS);
    this.phase = PHASE.rest;
    this.look(world, 0, this.rows);
    settle(this.depth, this.east, this.cols, this.rows, 1, 0);
    settle(this.depth, this.south, this.cols, this.rows, 0, 1);
    this.derive();
    this.cast(0, this.rows);
  }

  /** Looks at the whole land again soon. */
  review(_: Rect | null = null): void {
    this.phase = PHASE.look;
    this.at = 0;
    this.moved = 0;
  }

  /** One slice of what is left to do. */
  work(world: World): void {
    const { rows, cols } = this;
    const { rework } = AIR;
    if (this.phase === PHASE.look) {
      this.look(world, this.at, Math.min(rows, this.at + rework.rows));
      this.at += rework.rows;
      if (this.at < rows) return;
      this.at = 0;
      this.phase = this.moved > AIR.moved ? PHASE.flow : PHASE.rest;
    } else if (this.phase === PHASE.flow) {
      for (let k = 0; k < rework.sweeps; k++) {
        sweep(this.depth, this.east, cols, rows, 1, 0, 1);
        sweep(this.depth, this.south, cols, rows, 0, 1, 1);
      }
      if (++this.at < rework.runs) return;
      this.derive();
      this.at = 0;
      this.phase = PHASE.shade;
    } else if (this.phase === PHASE.shade) {
      this.cast(this.at, Math.min(rows, this.at + rework.shade));
      this.at += rework.shade;
      if (this.at >= rows) this.phase = PHASE.rest;
    }
  }

  /** Something is still being worked out. */
  get busy(): boolean {
    return this.phase !== PHASE.rest;
  }

  /** Share of the wind that is left in a cell, for a wind toward an angle (0..DIRS). */
  factor(c: number, dir: number): number {
    const d = Math.floor(dir);
    const t = dir - d;
    const base = c * DIRS;
    return (this.shade[base + (d % DIRS)] * (1 - t) + this.shade[base + ((d + 1) % DIRS)] * t) / ONE;
  }

  /** Height, woods and towns, cell by cell. */
  private look(world: World, from: number, to: number): void {
    const { cols, land, depth, rough } = this;
    const { w, h, height, water, treeStage, building } = world;
    for (let cy = from; cy < to; cy++) {
      for (let cx = 0; cx < cols; cx++) {
        let sum = 0;
        let open = 0;
        let wood = 0;
        let town = 0;
        // Every other tile, like the black fields of a chessboard.
        for (let k = 0; k < 8; k++) {
          const y = Math.min(h - 1, cy * CELL + (k >> 1));
          const x = Math.min(w - 1, cx * CELL + (k & 1) * 2 + ((k >> 1) & 1));
          const i = y * w + x;
          sum += Math.max(0, landHeight(height[i]));
          if (water[i] === WATER.ocean || water[i] === WATER.lake) open++;
          else if (building[i] !== 0) town++;
          else if (treeStage[i] >= STAGE.mature && treeStage[i] <= STAGE.snag) wood++;
          else if (treeStage[i] === STAGE.sapling) wood += 0.4;
        }
        const c = cy * cols + cx;
        const mean = sum / 8;
        const change = Math.abs(mean - land[c]);
        if (change > this.moved) this.moved = change;
        land[c] = mean;
        depth[c] = 1 - AIR.squeeze * Math.min(1, mean / AIR.top);
        rough[c] = 1 + (AIR.water - 1) * (open / 8) + (AIR.wood - 1) * Math.min(1, wood / 5) + (AIR.town - 1) * Math.min(1, town / 4);
      }
    }
  }

  private derive(): void {
    this.speeds(this.east, 1, 0, this.ex, this.ey);
    this.speeds(this.south, 0, 1, this.sx, this.sy);
  }

  /** Speeds in the middle of the cells from what flows through their sides. */
  private speeds(p: Float32Array, ux: number, uy: number, outX: Float32Array, outY: Float32Array): void {
    const { cols, rows, depth } = this;
    for (let cy = 0, c = 0; cy < rows; cy++) {
      for (let cx = 0; cx < cols; cx++, c++) {
        const own = depth[c];
        const here = p[c];
        const w = cx > 0;
        const e = cx < cols - 1;
        const n = cy > 0;
        const s = cy < rows - 1;
        const fromWest = (own + (w ? depth[c - 1] : own)) * (ux + here - (w ? p[c - 1] : 0));
        const toEast = (own + (e ? depth[c + 1] : own)) * (ux + (e ? p[c + 1] : 0) - here);
        const fromNorth = (own + (n ? depth[c - cols] : own)) * (uy + here - (n ? p[c - cols] : 0));
        const toSouth = (own + (s ? depth[c + cols] : own)) * (uy + (s ? p[c + cols] : 0) - here);
        outX[c] = (fromWest + toEast) / (4 * own);
        outY[c] = (fromNorth + toSouth) / (4 * own);
      }
    }
  }

  /** What more air flows into a cell than out of it, for a wind of 1 to the east or to the south. */
  leak(c: number, toSouth: boolean): number {
    const { cols, rows, depth } = this;
    const p = toSouth ? this.south : this.east;
    const [ux, uy] = toSouth ? [0, 1] : [1, 0];
    const cx = c % cols;
    const cy = Math.floor(c / cols);
    const side = (d: number, inside: boolean, u: number): number => {
      const deep = inside ? (depth[c] + depth[c + d]) / 2 : depth[c];
      return deep * (Math.sign(d) * u + (inside ? p[c + d] : 0) - p[c]);
    };
    return side(1, cx < cols - 1, ux) + side(-1, cx > 0, ux) + side(cols, cy < rows - 1, uy) + side(-cols, cy > 0, uy);
  }

  /** Looks upwind in all directions: high ground there shelters, low ground there leaves a ridge exposed. */
  private cast(from: number, to: number): void {
    const { cols, rows, land, shade } = this;
    const [weak, full] = AIR.lee;
    for (let cy = from; cy < to; cy++) {
      for (let cx = 0; cx < cols; cx++) {
        const c = cy * cols + cx;
        for (let d = 0; d < DIRS; d++) {
          let steep = 0;
          let below = 0;
          let seen = 0;
          for (let k = 1; k <= LOOK; k++) {
            const x = Math.round(cx + STEP_X[d] * k);
            const y = Math.round(cy + STEP_Y[d] * k);
            if (x < 0 || y < 0 || x >= cols || y >= rows) break;
            const rise = land[y * cols + x] - land[c];
            // Two cells of a slope are no shelter yet.
            if (rise > steep * (k + 0.5)) steep = rise / (k + 0.5);
            if (k > 6) continue;
            below -= rise;
            seen++;
          }
          const hidden = steep <= weak ? 0 : steep >= full ? 1 : (steep - weak) / (full - weak);
          const above = seen === 0 ? 0 : Math.max(0, below / seen);
          const pull = Math.min(AIR.ridgeMost, above * AIR.ridge);
          shade[c * DIRS + d] = Math.round((1 - (1 - AIR.sheltered) * hidden) * (1 + pull * (1 - hidden)) * ONE);
        }
      }
    }
  }
}
