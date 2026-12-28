import { TICKS_PER_SECOND } from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { Push } from '../physics/Push';

/** How something in the air behaves. */
export interface Drifts {
  readonly every: number;
  /** Tiles per second that it travels in a full gale. */
  readonly pace: number;
  /** Share that stays in the air from one look to the next, in a wind of `from` and more, and in a calm. */
  readonly keeps: number;
  readonly calm: number;
  readonly from: number;
  /** Share that the hardest rain washes out. */
  readonly wash: number;
}

/** Something that hangs in the air and goes where the wind goes: dust, smoke. Cells are those of `Pressure`. */
export abstract class Haze {
  /** 0..1 per cell. */
  thick = new Float32Array(0);
  any = false;
  /** Counts the runs, for whoever draws it. */
  runs = 0;
  protected cols = 0;
  protected rows = 0;
  protected side = 1;
  private next = new Float32Array(0);
  private readonly wind: Push = { x: 0, y: 0 };

  constructor(protected readonly drifts: Drifts) {}

  init({ planet, world }: Sim): void {
    const { cols, rows } = planet.pressure;
    this.cols = cols;
    this.rows = rows;
    this.side = world.w / cols;
    this.thick = new Float32Array(cols * rows);
    this.next = new Float32Array(cols * rows);
    this.any = false;
    this.runs = 0;
  }

  /** What comes into the air of a cell where the wind has this force and rain falls this hard: 0..1. */
  protected abstract source(c: number, force: number, rain: number): number;

  /** Everything moves on, thins out, and gets new from below. */
  protected drive({ air, weather }: Sim): void {
    const { cols, rows, thick, next, side, wind, drifts } = this;
    const step = (drifts.pace * drifts.every) / TICKS_PER_SECOND / side;
    let most = 0;
    this.runs++;
    for (let cy = 0, c = 0; cy < rows; cy++) {
      for (let cx = 0; cx < cols; cx++, c++) {
        const [x, y] = [(cx + 0.5) * side, (cy + 0.5) * side];
        const force = air.at(x, y, wind);
        const rain = weather.rainAt(x, y);
        let share = this.any ? this.from(cx - wind.x * step, cy - wind.y * step) : 0;
        share *= (drifts.calm + (drifts.keeps - drifts.calm) * Math.min(1, force / drifts.from)) * (1 - rain * drifts.wash);
        share += (1 - share) * this.source(c, force, rain);
        next[c] = share < 0.02 ? 0 : share;
        if (share > most) most = share;
      }
    }
    this.thick = next;
    this.next = thick;
    this.any = most >= 0.02;
  }

  /** How thick it is at a place, 0..1. */
  at(x: number, y: number): number {
    return this.any ? this.from(x / this.side - 0.5, y / this.side - 0.5) : 0;
  }

  /** Between the middles of four cells it changes evenly. Beyond the edge the air is clear. */
  private from(u: number, v: number): number {
    const { cols, rows, thick } = this;
    if (u <= -1 || v <= -1 || u >= cols || v >= rows) return 0;
    const [a, b] = [Math.max(0, Math.min(cols - 1.001, u)), Math.max(0, Math.min(rows - 1.001, v))];
    const cx = Math.floor(a);
    const cy = Math.floor(b);
    const c = cy * cols + cx;
    const top = thick[c] + (thick[c + 1] - thick[c]) * (a - cx);
    const bottom = thick[c + cols] + (thick[c + cols + 1] - thick[c + cols]) * (a - cx);
    return top + (bottom - top) * (b - cy);
  }
}
