import { DRIFTS, SHOWER, TICKS_PER_SEASON, TICKS_PER_YEAR, WATER, WEATHER } from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { Weather } from './Weather';

const { cell: CELL } = WEATHER;

/** Share of snow in what falls through air of this temperature, 0..1. */
export const frostOf = (air: number): number => Math.max(0, Math.min(1, (DRIFTS.below - air) / DRIFTS.sleet + 0.5));

/**
 * What a front leaves on the ground: rain wets it, snow lies on top of what the season brings and
 * melts with the air. Cells of the weather map take turns, so a run looks at a quarter of them.
 */
export class Drifts {
  /** Cells in which snow lies. */
  private lying = new Uint8Array(0);
  private readonly corners = new Float32Array(4);
  private turn = 0;
  /** The year in which the first snow has been told of. */
  private told = -1;

  init({ cols, rows }: Weather): void {
    this.lying = new Uint8Array(cols * rows);
    this.turn = 0;
    this.told = -1;
  }

  tick(s: Sim, weather: Weather): void {
    const { lying } = this;
    const { cols, rows, chill } = weather;
    this.turn = (this.turn + 1) % SHOWER.visits;
    for (let cy = this.turn; cy < rows; cy += SHOWER.visits) {
      for (let cx = 0, c = cy * cols; cx < cols; cx++, c++) {
        const rains = weather.fronts.length > 0 && this.surround(weather, cx, cy);
        if (rains || lying[c] !== 0) lying[c] = this.visit(s, cx, cy, rains, chill[c]) ? 1 : 0;
      }
    }
  }

  /** Rain at the four corners of a cell, between it and its neighbors: showers have no square edges. False when it is dry. */
  private surround({ cols, rows, rain }: Weather, cx: number, cy: number): boolean {
    const { corners } = this;
    const c = cy * cols + cx;
    const west = cx > 0 ? -1 : 0;
    const east = cx < cols - 1 ? 1 : 0;
    const north = cy > 0 ? -cols : 0;
    const south = cy < rows - 1 ? cols : 0;
    const left = rain[c + west] + rain[c];
    const right = rain[c] + rain[c + east];
    corners[0] = (left + rain[c + north + west] + rain[c + north]) / 4;
    corners[1] = (right + rain[c + north] + rain[c + north + east]) / 4;
    corners[2] = (left + rain[c + south + west] + rain[c + south]) / 4;
    corners[3] = (right + rain[c + south] + rain[c + south + east]) / 4;
    return corners[0] + corners[1] + corners[2] + corners[3] > SHOWER.least;
  }

  /** One cell gets its rain or snow. True while snow lies in it. */
  private visit(s: Sim, cx: number, cy: number, rains: boolean, chill: number): boolean {
    const { world, seasons } = s;
    const { w, water, wet, drift, fire, temperature } = world;
    const [nw, ne, sw, se] = this.corners;
    const cooler = seasons.swing - chill;
    const x1 = Math.min(w, (cx + 1) * CELL);
    const y1 = Math.min(world.h, (cy + 1) * CELL);
    let lies = false;
    for (let y = cy * CELL; y < y1; y++) {
      const v = (y - cy * CELL + 0.5) / CELL;
      const slope = rains ? ((ne - nw) * (1 - v) + (se - sw) * v) / CELL : 0;
      let down = rains ? nw * (1 - v) + sw * v - slope / 2 : 0;
      for (let i = y * w + cx * CELL, end = y * w + x1; i < end; i++) {
        down += slope;
        if (water[i] !== WATER.none) {
          // Water takes the rain. This is the one place where a front rains on a river:
          // `water[i]` is WATER.river, and `down` above SHOWER.heavy is a downpour.
          continue;
        }
        const air = temperature[i] + cooler;
        const frost = down > 0 ? frostOf(air) : 0;
        const poured = down * (1 - frost);
        if (poured > 0 && wet[i] < SHOWER.most) wet[i] = Math.min(SHOWER.most, wet[i] + SHOWER.wetting * poured);
        const was = drift[i];
        if (was === 0 && frost === 0) continue;
        const lost = was === 0 ? 0 : DRIFTS.settle + (air > 0 ? air * DRIFTS.melt : 0) + poured * DRIFTS.washed;
        const now = fire[i] !== 0 ? 0 : Math.max(0, Math.min(255, was + frost * down * DRIFTS.fall - lost));
        drift[i] = now;
        if (now > 0) lies = true;
      }
    }
    if (lies && Math.min(nw, se) > SHOWER.heavy) this.tell(s, (cx + 0.5) * CELL, (cy + 0.5) * CELL);
    return lies;
  }

  /** The first snow of a winter over a town is worth a word. */
  private tell(s: Sim, x: number, y: number): void {
    const year = Math.floor(s.tick / TICKS_PER_YEAR);
    if (year === this.told || s.tick % TICKS_PER_YEAR < TICKS_PER_SEASON * 2) return;
    const { world } = s;
    const i = world.at(x, y);
    const city = i < 0 || world.drift[i] === 0 ? null : s.cities.get(world.owner[i]);
    if (!city) return;
    this.told = year;
    s.events.emit('snow.first', 0, { name: city.name }, city.x, city.y);
  }
}
