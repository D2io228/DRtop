/** God powers and live changes of the land (sections 5.3, 5.5, 5.7, 5.8 and 7.5). */

export const BRUSH = {
  min: 1,
  max: 20,
  initial: 6,
  maxStrength: 5,
  initialStrength: 3,
  /** Samples of a stroke are this share of the brush apart, and never closer than one tile. */
  spacing: 0.25,
  /** Seconds of work one sample of a moving stroke stands for. */
  sampleSeconds: 0.1,
} as const;

/** Pointer rules: pixels a finger or a click may tremble, and the times of a hold and a long press. */
export const PRESS = { slop: 6, touchHoldMs: 120, longMs: 500 } as const;

/** While time stands still, particles go on for this long after a power was used. */
export const PAUSED_FX_MS = 1500;

export const TERRAFORM = {
  /** Slices of a count of the waters that nature asks for, per tick. */
  slices: 2,
  /** Ticks for which a count that is not urgent waits for others. */
  waits: 560,
  /** Moving earth: passes per second, share of the excess that moves at once, seconds until it rests. */
  passesPerSecond: 110,
  flow: 0.22,
  seconds: 1.6,
  /** Tiles around the edited region that may slide too. */
  reach: 12,
  /** Slopes that hold: painted hills and mountains, craters, and anything under water. */
  hills: 0.052,
  mountains: 0.095,
  submerged: 0.06,
  /** landHeight from which natural ground is rock and stands steeper. */
  rocky: 0.35,
  /** The shore keeps its foot this far under the surface. */
  shoreFoot: 0.004,
  /** Tiles a breach floods at once; the rest follows with the rivers. */
  breach: 30000,
  /** Grass on land that has just risen, share of what it can carry. */
  pioneerGrass: 0.35,
  lowest: 0.02,
  highest: 0.995,
  /** New lakes smaller than this are not worth a word. */
  notable: 8,
  /** Debounce after a spring was placed: water runs at once. */
  springMs: 90,
} as const;

export const LAND_POWERS = {
  /** Depth of the sea bed in the middle of the brush and at its rim. */
  deep: { depth: 0.2, rim: 0.015 },
  shallow: { depth: 0.024, rim: 0.012, noise: 0.006 },
  /** Lift above the water: sand, and solid ground. */
  beach: 0.007,
  ground: 0.018,
  /** Rates per second toward the target, and targets in landHeight. */
  hills: { rate: 5, base: 0.42, relief: 0.17, frequency: 0.13 },
  mountain: { rate: 4.5, base: 0.7, relief: 0.42, frequency: 0.075 },
  /** Height units per second and step of strength. */
  raise: 0.036,
  flatten: 1.1,
  smooth: 1.6,
  soilFertility: 0.2,
  grassFertility: 0.5,
  /** Tiles between two springs of one stroke. */
  springGap: 5,
} as const;

export const NATURE_POWERS = {
  /** Seconds until a planted sapling is grown. */
  sprout: [2.2, 3.8],
  /** Neighbors a planted tree accepts. */
  crowd: 2,
  bloomFertility: 0.45,
  bloomGrass: 420,
} as const;

export const CLOUD = {
  /** Radius in tiles: base + share of the brush size. */
  base: 2.2,
  perSize: 0.5,
  /** Milliseconds the puffs take to gather and to dissolve, and until the first drops fall. */
  gatherMs: 420,
  fadeMs: 700,
  rainAfterMs: 300,
  /** Time constant with which it follows the hand. */
  lagMs: 260,
  /** Tiles above the ground. */
  height: 6.5,
} as const;

export const SPAWN = {
  /** Creatures per newly covered tile: rabbit, sheep, deer, wolf, bear, fish, horse; human, elf, dwarf, orc. */
  perTile: [0.14, 0.1, 0.08, 0.05, 0.02, 0.09, 0.05, 0.05, 0.05, 0.05, 0.05],
  /** Living animals a world takes from the player. */
  cap: 4000,
  /** Duration of the white flash of a new creature. */
  flashMs: 150,
} as const;

/** Search for the highest thing near the cursor, and the flicker before the bolt. */
export const STRIKE = { reach: 2.5, darkenMs: 80 } as const;

export const METEOR = {
  /** Crater radius in tiles: base + perSize × brush size, at most max. */
  base: 2,
  perSize: 0.6,
  max: 14,
  blast: 2.5,
  /** Seconds of warning, of flight, and of the crater opening. */
  warning: 0.55,
  flight: 0.8,
  carve: 0.25,
  aftermath: 3,
  /** Start of the visible path, relative to the target (tiles). */
  from: { x: 17, z: 30 },
  /** Depth per tile of radius, height of the rim as a share of the depth, its outer edge. */
  depth: 0.021,
  rim: 0.34,
  rimEdge: 1.3,
  /** Knockback: speed at the center (tiles/s), upward share. */
  impulse: 34,
  lift: 0.6,
  /** Damage outside the crater, at its edge. */
  hurt: 0.7,
  uproot: 0.6,
  fire: { from: 1.12, to: 1.5, chance: 0.6 },
  ejecta: 1.9,
  trauma: [0.6, 1],
  stopMs: [60, 90],
} as const;

export const HAND = {
  lift: 1.5,
  stiffness: 120,
  /** Reach of the grab in tiles, and at least in pixels. */
  reach: 0.8,
  reachPx: 14,
  reachMost: 2.5,
  /** The throw takes the speed of the last moments, up to a limit. */
  memoryMs: 100,
  maxThrow: 30,
  toss: 4,
  tossShare: 0.2,
  /** Speed from which a flying body leaves a streak. */
  streak: 13,
} as const;
