import { AIR, DRAFT, SNOWSTORM, SQUALL } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { reachOf, smooth, type Front } from '../sim/Fronts';

const { cell: CELL } = AIR;
const MARGIN = DRAFT.reach * DRAFT.passes + 2;

/** What pushes the air besides the wind of the world: cold air that falls out of thunderstorms, blizzards, large fires. */
export class AirStir {
  /** Force added per cell. */
  x = new Float32Array(0);
  y = new Float32Array(0);
  /** Anything stirs at all. */
  active = false;
  /** Rows of cells in which it does, the last one exclusive. */
  low = 0;
  high = 0;
  private cols = 0;
  private rows = 0;
  private heat = new Float32Array(0);
  private line = new Float32Array(0);
  private drafty = false;
  /** Cells the fire of the last run could be felt in. */
  private x0 = 0;
  private y0 = 0;
  private x1 = 0;
  private y1 = 0;

  init(cols: number, rows: number): void {
    this.cols = cols;
    this.rows = rows;
    for (const key of ['x', 'y', 'heat'] as const) this[key] = new Float32Array(cols * rows);
    this.line = new Float32Array(Math.max(cols, rows));
    this.active = this.drafty = false;
  }

  /** `anew` = the heat of the fires is worked out again too. */
  work(s: Sim, anew: boolean): void {
    if (this.active) {
      this.x.fill(0);
      this.y.fill(0);
      this.active = false;
    }
    this.low = this.rows;
    this.high = 0;
    if (anew) this.warm(s);
    if (this.drafty) this.draw();
    for (const front of s.weather.fronts) if (front.kind === 'storm' && front.grown > SQUALL.grown) this.squall(s, front);
    for (const { front } of s.blizzards.list) this.snowstorm(s, front);
  }

  private wake(from: number, to: number): void {
    this.active = true;
    this.low = Math.min(this.low, from);
    this.high = Math.max(this.high, to + 1);
  }

