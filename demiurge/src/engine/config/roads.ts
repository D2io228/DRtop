import { TICKS_PER_SEASON } from './time';

/** What footsteps make of the ground. Nobody ever places a road. */
export const ROAD = { none: 0, path: 1, road: 2, stone: 3 } as const;
export const ROAD_KEYS = ['none', 'path', 'road', 'stone'] as const;

const STEP = 16;
export const ROADS = {
  /** Trace of one footstep, and of one under a load. */
  step: STEP,
  loaded: STEP * 2,
  /** The whole map is weathered once in this many ticks; this share of all traces stays. */
  slices: TICKS_PER_SEASON,
  keep: 0.92,
  /** Traces from which the ground turns into the next level, and below which it falls back. */
  up: [0, 26 * STEP, 90 * STEP, 260 * STEP],
  down: [0, 13 * STEP, 52 * STEP, 170 * STEP],
  /** Grass lost under every footstep. */
  trample: 5,
  /** Paving: only a settlement of this rank and age does it, within its reach, with stone from its own store. */
  paver: 2,
  era: 2,
  stone: 1,
  spare: 12,
  /** Speed of walkers by level; a path through a river is a ford, everything above is a bridge. */
  pace: [1, 1.12, 1.3, 1.5],
  ford: 0.85,
  /** Fords and bridges are more than this many tiles apart. */
  apart: 3,
  /** Walkers farther than this from their goal look this far ahead and turn this much toward trodden ground. */
  free: 1.6,
  ahead: 1.25,
  turn: 0.5,
  tempt: 0.1,
  /** Waypoints on a road keep at most this many tiles apart, so that nobody cuts its corners. */
  stride: 4,
} as const;
