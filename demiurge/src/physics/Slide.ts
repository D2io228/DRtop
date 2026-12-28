import { FALL, FALLS, RUNS, type Run } from '../engine/config';
import { Toll } from '../sim/Toll';

export const RUN_OF: readonly Run[] = FALLS.map((id) => RUNS[id]);

/** What a slide is doing: cracks open above it, it runs, it lies and people dig, it is over. */
export const STAGE_OF_SLIDE = { cracks: 0, runs: 1, digs: 2, over: 3 } as const;

/** Why ground gave way: what set it off, and the wood that once held it. */
export interface Reason {
  readonly spark: number;
  /** What became of the wood (LOST_WOOD) and in which year. */
  readonly wood: number;
  readonly year: number;
}

/** One mass that comes down, from the first crack to the last thing said about it. */
export interface Slide {
  readonly id: number;
  /** Index in FALLS. */
  readonly kind: number;
  /** Middle of the scar, and the ticks at which it cracked and let go. */
  readonly x: number;
  readonly y: number;
  readonly born: number;
  readonly starts: number;
  /** Tiles that break loose, from the foot up, how deep each goes (height units), and how many have gone. */
  readonly scar: readonly number[];
  readonly deep: readonly number[];
  gone: number;
  readonly reason: Reason;
  readonly toll: Toll;
  stage: number;
  /** Volume that broke loose, and what it has picked up on the way. */
  volume: number;
  gained: number;
  /** Clods on the move; middle, direction and speed of them; how far the first and the last are ahead of the middle, and half their width. */
  moving: number;
  mx: number;
  my: number;
  ux: number;
  uy: number;
  speed: number;
  ahead: number;
  behind: number;
  wide: number;
  /** Where the first clod came to rest, or the farthest one. */
  toX: number;
  toY: number;
  /** Trees torn out, tiles of road covered, the river tile it lies in (-1 = none) and how much lies there. */
  trees: number;
  roads: number;
  fields: number;
  dam: number;
  dammed: number;
  /** Volume times speed that has gone into deep water since the last wave, and in all. */
  plunge: number;
  splash: number;
  splashX: number;
  splashY: number;
}

export const isSnow = (kind: number): boolean => kind === FALL.snow;

export function openSlide(id: number, kind: number, x: number, y: number, tick: number, crack: number, scar: number[], deep: number[], reason: Reason): Slide {
  return {
    id, kind, x, y, born: tick, starts: tick + crack, scar, deep, gone: 0, reason, toll: new Toll(), stage: STAGE_OF_SLIDE.cracks, volume: 0, gained: 0, moving: 0,
    mx: x, my: y, ux: 0, uy: 0, speed: 0, ahead: 0, behind: 0, wide: 1, toX: x, toY: y, trees: 0, roads: 0, fields: 0, dam: -1, dammed: 0, plunge: 0, splash: 0, splashX: 0, splashY: 0,
  };
}
