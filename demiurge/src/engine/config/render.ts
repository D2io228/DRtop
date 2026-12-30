/** Terrain tiers, camera and map view (sections 4.3, 4.4 and 4.7). */

/** Native pixels per tile of the two chunk tiers. */
export const NP_NEAR = 8;
export const NP_MID = 4;

export const TIERS = {
  /** Zoom (CSS pixels per tile) at which the next finer tier takes over, and the crossfade. */
  mid: 4,
  near: 8,
  fade: 0.5,
  /** Once the zoom rests this long, a half-done crossfade finishes within that time. */
  restMs: 120,
  settleMs: 250,
  /** Chunk canvases kept, at least; grows with the number of visible ones. */
  cache: 128,
  cacheFactor: 1.5,
  /** Time per frame for holes in the picture and for what the player has just changed; and for ground that is only a little out of date. */
  bakeBudgetMs: 3,
  calmBudgetMs: 1.2,
  /** Chunks whose trees alone have changed wait this long before they are baked again. */
  treeDelayMs: 1000,
  /** The same for grass and fading ash, which change all the time everywhere. */
  grassDelayMs: 2200,
  /** A new or changed chunk fades in over this time. */
  crossfadeMs: 250,
  /** After an edit the far map catches up at full speed for this long. */
  hurryMs: 3000,
} as const;

export const CROWD_DRAW = {
  /** Up to this many visible tiles every sprite is drawn on its own; beyond, all are laid into one picture first. */
  singleTiles: 11000,
  /** The same once the machine is too slow for all decoration: movement then goes in whole pixels sooner. */
  slowTiles: 2750,
} as const;

export const SHADING = {
  /** Height difference between neighbors that shifts the light by one ramp step. */
  slope: 0.03,
  /** Map width from which slopes are lit at full strength. */
  fullRelief: 256,
  /** Mountains would burn out to pure light and shadow; the shift is squeezed above this. */
  soft: 1.3,
  /** How far below the surroundings (5×5 mean) a tile gets one step darker. */
  hollow: 0.03,
  /** Width of the dithered band between two steps, 0..1 of a step. */
  dither: 0.55,
  /** Height step to the southern neighbor that shows a cliff face. */
  cliff: 0.045,
  /** Slope from which snow gives way to rock, and how much stronger light is in the mountains. */
  bareRock: 0.034,
  alpine: 1.7,
  maskNoise: 0.35,
} as const;

export const WATER_LOOK = {
  /** Depths (height units) at which the 1st, 3rd, 5th and 7th step of the water ramp is reached. */
  steps: [0, 0.03, 0.11, 0.24],
  foamSpeed: 0.8,
  /** Seconds between two visits of the outer foam line. */
  outerFoam: 3,
  /** Average distance between glint candidates in CSS pixels, and their life in seconds. */
  glintSpacing: 46,
  glintLife: 2.6,
  /** Tiles over which the sea darkens into the void at the edge of the map. */
  edge: 9,
} as const;

/** Waves in the picture. */
export const SURF_LOOK = {
  /** CSS pixels between places where a crest may show; below the first height the sea is smooth. */
  spacing: 37,
  /** The same in native pixels, for close views. */
  apart: 15,
  calm: 0.1,
  /** Heights from which the next larger crest is drawn; from the third on they break. */
  sizes: [0.22, 0.42, 0.68, 1.05],
  /** Native pixels between two crests, and seconds until the next one takes its place. */
  length: [15, 19, 24, 31, 40],
  period: [2.6, 2.7, 2.8, 3, 3.3],
  /** Seconds between two breakers, bursts of spray per second and tile while one breaks, and share of them that is heard. */
  every: 3.4,
  spray: 5,
  roars: 0.3,
  /** Zoom from which breakers are drawn. */
  from: 1.6,
} as const;

/** `samples` = steps along the river per tile; `plume` = steps by which its water reaches out into the sea. */
export const RIVER_LOOK = { minWidth: 2, maxWidth: 12, growth: 1.25, jitter: 1.6, samples: 9, plume: 8, dashSpeed: 1.1 } as const;

