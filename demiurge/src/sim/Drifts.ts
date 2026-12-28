import { DRIFTS, SHOWER, SOIL, TICKS_PER_SEASON, TICKS_PER_YEAR, WATER, WEATHER } from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { Weather } from './Weather';

const { cell: CELL } = WEATHER;
/** Ticks between two visits of the same tile. */
const RUN_TICKS = WEATHER.every * SHOWER.visits;

/** Share of snow in what falls through air of this temperature, 0..1. */
export const frostOf = (air: number): number => Math.max(0, Math.min(1, (DRIFTS.below - air) / DRIFTS.sleet + 0.5));

/**
 * What a front leaves on the ground: rain wets it, snow lies on top of what the season brings and
 * melts with the air. Cells of the weather map take turns, so a run looks at a quarter of them.
 */
export class Drifts {
  /** Cells in which snow lies. */
  private lying = new Uint8Array(0);
  /** Rain, and by how many degrees the clouds cool the air, at the four corners of the cell at hand. */
  private readonly corners = new Float32Array(4);
  private readonly colder = new Float32Array(4);
  private turn = 0;
  /** The year in which the first snow has been told of. */
  private told = -1;

  init({ cols, rows }: Weather): void {
    this.lying = new Uint8Array(cols * rows);
    this.turn = 0;
    this.told = -1;
  }

  /** Snow has come to lie in a cell that did not fall there. */
  lie(cell: number): void {
    this.lying[cell] = 1;
  }

  tick(s: Sim, weather: Weather): void {
    const { lying } = this;
    const { cols, rows, rain, chill } = weather;
    this.turn = (this.turn + 1) % SHOWER.visits;
    const { visits } = SHOWER;
    // A front is over a place for a few visits only. Were whole rows visited at once, some of them would get more than others.
    for (let cy = 0; cy < rows; cy++) {
      const first = (this.turn + cy * 2 + ((cy >> 1) & 1)) % visits;
      for (let cx = first, c = cy * cols + first; cx < cols; cx += visits, c += visits) {
        const rains = weather.fronts.length > 0 && surround(rain, cols, rows, cx, cy, this.corners) > SHOWER.least;
        if (!rains && lying[c] === 0) continue;
        surround(chill, cols, rows, cx, cy, this.colder);
        lying[c] = this.visit(s, cx, cy, rains) ? 1 : 0;
      }
    }
  }

  /** One cell gets its rain or snow. True while snow lies in it. */
  private visit(s: Sim, cx: number, cy: number, rains: boolean): boolean {
    const { world, seasons, soil } = s;
    const { w, water, wet, drift, fire, temperature } = world;
    const [nw, ne, sw, se] = this.corners;
    const { colder } = this;
    const { swing } = seasons;
    const x1 = Math.min(w, (cx + 1) * CELL);
    const y1 = Math.min(world.h, (cy + 1) * CELL);
    let lies = false;
    for (let y = cy * CELL; y < y1; y++) {
      const v = (y - cy * CELL + 0.5) / CELL;
      const slope = rains ? ((ne - nw) * (1 - v) + (se - sw) * v) / CELL : 0;
      let down = rains ? nw * (1 - v) + sw * v - slope / 2 : 0;
      const step = ((colder[1] - colder[0]) * (1 - v) + (colder[3] - colder[2]) * v) / CELL;
      let chill = colder[0] * (1 - v) + colder[2] * v - step / 2;
      for (let i = y * w + cx * CELL, end = y * w + x1; i < end; i++) {
        down += slope;
        chill += step;
        if (water[i] !== WATER.none) continue;
        const air = temperature[i] + swing - chill;
        const frost = down > 0 ? frostOf(air) : 0;
        const poured = down * (1 - frost);
        if (poured > 0 && wet[i] < SHOWER.most) wet[i] = Math.min(SHOWER.most, wet[i] + SHOWER.wetting * poured);
        const was = drift[i];
        if (was === 0 && frost === 0) {
          if (poured > 0) soil.soakUp(s, i, poured * SOIL.rain, 0, air, RUN_TICKS);
          continue;
        }
        const lost = was === 0 ? 0 : DRIFTS.settle + (air > 0 ? Math.min(DRIFTS.thaw, air * DRIFTS.melt) : 0) + poured * DRIFTS.washed;
        const now = fire[i] !== 0 ? 0 : Math.max(0, Math.min(255, was + frost * down * DRIFTS.fall - lost));
        drift[i] = now;
        // Meltwater and the rain that falls into it reach the ground together.
        const melted = air > 0 ? (Math.min(was, lost) / 255) * SOIL.drift : 0;
        if (melted + poured > 0) soil.soakUp(s, i, poured * SOIL.rain, melted, air, RUN_TICKS);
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

/** A map of the weather at the four corners of a cell, between it and its neighbors: showers have no square edges. Returns the sum. */
function surround(map: Float32Array, cols: number, rows: number, cx: number, cy: number, out: Float32Array): number {
  const c = cy * cols + cx;
  const west = cx > 0 ? -1 : 0;
  const east = cx < cols - 1 ? 1 : 0;
  const north = cy > 0 ? -cols : 0;
  const south = cy < rows - 1 ? cols : 0;
  const left = map[c + west] + map[c];
  const right = map[c] + map[c + east];
  out[0] = (left + map[c + north + west] + map[c + north]) / 4;
  out[1] = (right + map[c + north] + map[c + north + east]) / 4;
  out[2] = (left + map[c + south + west] + map[c + south]) / 4;
  out[3] = (right + map[c + south] + map[c + south + east]) / 4;
  return out[0] + out[1] + out[2] + out[3];
}
