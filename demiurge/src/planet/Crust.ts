import { BIOME, CRUST, PLOT, QUAKE, ROCK, ROCKS, TICKS_PER_YEAR } from '../engine/config';
import { Noise } from '../engine/Noise';
import { domainRng, hash01, type Rng } from '../engine/Rng';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { reachOf } from '../sim/Quakes';
import { landHeight, type World } from '../world/World';
import { platesOf, SEAM, strengthOf, type PlateMap } from './Plates';

const PORES = Float32Array.from(ROCKS, ({ pores }) => pores);
/** How well the rock below lets water in, against ordinary ground. */
export const poresOf = (world: World, i: number): number => PORES[world.rock[i]];

/**
 * The crust: what the land is made of, and the plates it rides on. Along their seams tension builds up year by year;
 * where it is more than the rock bears, it breaks loose as a quake, below the sea too. Nothing here is a die that is rolled.
 */
export class Crust implements System {
  readonly id = 'crust';
  readonly every = TICKS_PER_YEAR;
  map: PlateMap = { wide: 0, high: 0, plates: [], plate: new Uint8Array(0), seam: new Uint8Array(0), rate: new Float32Array(0), lift: new Float32Array(0) };
  /** Tension per cell as a share of what its rock bears, only at seams; and the year of the last quake there, plus 1. */
  tension = new Float32Array(0);
  readonly broke = new Map<number, number>();
  /** What each cell of a seam bears: hard rock and rough spots hold out longer, and break the worse for it. */
  private bears = new Float32Array(0);
  /** Tension per tile per year of movement. */
  private gain = 0;

  init(s: Sim): void {
    const { world } = s;
    const seed = world.params.seed.value;
    const { past } = s.kit;
    if (!past) this.layRock(world, domainRng(seed, 11));
    const rng = domainRng(seed, 12);
    this.map = past ? past.map : platesOf(world, rng);
    const { seam, rate } = this.map;
    this.tension = new Float32Array(seam.length);
    this.bears = new Float32Array(seam.length);
    this.broke.clear();
    const noise = new Noise(rng);
    let seams = 0;
    let moves = 0;
    for (let c = 0; c < seam.length; c++) {
      if (seam[c] === SEAM.none) continue;
      const [x, y] = [c % this.map.wide, (c / this.map.wide) | 0];
      const v = 0.5 + 0.5 * noise.fbm(x * 0.13, y * 0.13, 3) * 1.6;
      const rough = 0.5 + 0.5 * noise.fbm(x * 0.21 + 60, y * 0.21, 2) * 1.8;
      this.bears[c] = strengthOf(this.rockOf(world, c)) * (CRUST.rough[0] + (CRUST.rough[1] - CRUST.rough[0]) * Math.min(1, Math.max(0, rough)));
      this.tension[c] = CRUST.start[0] + (CRUST.start[1] - CRUST.start[0]) * Math.min(1, Math.max(0, v));
      seams++;
      moves += rate[c];
    }
    // A quake frees the seam for some cells around it: so many pieces take turns.
    const pieces = Math.max(1, (seams * PLOT) / (CRUST.relief * reachOf(CRUST.size[0] + CRUST.size[1] / 3)));
    this.gain = moves === 0 ? 0 : seams / moves / (pieces * CRUST.years);
  }

