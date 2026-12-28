import { MICROCLIMATE, PRESSURE, REFERENCE_AREA, STAGE, TICKS_PER_YEAR, WATER, WORLD_SIZES, BIOME } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { reachOf, smooth, type Front } from '../sim/Fronts';
import type { World } from '../world/World';
import { between } from './between';

/** A high: heavy, dry air that sinks, and lies on the land for a season. */
export interface High {
  x: number;
  y: number;
  readonly radius: number;
  readonly force: number;
  age: number;
  readonly life: number;
}

const { cell: CELL, every: RUN } = PRESSURE;

/**
 * The weight of the air. Warm land has less of it above, cold land more; every cloud front has a low behind it, and
 * between them lie highs that keep the sky clear. Air flows from one to the other, and since the world turns it goes
 * around them. What a front leaves behind is another air: warm or cold, for weeks.
 */
export class Pressure implements System {
  readonly id = 'pressure';
  readonly every = RUN;
  readonly highs: High[] = [];
  cols = 0;
  rows = 0;
  /** hPa above or below the mean per cell, the wind that comes of it (1 = a full gale), and the share of the rain it takes away. */
  field = new Float32Array(0);
  x = new Float32Array(0);
  y = new Float32Array(0);
  dry = new Float32Array(0);
  /** Degrees of the air mass over each cell, compared with the season. */
  mass = new Float32Array(0);
  /** Share of each cell that is woods, bog, houses and bare sand. */
  woods = new Float32Array(0);
  bog = new Float32Array(0);
  town = new Float32Array(0);
  sand = new Float32Array(0);
  /** The same field some weeks ago: a barometer shows the difference. */
  slow = new Float32Array(0);
  private base = new Float32Array(0);
  private spare = new Float32Array(0);
  /** How the temperature changes per tile, to the right and downward. */
  private gradX = 0;
  private gradY = 0;
  private row = 0;
  private runs = 0;

  init(s: Sim): void {
    const { world } = s;
    this.cols = Math.ceil(world.w / CELL);
    this.rows = Math.ceil(world.h / CELL);
    for (const key of ['field', 'x', 'y', 'dry', 'mass', 'woods', 'bog', 'town', 'sand', 'slow', 'base', 'spare'] as const) this[key] = new Float32Array(this.cols * this.rows);
    this.highs.length = this.row = this.runs = 0;
    s.seasons.places(this.cols, CELL, this.cols * this.rows);
    for (let row = 0; row < this.rows; row++) this.count(world, row);
    this.slope(world);
  }

  tick(s: Sim): void {
    if (this.runs++ % MICROCLIMATE.every === 0) {
      this.count(s.world, this.row);
      this.row = (this.row + 1) % this.rows;
    }
    if (this.runs % 8 === 1) this.rest(s);
    this.births(s);
    this.drift(s);
    this.compose(s);
    this.flow(s.world);
    this.airs(s);
  }

  cellAt(x: number, y: number): number {
    const { cols, rows } = this;
    return Math.max(0, Math.min(rows - 1, Math.floor(y / CELL))) * cols + Math.max(0, Math.min(cols - 1, Math.floor(x / CELL)));
  }

  /** hPa at a place, as if it lay at the sea. */
  at(x: number, y: number): number {
    return PRESSURE.mean + this.field[this.cellAt(x, y)];
  }

  /** The same, even between the middles of the cells. */
  smoothAt(x: number, y: number): number {
    return PRESSURE.mean + between(this.field, this.cols, this.rows, x / PRESSURE.cell - 0.5, y / PRESSURE.cell - 0.5);
  }

  /** The air that a front going this way (unit vector) brings along, in degrees: from the warm side of the world or from the cold one. */
  massOf(cos: number, sin: number, storm: boolean): number {
    const { mass, fetch, bite } = PRESSURE;
    const comes = -(cos * this.gradX + sin * this.gradY) * fetch - (storm ? bite : 0);
    return Math.max(-mass, Math.min(mass, comes));
  }

