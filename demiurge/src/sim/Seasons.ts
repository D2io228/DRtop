import { CROP_AIR, GRASS_AIR, TICKS_PER_YEAR, YEAR, type AirCurve } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import type { World } from '../world/World';

const { swing: SWING, warmest, snow } = YEAR;
const wave = (year: number, peak: number): number => Math.cos((year - peak) * Math.PI * 2);

/** Degrees by which the air differs from the mean of the year, now. */
export const swingAt = (tick: number): number => SWING * wave(tick / TICKS_PER_YEAR, warmest);

/** Snow lies where the mean temperature is lower than this. It travels over the map and back once a year. */
export const snowlineAt = (tick: number): number => snow.middle + snow.reach * wave(tick / TICKS_PER_YEAR, snow.coldest);

/**
 * How much of a tile lies under snow while the snowline is at `line`, 0..1: what the season brings and what a front has left.
 * The edge is soft: patches first, then all of it.
 */
export const snowOn = (world: World, i: number, line: number): number => Math.min(1, depthOn(world, i, line));

/** The same without an upper limit: the deeper, the longer it takes to be gone. */
export function depthOn(world: World, i: number, line: number): number {
  const season = (line - world.temperature[i]) / snow.soft;
  return (season > 0 ? season * (1 - world.swept[i] / 255) : 0) + world.drift[i] / 255;
}

/** How well crops, or grass, grow in air of this temperature, 0..1. */
export const cropPace = (air: number): number => paceIn(air, CROP_AIR);
export const grassPace = (air: number): number => paceIn(air, GRASS_AIR);

function paceIn(air: number, { none, good, hot, worst, burnt }: AirCurve): number {
  if (air <= none) return 0;
  if (air < good) return (air - none) / (good - none);
  if (air <= hot) return 1;
  return Math.max(burnt, 1 - ((air - hot) / (worst - hot)) * (1 - burnt));
}

/** What the time of the year does to the air and to the ground. Whoever wants to know about cold or snow asks here. */
export class Seasons implements System {
  readonly id = 'seasons';
  readonly every = 1;
  /** See `swingAt` and `snowlineAt`. */
  swing = 0;
  line = 0;
  /** Degrees by which the air over a place differs from the season: fronts, woods, towns, dust (see `planet/Pressure`). */
  local = new Float32Array(1);
  private cols = 1;
  private side = 1 << 20;

  init(s: Sim): void {
    this.tick(s);
  }

  /** Cells of `side` tiles, `cols` in a row, `n` in all. */
  places(cols: number, side: number, n: number): void {
    this.cols = cols;
    this.side = side;
    this.local = new Float32Array(n);
  }

  tick(s: Sim): void {
    const ahead = s.climes.ahead(s);
    this.swing = swingAt(s.tick) + ahead;
    this.line = snowlineAt(s.tick) - ahead;
  }

  /** Temperature of the air at a tile in this moment, in °C. */
  airAt(world: World, i: number): number {
    const { side } = this;
    const { w } = world;
    return world.temperature[i] + this.swing + this.local[Math.floor(i / w / side) * this.cols + Math.floor((i % w) / side)];
  }

  /** How much of the ground lies under snow now, 0..1. */
  snowAt(world: World, i: number): number {
    return snowOn(world, i, this.line);
  }
}
