import { FORCES, SEAS, secondsToTicks, SURGE } from '../engine/config';
import type { Rect, System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import type { Push } from './Push';
import { SeaCells } from './SeaCells';
import { FORGETS, Shore } from './Shore';

const { cell: CELL, slices: SLICES } = SEAS;
const RUN = 4;
/** Seconds between two looks at the same cell. */
const DT = (RUN * SLICES) / secondsToTicks(1);
const GROW = 1 - Math.exp(-DT / SEAS.grow);
const FADE = 1 - Math.exp(-DT / SEAS.fade);
const WHITE = Math.exp(-DT / SEAS.white);
const SETTLE = 1 - Math.exp(-DT * SURGE.follow);
/** Height of a breaking wave per height unit of depth. */
const BREAKING = (SEAS.breaking * FORCES.meters) / SEAS.meters;
/** The wind is asked for in squares of two by two cells. */
const PATCH = 2;
/** Looks at the whole sea before the first tick, so that no world begins as a mirror. */
const AHEAD = 24;

const scratch: Push = { x: 0, y: 0 };

/**
 * The sea and its waves. Every cell holds the energy of its waves (the square of their height) and
 * where they go. Energy travels with the waves, the wind adds to it until the sea is as high as this
 * wind can make it, and without wind it runs on as swell and fades. How far the wind has come over
 * water (the fetch) needs no rule of its own: behind an island the waves have had no way to grow.
 */
export class Seas implements System {
  readonly id = 'seas';
  readonly every = RUN;
  readonly cells = new SeaCells();
  readonly shore = new Shore();
  /** Per cell (`cells.wide` side by side): height of the waves, and where they go as a unit vector. */
  high = new Float32Array(0);
  goX = new Float32Array(0);
  goY = new Float32Array(0);
  /** Strength of the breakers on the coast of a cell; and how far its water stands above its usual level. */
  surf = new Float32Array(0);
  surge = new Float32Array(0);
  /** Mean strength of the surf over the last years, and the strongest there is right now. */
  exposure = new Float32Array(0);
  wildest = 0;
  /** Energy, where it goes (a vector as long as the energy), and the energy of white water; and the same for the next turn. */
  private e = new Float32Array(0);
  private mx = new Float32Array(0);
  private my = new Float32Array(0);
  private white = new Float32Array(0);
  private e2 = new Float32Array(0);
  private mx2 = new Float32Array(0);
  private my2 = new Float32Array(0);
  private white2 = new Float32Array(0);
  /** Force and direction of the wind per patch. */
  private force = new Float32Array(0);
  private windX = new Float32Array(0);
  private windY = new Float32Array(0);
  private patches = 0;
  private slice = 0;
  /** The strongest surf seen on this look at the sea. */
  private wild = 0;
  private s: Sim | null = null;
  /** What `sample` has found. */
  private se = 0;
  private sx = 0;
  private sy = 0;
  private sw = 0;

  init(s: Sim): void {
    this.s = s;
    const { cells } = this;
    cells.begin(s.world);
    const n = cells.wide * cells.high;
    for (const key of ['high', 'goX', 'goY', 'surf', 'surge', 'exposure', 'e', 'mx', 'my', 'white', 'e2', 'mx2', 'my2', 'white2'] as const) this[key] = new Float32Array(n);
    this.patches = Math.ceil(cells.wide / PATCH);
    for (const key of ['force', 'windX', 'windY'] as const) this[key] = new Float32Array(this.patches * Math.ceil(cells.high / PATCH));
    this.slice = 0;
    this.shore.begin();
    this.feel(s, 0, 1);
    this.beyond(1);
    for (let k = 0; k < AHEAD * SLICES; k++) this.turn(s, false);
    this.exposure.set(this.surf);
  }

  tick(s: Sim): void {
    this.cells.tick();
    this.turn(s, true);
    this.shore.tick(s, this);
  }

  onRegionEdited({ x0, y0, x1, y1 }: Rect): void {
    this.cells.edited(x0, y0, x1, y1);
  }

  /** One slice of the sea; with the last one the new state takes the place of the old. */
  private turn(s: Sim, winds: boolean): void {
    const { cells, slice } = this;
    if (slice === 0) {
      cells.gather();
      this.beyond(GROW);
    }
    if (winds) this.feel(s, slice / SLICES, (slice + 1) / SLICES);
    const from = Math.floor((cells.count * slice) / SLICES);
    const to = Math.floor((cells.count * (slice + 1)) / SLICES);
    for (let k = from; k < to; k++) this.roll(s, cells.list[k]);
    this.slice = slice + 1;
    if (this.slice < SLICES) return;
    this.slice = 0;
    this.wildest = this.wild;
    this.wild = 0;
    [this.e, this.e2] = [this.e2, this.e];
    [this.mx, this.mx2] = [this.mx2, this.mx];
    [this.my, this.my2] = [this.my2, this.my];
    [this.white, this.white2] = [this.white2, this.white];
  }

  /** Asks for the wind over a share of the map. Under thunderclouds and in a blizzard it blows harder. */
  private feel(s: Sim, from: number, to: number): void {
    const { patches, force, windX, windY } = this;
    const { air, weather, blizzards, world } = s;
    const snow = blizzards.list.length > 0;
    const side = PATCH * CELL;
    for (let p = Math.floor(force.length * from), end = Math.floor(force.length * to); p < end; p++) {
      const x = Math.min(world.w - 0.5, ((p % patches) + 0.5) * side - CELL);
      const y = Math.min(world.h - 0.5, (Math.floor(p / patches) + 0.5) * side - CELL);
      const u = air.at(x, y, scratch);
      const cloud = Math.max(weather.thunderAt(x, y), snow ? blizzards.at(s, x, y) : 0);
      force[p] = Math.max(u, cloud > 0 ? SEAS.squall * Math.sqrt(cloud) : 0);
      windX[p] = u > 0 ? scratch.x / u : s.wind.x;
      windY[p] = u > 0 ? scratch.y / u : s.wind.y;
    }
  }

  /** The ocean around the map is as wide as you like: waves grow on it with time alone. */
  private beyond(share: number): void {
    const { wide, high } = this.cells;
    for (let x = 0; x < wide; x++) {
      this.outside(x, share);
      this.outside((high - 1) * wide + x, share);
    }
    for (let y = 1; y < high - 1; y++) {
      this.outside(y * wide, share);
      this.outside(y * wide + wide - 1, share);
    }
  }

  private outside(c: number, share: number): void {
    const { e, mx, my, force, windX, windY } = this;
    const p = this.patchOf(c);
    const goal = SEAS.beyond * energyOf(force[p]);
    const now = e[c] + (goal - e[c]) * (goal > e[c] ? share : share === 1 ? 1 : FADE);
    let x = mx[c] + (windX[p] * now - mx[c]) * share;
    let y = my[c] + (windY[p] * now - my[c]) * share;
    const long = Math.sqrt(x * x + y * y);
    if (long > 0) {
      x *= now / long;
      y *= now / long;
    }
    this.e[c] = this.e2[c] = now;
    this.mx[c] = this.mx2[c] = x;
    this.my[c] = this.my2[c] = y;
  }

  private patchOf(c: number): number {
    const { wide } = this.cells;
    return ((c / wide / PATCH) | 0) * this.patches + (((c % wide) / PATCH) | 0);
  }

  private roll(s: Sim, c: number): void {
    const { cells, high, goX, goY } = this;
    const { wide, pace } = cells;
    const p = this.patchOf(c);
    const force = this.force[p];
    const wx = this.windX[p];
    const wy = this.windY[p];
    let dx = goX[c];
    let dy = goY[c];
    if (dx === 0 && dy === 0) {
      dx = wx;
      dy = wy;
    }
    // Where the waves were that are here now: half of them came a little from the left, half from the right.
    const step = ((SEAS.slow + SEAS.fast * high[c]) * pace[c] * DT) / CELL;
    const side = step * SEAS.spread;
    const bx = (c % wide) - dx * step;
    const by = ((c / wide) | 0) - dy * step;
    this.se = this.sx = this.sy = this.sw = 0;
    this.sample(bx - dy * side, by + dx * side);
    this.sample(bx + dy * side, by - dx * side);
    let energy = this.se;
    let mx = this.sx;
    let my = this.sy;
    // Where they slow down they crowd together and rise.
    const before = pace[Math.round(by) * wide + Math.round(bx)];
    if (before > pace[c]) {
      const crowd = Math.min(1.25, before / pace[c]);
      energy *= crowd;
      mx *= crowd;
      my *= crowd;
    }
    const goal = energyOf(force);
    if (goal > energy) {
      const more = (goal - energy) * GROW;
      energy += more;
      mx += wx * more;
      my += wy * more;
    } else energy += (goal - energy) * FADE;
    const veer = Math.min(1, SEAS.turn * force * DT);
    mx += (wx * energy - mx) * veer + cells.bendX[c] * energy * SEAS.bend;
    my += (wy * energy - my) * veer + cells.bendY[c] * energy * SEAS.bend;
    // What is too high for the depth breaks.
    const most = Math.min(SEAS.most, BREAKING * (cells.depth[c] + this.surge[c]));
    let white = this.sw * WHITE;
    if (energy > most * most) {
      white += energy - most * most;
      energy = most * most;
    }
    const long = Math.sqrt(mx * mx + my * my);
    dx = long > 0 ? mx / long : wx;
    dy = long > 0 ? my / long : wy;
    this.e2[c] = energy;
    this.mx2[c] = dx * energy;
    this.my2[c] = dy * energy;
    this.white2[c] = white;
    high[c] = Math.sqrt(energy);
    goX[c] = dx;
    goY[c] = dy;
    this.strike(s, c, energy + white, goal, force * (wx * cells.landX[c] + wy * cells.landY[c]));
  }

  /** What the waves do to the coast beside a cell, and how high the water stands there. `onto` = force of the wind toward it. */
  private strike({ cyclones }: Sim, c: number, energy: number, goal: number, onto: number): void {
    const { cells, surge } = this;
    const { landX, landY, wide } = cells;
    let level = 0;
    if (landX[c] !== 0 || landY[c] !== 0) {
      const ahead = this.goX[c] * landX[c] + this.goY[c] * landY[c];
      // Waves that run away from a coast leave it in peace.
      const share = ahead >= 0 ? SEAS.along + (1 - SEAS.along) * ahead : SEAS.along * Math.max(0, 1 + ahead * 2);
      const surf = Math.sqrt(energy) * share;
      this.surf[c] = surf;
      this.exposure[c] += (surf - this.exposure[c]) * FORGETS;
      if (surf > this.wild) this.wild = surf;
      if (onto > SURGE.wind) {
        const way = goal > 0 ? Math.min(1, energy / goal) : 0;
        level = SURGE.setup * Math.min(1.6, (onto - SURGE.wind) / (1 - SURGE.wind)) * way * (1 + (SURGE.bay - 1) * cells.bay[c]);
      }
    } else this.surf[c] = 0;
    for (const { x, y, radius, force } of cyclones.list) {
      const far = Math.hypot(((c % wide) - 0.5) * CELL - x, (((c / wide) | 0) - 0.5) * CELL - y) / (radius * 2.5);
      if (far < 1) level += SURGE.pressure * force * (1 - far * far);
    }
    surge[c] += (Math.min(SURGE.most, level) - surge[c]) * SETTLE;
    if (level === 0 && surge[c] < 0.0001) surge[c] = 0;
  }

  /** Adds half of what there is between four cells. What stands on land was stopped by it. */
  private sample(x: number, y: number): void {
    const { cells, e, mx, my, white } = this;
    const { wide, pass } = cells;
    const u = Math.max(0, Math.min(wide - 1.001, x));
    const v = Math.max(0, Math.min(cells.high - 1.001, y));
    const cx = u | 0;
    const cy = v | 0;
    const fx = u - cx;
    const fy = v - cy;
    const a = cy * wide + cx;
    const b = a + wide;
    const wa = (1 - fx) * (1 - fy) * 0.5 * pass[a];
    const wb = fx * (1 - fy) * 0.5 * pass[a + 1];
    const wc = (1 - fx) * fy * 0.5 * pass[b];
    const wd = fx * fy * 0.5 * pass[b + 1];
    this.se += e[a] * wa + e[a + 1] * wb + e[b] * wc + e[b + 1] * wd;
    this.sx += mx[a] * wa + mx[a + 1] * wb + mx[b] * wc + mx[b + 1] * wd;
    this.sy += my[a] * wa + my[a + 1] * wb + my[b] * wc + my[b + 1] * wd;
    this.sw += white[a] * wa + white[a + 1] * wb + white[b] * wc + white[b + 1] * wd;
  }

  /** Mean of a layer over the cells around a place that have waves; 0 where there are none. */
  private mean(layer: Float32Array, x: number, y: number): number {
    const { wide, high, open } = this.cells;
    if (wide === 0) return 0;
    const u = Math.max(0, Math.min(wide - 1.001, x / CELL + 0.5));
    const v = Math.max(0, Math.min(high - 1.001, y / CELL + 0.5));
    const cx = u | 0;
    const cy = v | 0;
    const fx = u - cx;
    const fy = v - cy;
    const a = cy * wide + cx;
    const b = a + wide;
    const wa = open[a] > 0 ? (1 - fx) * (1 - fy) : 0;
    const wb = open[a + 1] > 0 ? fx * (1 - fy) : 0;
    const wc = open[b] > 0 ? (1 - fx) * fy : 0;
    const wd = open[b + 1] > 0 ? fx * fy : 0;
    const all = wa + wb + wc + wd;
    return all > 0 ? (layer[a] * wa + layer[a + 1] * wb + layer[b] * wc + layer[b + 1] * wd) / all : 0;
  }

  /** Height of the waves at a place, 1 = the wildest sea of an ordinary storm. */
  heightAt(x: number, y: number): number {
    const i = this.s?.world.at(x, y) ?? -1;
    return i >= 0 && this.s?.world.isDeep(i) ? this.mean(this.high, x, y) : 0;
  }

  /** Where the waves go, as a vector as long as they are high. Returns their height. */
  swellAt(x: number, y: number, out: Push): number {
    const high = this.heightAt(x, y);
    out.x = high === 0 ? 0 : this.mean(this.goX, x, y);
    out.y = high === 0 ? 0 : this.mean(this.goY, x, y);
    const long = Math.hypot(out.x, out.y);
    if (long > 0) {
      out.x *= high / long;
      out.y *= high / long;
    }
    return high;
  }

  /** How far the sea stands above its usual level, in height units. */
  surgeAt(x: number, y: number): number {
    return this.mean(this.surge, x, y);
  }

  /** How hard the sea breaks on the coast at this tile, on either side of the water line; 0 = no coast, or a calm one. */
  surfAt(x: number, y: number): number {
    return this.mean(this.surf, x, y);
  }

  /** The same as a mean over the last years: how exposed a coast is. */
  exposureAt(x: number, y: number): number {
    return this.mean(this.exposure, x, y);
  }

  /** The cell of a place, as an index into the layers of `cells`. */
  cellAt(x: number, y: number): number {
    const { wide, high } = this.cells;
    return Math.max(0, Math.min(high - 1, Math.floor(y / CELL) + 1)) * wide + Math.max(0, Math.min(wide - 1, Math.floor(x / CELL) + 1));
  }

  /** Force of the wind the waves here know of, with what storms add to it. */
  windAt(x: number, y: number): number {
    return this.cells.wide === 0 ? 0 : this.force[this.patchOf(this.cellAt(x, y))];
  }

  /** Tiles of open water against the wind up to the next land; -1 = there is none before the edge of the map. */
  fetchAt(x: number, y: number): number {
    const { cells } = this;
    const { wide, high, pass } = cells;
    let u = x / CELL + 0.5;
    let v = y / CELL + 0.5;
    const p = this.patchOf(Math.floor(v + 0.5) * wide + Math.floor(u + 0.5));
    const wx = this.windX[p] ?? 1;
    const wy = this.windY[p] ?? 0;
    for (let far = 0; ; far++, u -= wx, v -= wy) {
      const cx = Math.floor(u + 0.5);
      const cy = Math.floor(v + 0.5);
      if (cx < 1 || cy < 1 || cx > wide - 2 || cy > high - 2) return -1;
      if (far > 0 && pass[cy * wide + cx] < 0.4) return far * CELL;
    }
  }
}

/** Energy of the highest sea that a wind of this force can raise. */
function energyOf(force: number): number {
  const height = Math.min(SEAS.most, SEAS.full * force * force);
  return height * height;
}
