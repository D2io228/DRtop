import type { RampId } from './palette';

/** How animals are drawn, and the life that is only there to be seen (section 7.4, ambient life). */
export const CREATURE_LOOK = {
  /** Seconds between two breaths of a standing animal. */
  breath: 1.2,
  /** Frames per walk cycle, and how much faster the legs move in a run. */
  steps: 4,
  runCadence: 1.6,
  /** From this share of its top speed an animal is drawn running. */
  runFrom: 0.62,
  chewSeconds: 0.35,
  /** Ticks a tool stays down after a stroke. */
  strokeTicks: 4,
  tumblesPerSecond: 2.4,
  /** Seconds from one blow with a tool or a weapon to the next. */
  blow: 0.6,
  /** Ticks a hit is drawn white. */
  flash: 2,
  /** How far fish and swimmers are below the surface: opacity and native pixels. */
  fishAlpha: 0.72,
  swimDepth: 0.45,
  wadeDepth: 1,
  /** Shadow size per species, -1 = none. */
  shadow: [0, 1, 1, 1, 2, -1, 0, 0, 1, 1, 0],
  shadowFade: 6,
  /** Last share of its time in which a carcass fades away. */
  carcassFade: 0.6,
  /** Creatures under the cursor get their outline from this zoom on. */
  haloZoom: 5,
} as const;

/** Colors on the map from far away: easy to tell apart on green, sand and snow. */
export const MARKER_COLORS: ReadonlyArray<readonly [RampId, 0 | 1 | 2 | 3 | 4]> = [
  ['furFawn', 4], ['wool', 4], ['furDeer', 3], ['danger', 3], ['gold', 2], ['foam', 3],
  ['skinFair', 4], ['skinElf', 4], ['hairRed', 3], ['skinOrc', 3], ['skinDead', 3],
];

export const BIRDS = {
  flocks: 3,
  size: [6, 20],
  /** Tiles per second, and the height they fly at. */
  speed: 5.5,
  panic: 9,
  height: [2.6, 5],
  /** Seconds in the air between two rests, and on a branch. */
  fly: [9, 22],
  rest: [8, 26],
  /** Seconds until they look for a tree at nightfall, and at most after dawn until they leave it. */
  toBed: 1.5,
  wake: 4,
  /** Height of a perch above the foot of the tree. */
  perch: 1.5,
  /** Boids. */
  near: 1,
  apart: 6,
  together: 0.7,
  align: 1.4,
  steer: 7,
  /** Seconds a frightened bird flies on its own. */
  fright: 2.4,
  /** A flock farther from the view than this many tiles beyond its edge joins the player again. */
  beyond: 26,
  flapsPerSecond: 7,
} as const;

export const BUTTERFLIES = {
  count: 26,
  /** Tiles tried per second for a flowery place. */
  tries: 30,
  grass: 150,
  life: [9, 20],
  speed: 0.9,
  height: [0.35, 0.9],
  flapsPerSecond: 9,
  /** Zoom from which they can be seen. */
  zoom: 11,
} as const;

export const LEAPS = {
  /** Expected leaps per second and visible fish. */
  rate: 0.035,
  most: 4,
  seconds: 0.75,
  height: 1.1,
  reach: 1.5,
  zoom: 10,
} as const;

/** Heat map of animal density. */
export const LIFE_MAP = {
  /** Tiles per cell. */
  cell: 4,
  refreshMs: 500,
  /** Passes of a 3×3 blur, and how much of a change shows at once. */
  blur: 3,
  blend: 0.45,
  /** Animals per cell (after blurring) that count as very lively. */
  full: 2,
} as const;

/** Brush preview, target rings and the brackets of a selection (section 7.5). */
export const OVERLAY = {
  /** Dashes of the outline in CSS pixels, and how fast they walk (pixels per second). */
  dash: 6,
  gap: 4,
  walk: 14,
  /** Opacity of the tint over tiles that will change, and where nothing can happen. */
  tint: 0.26,
  refused: 0.3,
  ghost: 0.62,
  /** Arms of the brackets as a share of their side, and how far they breathe (CSS pixels). */
  arm: 0.3,
  breathe: 1.5,
  /** Smallest side of the brackets around something tiny (CSS pixels). */
  smallest: 14,
} as const;

/** Pictures of the disasters. */
export const SHOW = {
  /** Shockwave: life and thickness. */
  blastMs: 520,
  /** Ink over the scene before lightning. */
  dark: 0.42,
  /** Trail of a meteor: glowing pieces and the time they lag behind (share of the flight). */
  trail: 14,
  trailLag: 0.02,
  /** Streaks behind something thrown: copies and the seconds between them. */
  streaks: 3,
  streakGap: 0.03,
} as const;
