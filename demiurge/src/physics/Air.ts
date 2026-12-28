import { AIR, DRAFT, GUST, HURRICANE, TICKS_PER_SEASON, TICKS_PER_SECOND } from '../engine/config';
import type { Rect, System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { grain, smooth } from '../sim/Fronts';
import { AirStir } from './AirStir';
import { AirTerrain, ONE } from './AirTerrain';
import { stormWind } from './Holland';
import type { Cyclone } from './Cyclones';
import type { Push } from './Push';

const { cell: CELL, every: RUN, directions: DIRS } = AIR;
const TURN = Math.PI * 2;
/** The noise of the gusts repeats after so many tiles. */
const LARGE = 64 * GUST.size[0];
const SMALL = 64 * GUST.size[1];
const wrap = (v: number, side: number): number => ((v % side) + side) % side;

/** A great storm, where it was in the last run, and its way as a force. */
interface Way {
  storm: Cyclone;
  x: number;
  y: number;
  vx: number;
  vy: number;
}

/** A direction as a number of 0..DIRS. */
export const compass = (x: number, y: number): number => wrap((Math.atan2(y, x) / TURN) * DIRS, DIRS);

/**
 * The wind at a place. `sim/Wind` says how the air of the whole world moves; this says what becomes of
 * it here: mountains turn it aside or shelter from it, woods slow it down, storms and fires add their own.
 * One value per cell of 4×4 tiles, so that asking costs nothing.
 */
export class Air implements System {
  readonly id = 'air';
  readonly every = RUN;
  readonly terrain = new AirTerrain();
  cols = 0;
  rows = 0;
  /** The wind per cell as a vector, 1 = a full gale. */
  x = new Float32Array(0);
  y = new Float32Array(0);
  /** The strongest wind on the map, without gusts. */
  peak = 0;
  /** How far the gusts have run, in tiles, and their way per tick. */
  runX = 0;
  runY = 0;
  paceX = 0;
  paceY = 0;
  /** Tick of the last run. */
  ranAt = 0;
  private readonly stir = new AirStir();
  private readonly one: Push = { x: 0, y: 0 };
  /** The wind the field was last worked out for. */
  private wx = 0;
  private wy = 0;
  private slice = 0;
  private turn = 0;
  private rising = 0;
  /** Rows of cells in which something fast is under way, and was in the last run. */
  private low = 0;
  private high = 0;
  private ways: Way[] = [];

  init(s: Sim): void {
    const { terrain } = this;
    terrain.init(s.world);
    this.cols = terrain.cols;
    this.rows = terrain.rows;
    this.x = new Float32Array(this.cols * this.rows);
    this.y = new Float32Array(this.cols * this.rows);
    this.stir.init(this.cols, this.rows);
    this.ways.length = this.low = this.high = 0;
    this.slice = this.turn = this.rising = 0;
    this.runX = this.runY = 0;
    this.ranAt = s.tick;
    this.follow(s);
    this.all(s);
  }

  tick(s: Sim): void {
    const { wind } = s;
    // Trees grow, towns spread, mountains wear down.
    if (s.tick % TICKS_PER_SEASON < RUN) this.terrain.review();
    if (this.terrain.busy) this.terrain.work(s.world);
    this.turn = (this.turn + 1) % DRAFT.every;
    this.stir.work(s, this.turn === 0);
    this.runX = wrap(this.runX + this.paceX * RUN, LARGE * SMALL);
    this.runY = wrap(this.runY + this.paceY * RUN, LARGE * SMALL);
    this.ranAt = s.tick;
    this.follow(s);
    const jump = Math.abs(wind.x * wind.strength - this.wx) + Math.abs(wind.y * wind.strength - this.wy);
    // The last of a great storm goes at once, so that nobody goes on asking about its wind.
    if (jump > AIR.jump || (this.high > 0 && !this.stir.active && this.ways.length === 0)) this.all(s);
    else {
      // Gust fronts and great storms are fast: what they do has to be where they are. The rest takes its time.
      const [low, high] = [this.low, this.high];
      this.hurry();
      if (this.high > 0 || high > 0) this.compose(s, Math.min(low, this.low), Math.max(high, this.high));
      this.compose(s, Math.floor((this.slice * this.rows) / AIR.slices), Math.floor(((this.slice + 1) * this.rows) / AIR.slices));
      this.slice = (this.slice + 1) % AIR.slices;
      if (this.slice === 0) this.settle();
    }
  }

  /** Rows in which the wind changes quickly now. */
  private hurry(): void {
    this.low = this.stir.active ? this.stir.low : this.rows;
    this.high = this.stir.active ? this.stir.high : 0;
    for (const { storm } of this.ways) {
      const reach = storm.radius * HURRICANE.reach;
      this.low = Math.min(this.low, Math.max(0, Math.floor((storm.y - reach) / CELL)));
      this.high = Math.max(this.high, Math.min(this.rows, Math.ceil((storm.y + reach) / CELL)));
    }
    if (this.high === 0) this.low = 0;
  }

  /** The land has another shape. */
  onRegionEdited(r: Rect): void {
    this.terrain.review(r);
  }

  /** The wind at a place as a vector, 1 = a full gale. Returns its force. */
  at(x: number, y: number, out: Push): number {
    const { cols, rows, x: fx, y: fy } = this;
    let u = x / CELL - 0.5;
    let v = y / CELL - 0.5;
    u = u < 0 ? 0 : u > cols - 1.001 ? cols - 1.001 : u;
    v = v < 0 ? 0 : v > rows - 1.001 ? rows - 1.001 : v;
    const cx = Math.floor(u);
    const cy = Math.floor(v);
    const c = cy * cols + cx;
    u -= cx;
    v -= cy;
    const nw = (1 - u) * (1 - v);
    const ne = u * (1 - v);
    const sw = (1 - u) * v;
    const se = u * v;
    const px = fx[c] * nw + fx[c + 1] * ne + fx[c + cols] * sw + fx[c + cols + 1] * se;
    const py = fy[c] * nw + fy[c + 1] * ne + fy[c + cols] * sw + fy[c + cols + 1] * se;
    out.x = px;
    out.y = py;
    return Math.sqrt(px * px + py * py);
  }

  forceAt(x: number, y: number): number {
    return this.at(x, y, this.one);
  }

  /** The same with the gust of this moment: what a wall or a trunk has to stand. */
  gustAt(x: number, y: number): number {
    return this.at(x, y, this.one) * (1 + GUST.gain * this.gust(x, y));
  }

  /** How strong the gust is that runs over a place, 0..1. `later` = ticks since the last run, for a picture that glides. */
  gust(x: number, y: number, later = 0): number {
    const [large, small] = GUST.size;
    const gx = x - this.runX - this.paceX * later;
    const gy = y - this.runY - this.paceY * later;
    // Small gusts lag behind the large ones, so that no two are alike.
    const noise = grain(gx / large, gy / large) * GUST.share + grain((x + (gx - x) * GUST.pace) / small, (y + (gy - y) * GUST.pace) / small) * (1 - GUST.share);
    return smooth((noise - GUST.from[0]) / (GUST.from[1] - GUST.from[0]));
  }

  /** Part of the wind that blows along a direction (unit vector), from the nearest cell: for many askers. */
  along(x: number, y: number, dx: number, dy: number): number {
    const cx = Math.min(this.cols - 1, Math.max(0, Math.floor(x / CELL)));
    const cy = Math.min(this.rows - 1, Math.max(0, Math.floor(y / CELL)));
    const c = cy * this.cols + cx;
    return this.x[c] * dx + this.y[c] * dy;
  }

  /** What the land leaves of the wind at a place: below 1 in the lee, above it on ridges and in narrows. */
  shelterAt({ wind }: Sim, x: number, y: number): number {
    const { terrain, cols } = this;
    const c = Math.min(this.rows - 1, Math.max(0, Math.floor(y / CELL))) * cols + Math.min(cols - 1, Math.max(0, Math.floor(x / CELL)));
    const flow = Math.hypot(wind.x * terrain.ex[c] + wind.y * terrain.sx[c], wind.x * terrain.ey[c] + wind.y * terrain.sy[c]);
    return flow * terrain.factor(c, compass(wind.x, wind.y));
  }

  /** What storms and fires add at a place. Returns its force. */
  stirAt(x: number, y: number, out: Push): number {
    const c = Math.min(this.rows - 1, Math.max(0, Math.floor(y / CELL))) * this.cols + Math.min(this.cols - 1, Math.max(0, Math.floor(x / CELL)));
    out.x = this.stir.x[c];
    out.y = this.stir.y[c];
    return Math.hypot(out.x, out.y);
  }

  private all(s: Sim): void {
    this.wx = s.wind.x * s.wind.strength;
    this.wy = s.wind.y * s.wind.strength;
    this.hurry();
    this.rising = 0;
    this.compose(s, 0, this.rows);
    this.settle();
    this.slice = 0;
  }

  private settle(): void {
    this.peak = Math.sqrt(this.rising);
    this.rising = 0;
  }

  /** Gusts run with the wind of the world, and great storms have a way of their own. */
  private follow({ wind, cyclones }: Sim): void {
    const speed = (GUST.speed * (GUST.idle + wind.strength)) / TICKS_PER_SECOND;
    this.paceX = wind.x * speed;
    this.paceY = wind.y * speed;
    const { list } = cyclones;
    if (list.length === 0 && this.ways.length === 0) return;
    const before = this.ways;
    this.ways = [];
    const most = HURRICANE.wayMost;
    const share = 1 / (RUN * HURRICANE.pace);
    for (const storm of list) {
      const { x, y } = storm;
      const way = before.find((known) => known.storm.id === storm.id) ?? { storm, x, y, vx: 0, vy: 0 };
      way.storm = storm;
      this.ways.push(way);
      way.vx += (Math.max(-most, Math.min(most, (x - way.x) * share)) - way.vx) * 0.2;
      way.vy += (Math.max(-most, Math.min(most, (y - way.y) * share)) - way.vy) * 0.2;
      way.x = x;
      way.y = y;
    }
  }

  /** The wind of some rows of cells: the one of the world, storms in its place, then what the land and the weather make of it. */
  private compose({ wind, weather, planet: { pressure } }: Sim, from: number, to: number): void {
    const { cols, rows, terrain, stir, ways, one, x: fx, y: fy } = this;
    const { ex, ey, sx, sy, rough, shade } = terrain;
    const { cloud, thunder } = weather;
    const cloudy = weather.fronts.length > 0;
    const { active: stirred, x: px, y: py } = stir;
    const gx = wind.x * wind.strength;
    const gy = wind.y * wind.strength;
    const dir = compass(wind.x, wind.y);
    const d0 = Math.floor(dir) % DIRS;
    const d1 = (d0 + 1) % DIRS;
    const t = dir - Math.floor(dir);
    const stepX = Math.round(wind.x);
    const stepY = Math.round(wind.y);
    const { fetch, most } = AIR;
    for (let cy = from; cy < to; cy++) {
      const above = Math.min(rows - 1, Math.max(0, cy - stepY)) * cols;
      const p = Math.min(pressure.rows - 1, cy >> 1) * pressure.cols;
      for (let cx = 0; cx < cols; cx++) {
        const c = cy * cols + cx;
        // Between highs and lows the air has a way of its own.
        const near = p + Math.min(pressure.cols - 1, cx >> 1);
        let ux = gx + pressure.x[near];
        let uy = gy + pressure.y[near];
        let land = (shade[c * DIRS + d0] * (1 - t) + shade[c * DIRS + d1] * t) / ONE;
        if (ways.length > 0) {
          one.x = ux;
          one.y = uy;
          let left = 1;
          for (const { storm, vx, vy } of ways) left *= stormWind((cx + 0.5) * CELL - storm.x, (cy + 0.5) * CELL - storm.y, storm.radius, storm.force, storm.spin, vx, vy, one);
          ux = one.x;
          uy = one.y;
          // It comes from somewhere else than the wind of the world.
          if (left < 0.9) land = terrain.factor(c, compass(ux, uy));
        }
        const upwind = above + Math.min(cols - 1, Math.max(0, cx - stepX));
        let f = land * (rough[c] * (1 - fetch) + rough[upwind] * fetch);
        if (cloudy) f *= 1 + cloud[c] * AIR.front + thunder[c] * AIR.thunder;
        let x = (ux * ex[c] + uy * sx[c]) * f;
        let y = (ux * ey[c] + uy * sy[c]) * f;
        if (stirred) {
          x += px[c];
          y += py[c];
        }
        let force = x * x + y * y;
        if (force > most * most) {
          const less = most / Math.sqrt(force);
          x *= less;
          y *= less;
          force = most * most;
        }
        fx[c] = x;
        fy[c] = y;
        if (force > this.rising) this.rising = force;
      }
    }
  }
}