export const CAMERA = {
  minZoom: 1,
  maxZoom: 48,
  wheelStep: 1.15,
  /** Wheel travel of one notch in pixels. */
  notchPx: 100,
  /** Zoom factor per pixel of a trackpad pinch (ctrl + wheel). */
  pinchRate: 0.01,
  zoomEaseMs: 80,
  keyZoomRate: 2.4,
  /** Keyboard pan: screen widths per second, and the time to reach full speed. */
  panSpeed: 0.75,
  panEaseMs: 150,
  friction: 6,
  /** Velocity of a drag is averaged over this time. */
  dragMemoryMs: 60,
  /** Share of the viewport the void may take. */
  overshoot: 0.3,
  springMs: 110,
  flyMs: 600,
  revealMs: 2000,
  revealZoom: 12,
  settleDelayMs: 150,
  settleEaseMs: 60,
  settleRange: 0.12,
  followMs: 160,
  homeMargin: 0.92,
} as const;

export const MINIMAP = { size: 180, refreshMs: 100 } as const;

export const MAP_MODE_IDS = ['terrain', 'biomes', 'elevation', 'temperature', 'moisture', 'fertility', 'resources', 'life', 'sites', 'political', 'relations', 'cultures', 'faiths', 'tongues', 'trade', 'density', 'wealth', 'hunger', 'sickness', 'letters', 'lore', 'loyalty', 'houses', 'air', 'ground', 'pressure', 'wind', 'waters', 'currents', 'plates', 'wells', 'wear', 'firm', 'dangers', 'hazards'] as const;
export type MapModeId = (typeof MAP_MODE_IDS)[number];
/** The same as groups of the menu, in the same order. */
export const MAP_GROUPS = [
  { key: 'land', modes: ['terrain', 'biomes', 'elevation', 'temperature', 'moisture', 'fertility', 'resources', 'life'] },
  { key: 'peoples', modes: ['sites', 'political', 'relations', 'cultures', 'faiths', 'tongues', 'trade'] },
  { key: 'towns', modes: ['density', 'wealth', 'hunger', 'sickness', 'letters', 'lore', 'loyalty', 'houses'] },
  { key: 'air', modes: ['air', 'ground', 'pressure', 'wind', 'waters', 'currents'] },
  { key: 'crust', modes: ['plates', 'wells', 'wear', 'firm', 'dangers', 'hazards'] },
] as const satisfies ReadonlyArray<{ key: string; modes: readonly MapModeId[] }>;
/** Maps that show what towns are like, by one number each or by the family they belong to. They are read anew every so many ticks. */
export const SOCIETY_MODES = ['wealth', 'density', 'tongues', 'loyalty', 'sickness', 'letters', 'hunger', 'houses', 'lore'] as const satisfies readonly MapModeId[];
export type SocietyMode = (typeof SOCIETY_MODES)[number];
export const SOCIETY_MAP = { ticks: 60, veil: 0.84, deep: 0.45, named: 8 } as const;

export const MAP_MODES = {
  fadeMs: 200,
  /** Rows of the map repainted per frame after a change. */
  rowsPerFrame: 64,
  opacity: 0.86,
} as const;

/** Maps of the forces: they change all the time, so they are painted again every so many ticks. */
export const FORCE_MAPS = {
  ticks: { wind: 24, waters: 30, dangers: 60, air: 20, ground: 60, pressure: 12, currents: 600, plates: 600, wells: 150, wear: 300, firm: 100, hazards: 200 },
  rowsPerFrame: 24,
  /** Lines that run with wind and water: CSS pixels between them, their length per unit of force, most of it, their width, and rounds per second. */
  streaks: { apart: 30, long: 34, most: 44, width: 2, pace: 0.42, least: 0.06 },
  /** Tiles per second of a current that counts like a full gale, and height of waves for the same. */
  current: 5,
  swell: 1.1,
  /** Height units above the banks of its river below which land counts as a flood plain, and how much more of it lies in the way of the sea. */
  plain: 0.011,
  coast: 0.004,
  /** Mean surf from which a coast is a wild one. */
  wild: 0.2,
  veil: 0.9,
} as const;