  /** The cold air below a thunderstorm runs ahead of it and spreads, and nothing holds it back on open water. */
  private squall({ weather, world }: Sim, f: Front): void {
    const { cols, rows, x, y } = this;
    const [gone, full, still, ahead] = SQUALL.band;
    const reach = f.length + f.depth * ahead + f.bow;
    const x0 = Math.max(0, Math.floor((f.x - reach) / CELL));
    const y0 = Math.max(0, Math.floor((f.y - reach) / CELL));
    const x1 = Math.min(cols - 1, Math.floor((f.x + reach) / CELL));
    const y1 = Math.min(rows - 1, Math.floor((f.y + reach) / CELL));
    const force = SQUALL.force * smooth((f.grown - SQUALL.grown) / (1 - SQUALL.grown)) * smooth(f.water / 0.4);
    if (force <= 0) return;
    this.wake(y0, y1);
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        const dx = (cx + 0.5) * CELL - f.x;
        const dy = (cy + 0.5) * CELL - f.y;
        const side = (dy * f.cos - dx * f.sin) / f.length;
        const rim = SQUALL.wide - Math.abs(side);
        const along = (dx * f.cos + dy * f.sin + f.bow * side * side) / f.depth;
        const band = rim <= 0 || along <= gone || along >= ahead ? 0 : along < full ? smooth((along - gone) / (full - gone)) : along > still ? smooth((ahead - along) / (ahead - still)) : 1;
        const c = cy * cols + cx;
        const cloud = weather.thunder[c];
        if (band === 0 && cloud === 0) continue;
        const middle = Math.min(world.h - 1, cy * CELL + CELL / 2) * world.w + Math.min(world.w - 1, cx * CELL + CELL / 2);
        const push = Math.max(force * band * smooth(rim / 0.3), cloud > 0 && world.isDeep(middle) ? SQUALL.sea * Math.sqrt(cloud) : 0);
        if (push === 0) continue;
        const turn = side * SQUALL.spread;
        // Good enough for small angles, and always a little weaker at the ends.
        const cos = 1 - (turn * turn) / 2;
        x[c] += (f.cos * cos - f.sin * turn) * push;
        y[c] += (f.sin * cos + f.cos * turn) * push;
      }
    }
  }

  private snowstorm({ weather, wind }: Sim, f: Front): void {
    const { cols, rows, x, y } = this;
    const reach = reachOf(f);
    const x0 = Math.max(0, Math.floor((f.x - reach) / CELL));
    const y0 = Math.max(0, Math.floor((f.y - reach) / CELL));
    const x1 = Math.min(cols - 1, Math.floor((f.x + reach) / CELL));
    const y1 = Math.min(rows - 1, Math.floor((f.y + reach) / CELL));
    this.wake(y0, y1);
    for (let cy = y0; cy <= y1; cy++) {
      for (let c = cy * cols + x0; c <= cy * cols + x1; c++) {
        const push = weather.rain[c] * SNOWSTORM.force;
        x[c] += wind.x * push;
        y[c] += wind.y * push;
      }
    }
  }

  /** Where fires burn, and how far around that is felt. */
  private warm({ fire, world }: Sim): void {
    const { heat, cols, rows } = this;
    if (this.drafty) for (let cy = this.y0; cy <= this.y1; cy++) heat.fill(0, cy * cols + this.x0, cy * cols + this.x1 + 1);
    this.drafty = fire.tiles.length >= DRAFT.from;
    if (!this.drafty) return;
    let [x0, y0, x1, y1] = [cols, rows, 0, 0];
    for (const i of fire.tiles) {
      const cx = Math.floor((i % world.w) / CELL);
      const cy = Math.floor(i / world.w / CELL);
      heat[cy * cols + cx] += world.fire[i] / (255 * CELL * CELL);
      if (cx < x0) x0 = cx;
      if (cx > x1) x1 = cx;
      if (cy < y0) y0 = cy;
      if (cy > y1) y1 = cy;
    }
    this.x0 = Math.max(0, x0 - MARGIN);
    this.y0 = Math.max(0, y0 - MARGIN);
    this.x1 = Math.min(cols - 1, x1 + MARGIN);
    this.y1 = Math.min(rows - 1, y1 + MARGIN);
    for (let k = 0; k < DRAFT.passes; k++) {
      for (let cy = this.y0; cy <= this.y1; cy++) this.blur(cy * cols + this.x0, 1, this.x1 - this.x0 + 1);
      for (let cx = this.x0; cx <= this.x1; cx++) this.blur(this.y0 * cols + cx, cols, this.y1 - this.y0 + 1);
    }
  }

  /** Mean over the cells around, along one line. */
  private blur(from: number, step: number, count: number): void {
    const { heat, line } = this;
    const { reach } = DRAFT;
    let sum = 0;
    for (let k = 0; k < count; k++) line[k] = heat[from + k * step];
    for (let k = 0; k < Math.min(reach, count); k++) sum += line[k];
    for (let k = 0; k < count; k++) {
      if (k + reach < count) sum += line[k + reach];
      if (k - reach - 1 >= 0) sum -= line[k - reach - 1];
      heat[from + k * step] = Math.max(0, sum) / (reach * 2 + 1);
    }
  }

  /** The air follows the rise of the heat: toward the fire, and in its middle it only goes up. */
  private draw(): void {
    const { heat, cols, x, y, x0, y0, x1, y1 } = this;
    this.wake(y0, y1);
    const pull = DRAFT.pull * DRAFT.reach;
    for (let cy = y0 + 1; cy < y1; cy++) {
      for (let c = cy * cols + x0 + 1; c < cy * cols + x1; c++) {
        let px = (heat[c + 1] - heat[c - 1]) * pull;
        let py = (heat[c + cols] - heat[c - cols]) * pull;
        const force = Math.sqrt(px * px + py * py);
        if (force < 0.004) continue;
        if (force > DRAFT.most) {
          px *= DRAFT.most / force;
          py *= DRAFT.most / force;
        }
        x[c] += px;
        y[c] += py;
      }
    }
  }
}
