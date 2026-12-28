import { CLIMATE, CURRENTS as C, PLOT, SEA, WATER } from '../engine/config';
import type { World } from './World';

/** East wind near the equator, west wind in the middle latitudes, east wind near the poles; 1 = full force to the east. */
const windAt = (latitude: number): number => -Math.cos(latitude * Math.PI * 2);

/**
 * The great currents (after Stommel, 1948): the wind of each latitude turns the water of every basin, and since the world
 * turns as well, all of them crowd to its western shore. What they carry along makes coasts warmer or colder than their latitude.
 */
export class Currents {
  wide = 0;
  high = 0;
  /** Stream function: water runs along its lines. */
  private psi = new Float32Array(0);
  private open = new Uint8Array(0);
  /** Speed at every cell, in tiles per second. */
  x = new Float32Array(0);
  y = new Float32Array(0);
  /** Degrees by which the water, and the land behind the coast, differ from their latitude. */
  heat = new Float32Array(0);
  private heat2 = new Float32Array(0);

  *solve(world: World): Generator<number> {
    this.measure(world);
    if (world.params.kind === 'grassland') return;
    for (let n = 0; n < C.sweeps; n++) {
      this.turn();
      if ((n & 15) === 15) yield 0;
    }
    this.speeds();
    yield 0;
    for (let n = 0; n < C.warm; n++) {
      this.warm();
      if ((n & 15) === 15) yield 0;
    }
    this.inland();
  }

  /** Degrees at a place, evenly between the cells. */
  heatAt(x: number, y: number): number {
    return this.mean(this.heat, x, y);
  }

  /** Tiles per second. */
  speedAt(x: number, y: number): number {
    return Math.hypot(this.mean(this.x, x, y), this.mean(this.y, x, y));
  }

  mean(layer: Float32Array, x: number, y: number): number {
    const { wide, high } = this;
    const u = Math.max(0, Math.min(wide - 1.001, x / PLOT - 0.5));
    const v = Math.max(0, Math.min(high - 1.001, y / PLOT - 0.5));
    const cx = u | 0;
    const cy = v | 0;
    const [fx, fy] = [u - cx, v - cy];
    const c = cy * wide + cx;
    return (layer[c] * (1 - fx) + layer[c + 1] * fx) * (1 - fy) + (layer[c + wide] * (1 - fx) + layer[c + wide + 1] * fx) * fy;
  }

  isOpen(c: number): boolean {
    return this.open[c] === 1;
  }

  private measure(world: World): void {
    const { w, h, water, height } = world;
    const [wide, high] = [Math.ceil(w / PLOT), Math.ceil(h / PLOT)];
    if (wide !== this.wide || high !== this.high) {
      this.wide = wide;
      this.high = high;
      this.psi = new Float32Array(wide * high);
      this.open = new Uint8Array(wide * high);
      for (const key of ['x', 'y', 'heat', 'heat2'] as const) this[key] = new Float32Array(wide * high);
    }
    this.heat.fill(0);
    for (let cy = 0; cy < high; cy++) {
      for (let cx = 0; cx < wide; cx++) {
        let sea = 0;
        for (let k = 0; k < 16; k++) {
          const i = Math.min(h - 1, cy * PLOT + 1 + (k >> 2) * 2) * w + Math.min(w - 1, cx * PLOT + 1 + (k & 3) * 2);
          if (water[i] === WATER.ocean || (water[i] === 0 && height[i] < SEA)) sea++;
        }
        const c = cy * wide + cx;
        this.open[c] = sea >= 9 && cx > 0 && cy > 0 && cx < wide - 1 && cy < high - 1 ? 1 : 0;
        if (this.open[c] === 0) this.psi[c] = 0;
      }
    }
  }