/** Color scales of the continuous map modes: [value, color], low → high. */
export const SCALES = {
  elevation: [[-6000, '#132c4c'], [-600, '#2d6d99'], [-1, '#6fb7d0'], [0, '#5f9a52'], [700, '#a9b75c'], [1700, '#c79a55'], [2900, '#8a6350'], [3900, '#b9b0ae'], [4800, '#f4f1e8']],
  temperature: [[-30, '#7a6bc4'], [-10, '#5b8fd9'], [2, '#74c0c9'], [14, '#8cc56e'], [24, '#eec458'], [36, '#e0563f']],
  moisture: [[0, '#c9925a'], [0.3, '#dcc677'], [0.55, '#84bd74'], [0.8, '#3f97a8'], [1, '#30589c']],
  life: [[0, '#1d2238'], [0.25, '#4a4a94'], [0.5, '#a8458c'], [0.75, '#ef7d4f'], [1, '#ffe596']],
  sites: [[0, '#4b4560'], [0.25, '#8c6a5c'], [0.45, '#d0a65c'], [0.65, '#a9c25a'], [1, '#3f9a5b']],
  wind: [[0, '#232a47'], [0.25, '#35658f'], [0.5, '#5fb0a0'], [0.75, '#d8cf6a'], [1.05, '#ee8a45'], [1.6, '#c23a55']],
  wealth: [[0, '#2a2638'], [6, '#5e4630'], [20, '#a3762f'], [45, '#dcae45'], [90, '#ffeaa8']],
  density: [[0, '#1f2a3c'], [2, '#2f5570'], [6, '#4b8f9b'], [14, '#93cdb4'], [30, '#f1f7d8']],
  loyalty: [[0, '#b8323c'], [25, '#d9785a'], [50, '#b9b3ab'], [75, '#6fa0c0'], [100, '#2c6ea6']],
  sickness: [[0, '#263238'], [0.04, '#4f5b3a'], [0.12, '#8d8b35'], [0.25, '#c9c23c'], [0.45, '#f4f7a0']],
  letters: [[0, '#262338'], [0.1, '#443a6b'], [0.3, '#7560a8'], [0.6, '#ae98d6'], [1, '#f1e8ff']],
  hunger: [[0, '#8e1f2b'], [1, '#c65a3c'], [2.5, '#caa268'], [5, '#8aa15a'], [10, '#3f8a4d']],
  lore: [[0, '#1d2a33'], [2, '#285a5e'], [4, '#3f9487'], [6, '#8fcfb0'], [8, '#f0fbdc']],
  soak: [[0, '#b08a5e'], [0.35, '#8d9a5f'], [0.7, '#4c8f7c'], [1, '#2b6a86']],
  waves: [[0, '#1b2f55'], [0.4, '#2f6296'], [0.9, '#6fb7d0'], [1.5, '#e8f4f2']],
  ground: [[-45, '#6f62b8'], [-5, '#5b8fd9'], [5, '#74c0c9'], [18, '#8cc56e'], [30, '#eec458'], [45, '#e0563f'], [60, '#8c1f2e']],
  pressure: [[985, '#4d3f9e'], [1000, '#8f88c8'], [1013, '#c9c6c4'], [1024, '#e3b36a'], [1036, '#c0641a']],
  currents: [[0, '#16233f'], [0.25, '#28598a'], [0.6, '#4fa3b8'], [1.1, '#d3f0dd']],
  wells: [[0, '#b98a52'], [0.35, '#cfbd88'], [0.5, '#a3bdb2'], [0.7, '#4c8fb0'], [1, '#1d4f8c']],
  wear: [[-60, '#8e3219'], [-10, '#d0855a'], [0, '#cfcac2'], [6, '#7fb9a6'], [30, '#1f7a6d']],
  firm: [[0, '#d95b3c'], [0.35, '#e0a95a'], [0.6, '#a3aa80'], [1, '#41607c']],
  hazards: [[0, '#262a3d'], [0.2, '#5b4a6b'], [0.45, '#a8505f'], [0.7, '#ec8a48'], [1, '#ffe08a']],
  fertility: [[0, '#8c7466'], [0.25, '#b9a26a'], [0.5, '#a5bb5c'], [0.75, '#5fa24a'], [1, '#2c7a3d']],
} as const satisfies Record<string, ReadonlyArray<readonly [number, string]>>;
export type ScaleId = keyof typeof SCALES;