  /** Layers that were folded and cut: broad bands of rock, silt in the lowlands, basalt where the crust parts. */
  private layRock(world: World, rng: Rng): void {
    const { w, h, rock, height } = world;
    const noise = new Noise(rng);
    const [ox, oy] = [rng.float() * 50, rng.float() * 50];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const up = landHeight(height[i]);
        const band = noise.fbm(ox + x / 70, oy + y / 70, 3) + up * 0.7;
        const fold = noise.fbm(oy - x / 38, ox + y / 38, 2);
        rock[i] = up < 0.06 && fold > -0.12 ? ROCK.silt
          : band > 0.42 ? ROCK.granite
          : band > 0.24 ? (fold > 0 ? ROCK.slate : ROCK.granite)
          : band > 0.02 ? (fold > 0.05 ? ROCK.limestone : ROCK.slate)
          : fold > 0.18 ? ROCK.basalt : ROCK.sandstone;
      }
    }
  }

  cellAt(x: number, y: number): number {
    const { wide, high } = this.map;
    return Math.min(high - 1, Math.max(0, (y / PLOT) | 0)) * wide + Math.min(wide - 1, Math.max(0, (x / PLOT) | 0));
  }

  /** What a tile is made of; lava that has set is new rock. */
  rockAt(world: World, i: number): number {
    return world.biome[i] === BIOME.basalt ? ROCK.basalt : world.rock[i];
  }

  /** Height units per year that the ground rises at a place. */
  liftAt(x: number, y: number): number {
    const { wide, high, lift } = this.map;
    const fx = Math.min(wide - 1.001, Math.max(0, x / PLOT - 0.5));
    const fy = Math.min(high - 1.001, Math.max(0, y / PLOT - 0.5));
    const c = (fy | 0) * wide + (fx | 0);
    const [u, v] = [fx - (fx | 0), fy - (fy | 0)];
    return (lift[c] * (1 - u) + lift[c + 1] * u) * (1 - v) + (lift[c + wide] * (1 - u) + lift[c + wide + 1] * u) * v;
  }

  /** Once a year the plates have moved on. */
  tick(s: Sim): void {
    const { seam, rate, wide } = this.map;
    for (let c = 0; c < seam.length; c++) if (seam[c] !== SEAM.none) this.tension[c] += (rate[c] * this.gain) / this.bears[c];
    const year = Math.round(s.tick / TICKS_PER_YEAR);
    if (year < QUAKE.natural.quietYears) {
      for (let c = 0; c < seam.length; c++) this.tension[c] = Math.min(this.tension[c], 0.98);
      return;
    }
    const top = this.tightest();
    if (top >= 0 && this.tension[top] >= CRUST.groans && this.tension[top] < 1) this.groan(s, (top % wide) * PLOT, ((top / wide) | 0) * PLOT);
    this.slip(s, top, year);
    if (year >= CRUST.quiet) this.vent(s, year);
  }

  /** The seam cell nearest to breaking; -1 = the crust is whole. */
  tightest(): number {
    let top = -1;
    for (let c = 0; c < this.tension.length; c++) if (this.tension[c] > 0 && (top < 0 || this.tension[c] > this.tension[top])) top = c;
    return top;
  }

  /** What has been held back breaks loose: the longer and the harder the rock, the worse. */
  private slip(s: Sim, c: number, year: number): void {
    if (c < 0 || this.tension[c] < 1) return;
    const { wide, high, seam } = this.map;
    const seed = s.world.params.seed.value & 0xffff;
    const x = Math.min(s.world.w - 2, ((c % wide) + hash01(year, seed, 1409)) * PLOT);
    const y = Math.min(s.world.h - 2, (((c / wide) | 0) + hash01(year, seed, 1411)) * PLOT);
    // Whatever is nearly as tense around it breaks with it.
    let along = 0;
    for (let ny = Math.max(0, ((c / wide) | 0) - 4); ny <= Math.min(high - 1, ((c / wide) | 0) + 4); ny++) {
      for (let nx = Math.max(0, (c % wide) - 4); nx <= Math.min(wide - 1, (c % wide) + 4); nx++) {
        const n = ny * wide + nx;
        if (seam[n] === SEAM.none) continue;
        const ready = Math.min(1, this.tension[n]);
        along += ready * ready * this.bears[n];
      }
    }
    const size = CRUST.size[0] + CRUST.size[1] * Math.min(1, (along / CRUST.great) ** 1.5);
    s.quakes.strike(s, x, y, size, 1, true);
    this.broke.set(c, year + 1);
  }

  /** The ground has moved at (x, y): what was tense there is so no longer, whoever has shaken it. */
  ease(x: number, y: number, size: number): void {
    const { wide, high } = this.map;
    const reach = reachOf(size) * CRUST.relief;
    for (let c = 0; c < wide * high; c++) {
      if (this.tension[c] === 0) continue;
      const d = Math.hypot(((c % wide) + 0.5) * PLOT - x, (((c / wide) | 0) + 0.5) * PLOT - y) / reach;
      if (d < 1) this.tension[c] *= 1 - CRUST.frees * (1 - d * d);
    }
  }

  /** Birds and beasts hear it before it comes. */
  private groan(s: Sim, x: number, y: number): void {
    s.effects.sound('rumble', x, y, 0.5, 0.6);
    s.effects.scatterBirds(x, y, 14);
    if (!s.world.isDeep(s.world.at(x, y))) s.effects.burst('dust', x + 0.5, y + 0.5, 1);
  }

  /** Where plates part or dive, fire finds its way up: most often on the floor of the sea, where it builds islands. */
  private vent(s: Sim, year: number): void {
    const { world, volcanoes } = s;
    const seed = world.params.seed.value & 0xffff;
    if (hash01(year, seed, 1423) >= 1 / CRUST.vents) return;
    const { seam, wide, plates, plate } = this.map;
    const radius = CRUST.cone[0] + (CRUST.cone[1] - CRUST.cone[0]) * hash01(year, seed, 1427);
    for (let k = 0; k < 400; k++) {
      const c = Math.floor(hash01(year * 512 + k, seed, 1429) * seam.length);
      if (seam[c] === SEAM.none || seam[c] === SEAM.slip || (seam[c] === SEAM.fold && !plates[plate[c]].oceanic)) continue;
      const x = ((c % wide) + 0.5) * PLOT;
      const y = (((c / wide) | 0) + 0.5) * PLOT;
      const i = world.at(x, y);
      if (i < 0 || world.owner[i] !== 0 || s.cities.nearest(-1, x, y, CRUST.apart) || !volcanoes.possible(world, x, y, radius)) continue;
      if (volcanoes.at(x, y)) continue;
      volcanoes.call(s, x, y, radius);
      return;
    }
  }

  private rockOf(world: World, c: number): number {
    const x = Math.min(world.w - 1, (c % this.map.wide) * PLOT + PLOT / 2);
    return world.rock[Math.min(world.h - 1, ((c / this.map.wide) | 0) * PLOT + PLOT / 2) * world.w + x];
  }
}