  /** One sweep from the east to the west: that is the way in which the solution spreads. */
  private turn(): void {
    const { wide, high, psi, open } = this;
    // A basin of any size of map has the same latitudes in it.
    const grid = 64 / high;
    for (let cy = 1; cy < high - 1; cy++) {
      const north = Math.abs((cy + 0.0) / high - 0.5) * 2;
      const south = Math.abs((cy + 1.0) / high - 0.5) * 2;
      const force = (windAt(south) - windAt(north)) / grid;
      for (let cx = wide - 2, c = cy * wide + cx; cx > 0; cx--, c--) {
        if (open[c] === 0) continue;
        const next = (C.drag * (psi[c - 1] + psi[c + 1] + psi[c - wide] + psi[c + wide]) + C.spin * grid * psi[c + 1] - force * 10) / (4 * C.drag + C.spin * grid);
        psi[c] += (next - psi[c]) * C.over;
      }
    }
  }

  private speeds(): void {
    const { wide, high, psi, open, x, y } = this;
    const pace = C.pace * (64 / high);
    for (let cy = 0; cy < high; cy++) {
      for (let cx = 0; cx < wide; cx++) {
        const c = cy * wide + cx;
        x[c] = y[c] = 0;
        if (open[c] === 0) continue;
        const u = ((psi[c + wide] - psi[c - wide]) / 2) * pace;
        const v = (-(psi[c + 1] - psi[c - 1]) / 2) * pace;
        const fast = Math.sqrt(u * u + v * v);
        const share = fast > C.most ? C.most / fast : 1;
        x[c] = u * share;
        y[c] = v * share;
      }
    }
  }

  /** The water brings along the warmth of where it comes from, and loses it on the way. */
  private warm(): void {
    const { wide, high, open, x, y, heat } = this;
    // Degrees from one row of cells to the next.
    const step = ((CLIMATE.poles - CLIMATE.equator) * 2) / high;
    for (let cy = 1; cy < high - 1; cy++) {
      const slope = (cy + 0.5) / high < 0.5 ? -step : step;
      for (let cx = 1; cx < wide - 1; cx++) {
        const c = cy * wide + cx;
        if (open[c] === 0) continue;
        const [u, v] = [x[c] * 1.6, y[c] * 1.6];
        const e = u > 0 ? c - 1 : c + 1;
        const s = v > 0 ? c - wide : c + wide;
        const [au, av] = [open[e] === 1 ? Math.abs(u) : 0, open[s] === 1 ? Math.abs(v) : 0];
        let around = 0;
        let sides = 0;
        for (const n of [c - 1, c + 1, c - wide, c + wide]) {
          if (open[n] === 0) continue;
          around += heat[n];
          sides++;
        }
        // Water that comes from another latitude brings the difference with it.
        const brings = av * (heat[s] - Math.sign(v) * slope);
        heat[c] = (au * heat[e] + brings + C.mix * around) / (au + av + C.mix * sides + C.loses);
      }
    }
  }

  private inland(): void {
    const { wide, high, open, heat, heat2 } = this;
    // What counts is the difference between shores of the same latitude.
    for (let cy = 0; cy < high; cy++) {
      let sum = 0;
      let n = 0;
      for (let c = cy * wide, end = c + wide; c < end; c++) {
        if (open[c] === 0) continue;
        sum += heat[c];
        n++;
      }
      for (let c = cy * wide, end = c + wide; c < end; c++) heat[c] = open[c] === 1 ? Math.max(-C.degrees, Math.min(C.degrees, heat[c] - sum / n)) : 0;
    }
    for (let n = 0; n < C.cells; n++) {
      heat2.set(heat);
      for (let c = 0; c < heat.length; c++) {
        if (open[c] === 1) continue;
        const [cx, cy] = [c % wide, (c / wide) | 0];
        let most = 0;
        for (let d = 0; d < 4; d++) {
          if (d === 0 ? cx === 0 : d === 1 ? cx === wide - 1 : d === 2 ? cy === 0 : cy === high - 1) continue;
          const near = heat2[d === 0 ? c - 1 : d === 1 ? c + 1 : d === 2 ? c - wide : c + wide];
          if (Math.abs(near) > Math.abs(most)) most = near;
        }
        heat[c] = heat2[c] * 0.4 + most * C.inland * 0.6;
      }
    }
  }
}