  /** What covers the ground in one row of cells. */
  private count({ w, h, treeStage, building, biome, water }: World, row: number): void {
    const { cols, woods, bog, town, sand } = this;
    for (let cx = 0; cx < cols; cx++) {
      let [trees, wet, houses, bare, n] = [0, 0, 0, 0, 0];
      for (let y = row * CELL + 1; y < Math.min(h, (row + 1) * CELL); y += 2) {
        for (let x = cx * CELL + (y >> 1 & 1); x < Math.min(w, (cx + 1) * CELL); x += 2) {
          const i = y * w + x;
          n++;
          if (treeStage[i] >= STAGE.mature) trees++;
          if (building[i] !== 0) houses++;
          else if (biome[i] === BIOME.swamp) wet++;
          else if (biome[i] === BIOME.desert && water[i] === WATER.none && treeStage[i] === 0) bare++;
        }
      }
      const c = row * cols + cx;
      woods[c] = trees / Math.max(1, n);
      bog[c] = wet / Math.max(1, n);
      town[c] = Math.min(1, (houses * 2) / Math.max(1, n));
      sand[c] = bare / Math.max(1, n);
    }
  }

  /** The mean way from cold to warm, over the whole world. */
  private slope({ w, h, temperature }: World): void {
    let [sx, sy, xx, yy] = [0, 0, 0, 0];
    for (let y = 4; y < h; y += CELL) {
      for (let x = 4; x < w; x += CELL) {
        const t = temperature[y * w + x];
        const [dx, dy] = [x - w / 2, y - h / 2];
        sx += t * dx;
        sy += t * dy;
        xx += dx * dx;
        yy += dy * dy;
      }
    }
    this.gradX = sx / xx;
    this.gradY = sy / yy;
  }

  /** What the ground alone makes: in summer the air rises over the land, in winter it lies there. */
  private rest({ world, seasons }: Sim): void {
    const { cols, rows, base, spare } = this;
    let sum = 0;
    for (let cy = 0, c = 0; cy < rows; cy++) {
      for (let cx = 0; cx < cols; cx++, c++) {
        const i = Math.min(world.h - 1, cy * CELL + 4) * world.w + Math.min(world.w - 1, cx * CELL + 4);
        base[c] = world.temperature[i] + seasons.swing * (world.isDeep(i) ? PRESSURE.sea : 1);
        sum += base[c];
      }
    }
    const mean = sum / base.length;
    for (let c = 0; c < base.length; c++) base[c] = (mean - base[c]) * PRESSURE.degree;
    for (let n = 0; n < PRESSURE.even; n++) {
      even(base, spare, cols, rows, 1);
      even(spare, base, rows, cols, cols);
    }
  }

  private births({ world, rng }: Sim): void {
    const { most, births, force, radius, years } = PRESSURE.high;
    const size = world.w <= WORLD_SIZES.S ? 0 : world.w <= WORLD_SIZES.M ? 1 : 2;
    if (this.highs.length >= most[size] || rng.float() >= (births[size] * RUN) / TICKS_PER_YEAR) return;
    this.highs.push({
      x: rng.range(0.1, 0.9) * world.w, y: rng.range(0.1, 0.9) * world.h, age: 0,
      radius: rng.range(radius[0], radius[1]) * world.w, force: rng.range(force[0], force[1]), life: rng.range(years[0], years[1]) * TICKS_PER_YEAR,
    });
  }

  private drift({ weather }: Sim): void {
    const { highs } = this;
    for (let k = highs.length - 1; k >= 0; k--) {
      const high = highs[k];
      high.age += RUN;
      high.x += weather.vx * PRESSURE.high.pace * RUN;
      high.y += weather.vy * PRESSURE.high.pace * RUN;
      if (high.age >= high.life) highs.splice(k, 1);
    }
  }

  private compose({ weather, droughts, tick }: Sim): void {
    const { field, base, dry, highs, slow } = this;
    for (let c = 0; c < slow.length; c++) slow[c] += (field[c] - slow[c]) * PRESSURE.forgets;
    field.set(base);
    for (const h of highs) this.press(h.x, h.y, h.radius, h.force * Math.min(1, (4 * h.age) / h.life, (4 * (h.life - h.age)) / h.life));
    for (const d of droughts.list) this.press(d.x, d.y, d.radius, PRESSURE.high.drought * droughts.gripAt(tick, d.x, d.y));
    const [from, none] = PRESSURE.clears;
    // Only highs keep the clouds away: neither cold land by itself, nor the low that they bring along.
    for (let c = 0; c < field.length; c++) dry[c] = PRESSURE.dry * smooth((field[c] - base[c] - from) / (none - from));
    for (const f of weather.fronts) {
      if (f.swirl) this.press(f.x, f.y, f.length * 0.5, -PRESSURE.swirl * f.grown);
      else this.press(f.x - f.cos * f.depth * PRESSURE.behind, f.y - f.sin * f.depth * PRESSURE.behind, f.length * PRESSURE.wide, -PRESSURE.low[f.kind] * f.grown);
    }
  }

