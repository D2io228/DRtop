import { TICKS_PER_YEAR } from './time';

/** Wind over the land (docs/PHYSICS.md 4). Force: 1 = the strongest ordinary storm, about 30 m/s. Lengths in cells of 4×4 tiles unless said otherwise. */
export const AIR = {
  /** The air is worked out anew every so many ticks, a share of the map each time; tiles per cell, as in the weather. */
  every: 4,
  slices: 4,
  cell: 4,
  /** A wind that changes by more than this is felt everywhere at once. */
  jump: 0.06,
  /** Share of its depth that the moving air loses over the highest mountains: the less, the faster it has to be. */
  squeeze: 0.62,
  /** Land height from which mountains take no more of it. */
  top: 0.85,
  /** Rounds in which the flow around new land is found: at first per size of the grid, later per run and in all. */
  rounds: [60, 24],
  rework: { rows: 16, sweeps: 2, runs: 20, shade: 4 },
  over: 1.72,
  /** Change of the mean height of a cell that makes the air look for a new way. */
  moved: 0.012,
  /** Shelter: directions, cells looked at upwind, slope (land height per cell) at which it begins and at which it is full, and what is left of the wind then. */
  directions: 16,
  look: 12,
  lee: [0.014, 0.085],
  sheltered: 0.26,
  /** High ground above what lies upwind of it: gain per unit of land height, and the most. */
  ridge: 1.5,
  ridgeMost: 0.28,
  /** How the ground lets the wind run: open water, bare land, a closed wood, a town. */
  water: 1.14,
  wood: 0.6,
  town: 0.72,
  /** Share of the ground upwind in that: the first trees of a wood stand in the open. */
  fetch: 0.55,
  /** Below the clouds of a front it blows this much harder, below thunderclouds in addition. */
  front: 0.22,
  thunder: 0.12,
  /** The strongest wind that is reckoned with. */
  most: 2.6,
} as const;

/** The wind of a god: ticks it holds, how soon it is there (share per tick), its least force; tiles of the line that asks for a storm, and shorter than which it is only a click. */
export const SENT = { hold: TICKS_PER_YEAR, approach: 0.035, least: 0.12, reach: 34, click: 1.5 } as const;

/** Gusts: patches of stronger wind that run over the land with it. The picture reads the same ones. */
export const GUST = {
  /** How much harder the strongest gust blows than the wind around it. */
  gain: 0.48,
  /** Size of the patches in tiles: large ones, and small ones that move on at their own pace. */
  size: [31, 11],
  share: 0.64,
  pace: 0.72,
  /** Values of the noise at which a gust begins and at which it is at its strongest. */
  from: [0.5, 0.74],
  /** Tiles per second in a full storm, and what is left of that in a calm. */
  speed: 11,
  idle: 0.35,
} as const;

/** The gust front: cold air that falls out of a thunderstorm and runs ahead of its rain. */
export const SQUALL = {
  /** Force it adds, and the band it fills, in shares of the depth of the storm ahead of its middle: gone, full, still full, not there yet. */
  force: 0.62,
  /** On open water nothing holds it back: there it blows as long as thunderclouds stand above, with this force. */
  sea: 0.8,
  band: [0.55, 0.95, 1.36, 1.52],
  /** It spreads: turn at the ends of the front (radians), and share of the length it fills. */
  spread: 0.55,
  wide: 0.92,
  /** Share of its growth a storm needs before cold air falls out of it. */
  grown: 0.45,
} as const;

/** Force that a blizzard adds where it snows hardest. */
export const SNOWSTORM = { force: 0.55 } as const;

/** Large fires draw air in from all sides. */
export const DRAFT = {
  /** Burning tiles from which that is felt, and how often it is worked out (runs of the air). */
  from: 30,
  every: 2,
  /** Cells over which the heat of a fire reaches out, and passes of the blur. */
  reach: 5,
  passes: 2,
  /** Force per share of a cell that burns, over the reach, and the most. */
  pull: 2.4,
  most: 0.75,
} as const;

/** The wind of a great storm (Holland 1980). */
export const HURRICANE = {
  /** Shape of the profile: the higher, the faster the wind falls off away from the eye. */
  shape: 1.5,
  /** Angle at which the air is drawn inward, radians. */
  inflow: 0.35,
  /** Share of its own way that is added to its wind, and the most force that can come of it. */
  way: 0.8,
  wayMost: 0.35,
  /** Tiles per tick of its way that count as a force of 1. */
  pace: 3,
  /** Radii from the eye at which it is lost in the wind of the world. */
  reach: 9,
  steps: 144,
} as const;

/** Words for the force of the wind at a place, and how much of a reason has to be there before it is named. */
export const WIND_WORDS = { steps: [0.25, 0.45, 0.72, 1, 1.5], stirs: 0.12, lee: 0.72, ridge: 1.16, rough: 0.8, open: 1.08, cloud: 0.5, eye: 0.9 } as const;