  /** A hill or a hollow in the pressure. */
  private press(x: number, y: number, radius: number, force: number): void {
    const { cols, rows, field } = this;
    const reach = radius * 1.5;
    const x0 = Math.max(0, Math.floor((x - reach) / CELL));
    const x1 = Math.min(cols - 1, Math.floor((x + reach) / CELL));
    const y1 = Math.min(rows - 1, Math.floor((y + reach) / CELL));
    for (let cy = Math.max(0, Math.floor((y - reach) / CELL)); cy <= y1; cy++) {
      const dy = (cy + 0.5) * CELL - y;
      for (let cx = x0; cx <= x1; cx++) {
        const dx = (cx + 0.5) * CELL - x;
        const off = 1 - (dx * dx + dy * dy) / (reach * reach);
        if (off > 0) field[cy * cols + cx] += force * off * off;
      }
    }
  }

  /** Air goes around the lows with their middle to its left, and a little way into them. */
  private flow({ w }: World): void {
    const { cols, rows, field, x, y } = this;
    const { into, most } = PRESSURE;
    const pull = (PRESSURE.wind * Math.sqrt(w / Math.sqrt(REFERENCE_AREA))) / (2 * CELL);
    for (let cy = 0, c = 0; cy < rows; cy++) {
      for (let cx = 0; cx < cols; cx++, c++) {
        const gx = (field[cx < cols - 1 ? c + 1 : c] - field[cx > 0 ? c - 1 : c]) * pull;
        const gy = (field[cy < rows - 1 ? c + cols : c] - field[cy > 0 ? c - cols : c]) * pull;
        let vx = gy - gx * into;
        let vy = -gx - gy * into;
        const force = Math.hypot(vx, vy);
        if (force > most) {
          vx *= most / force;
          vy *= most / force;
        }
        x[c] = vx;
        y[c] = vy;
      }
    }
  }

  /** Warm and cold air arrive with their fronts and wear off; to this comes what woods, towns and bogs do to the air above them. */
  private airs({ weather, seasons, planet }: Sim): void {
    const { cols, rows, mass, woods, bog, town, sand } = this;
    const { keeps, brings } = PRESSURE;
    for (const f of weather.fronts) if (!f.swirl && f.grown > 0.2) this.bring(f, brings * f.grown);
    const summer = Math.max(0, Math.min(1, seasons.swing / 8));
    const winter = Math.max(0, Math.min(1, -seasons.swing / 8));
    const { woods: cool, shelter, bog: damp, town: heat, desert } = MICROCLIMATE;
    const { local } = seasons;
    const { dust, smoke, warmth: { over } } = planet;
    for (let c = 0; c < cols * rows; c++) {
      mass[c] *= keeps;
      local[c] = mass[c] + woods[c] * (cool * summer + shelter * winter) + bog[c] * damp + town[c] * heat + sand[c] * desert * (summer - winter) - dust.chill(c) - smoke.chill(c) + over[c];
    }
  }

  private bring(f: Front, share: number): void {
    const { cols, rows, mass } = this;
    const reach = reachOf(f);
    const x1 = Math.min(cols - 1, Math.floor((f.x + reach) / CELL));
    const y1 = Math.min(rows - 1, Math.floor((f.y + reach) / CELL));
    for (let cy = Math.max(0, Math.floor((f.y - reach) / CELL)); cy <= y1; cy++) {
      for (let cx = Math.max(0, Math.floor((f.x - reach) / CELL)); cx <= x1; cx++) {
        const dx = (cx + 0.5) * CELL - f.x;
        const dy = (cy + 0.5) * CELL - f.y;
        // The new air comes behind the clouds.
        const along = dx * f.cos + dy * f.sin;
        const across = Math.abs(dy * f.cos - dx * f.sin);
        if (across > f.length || along > 0 || along < -f.depth * 3) continue;
        const c = cy * cols + cx;
        mass[c] += (f.mass - mass[c]) * share;
      }
    }
  }
}

/** Evens out along lines of `n` cells that lie `step` apart: once for the rows, once for the columns. */
function even(from: Float32Array, to: Float32Array, n: number, lines: number, step: number): void {
  const next = step === 1 ? n : 1;
  for (let line = 0; line < lines; line++) {
    const start = line * next;
    for (let k = 0; k < n; k++) {
      const c = start + k * step;
      to[c] = (from[k > 0 ? c - step : c] + from[c] * 2 + from[k < n - 1 ? c + step : c]) / 4;
    }
  }
}
