/** Loose bodies: what rolls, floats, flies and lies about. Speeds in tiles per second, lengths in tiles, times in years or seconds. */

/** Kinds of loose bodies. Part of the save format: only append. */
export const THINGS = ['log', 'boulder', 'plank', 'barrel', 'crate', 'thatch', 'floe', 'wheel', 'hay'] as const;
export type ThingId = (typeof THINGS)[number];
export const THING = Object.fromEntries(THINGS.map((key, i) => [key, i])) as Record<ThingId, number>;

export interface ThingDef {
  /** At size 1; a human weighs 1.1. */
  readonly mass: number;
  /** Reach of its body from its middle at size 1. */
  readonly radius: number;
  /** Against water: what is lighter swims. */
  readonly density: number;
  /** How the ground holds it (tiles/s²): rolling across its axis, and sliding along it. Equal for what has no axis. */
  readonly roll: number;
  readonly slide: number;
  /** What a full gale does to it (tiles/s²). */
  readonly wind: number;
  /** Share of the speed of an impact that it gives back. */
  readonly bounce: number;
  /** Speed of an impact at which it breaks; 0 = nothing breaks it. */
  readonly breaks: number;
  /** Years until it has rotted, melted or sunk into the ground. */
  readonly years: number;
  /** Seconds it burns; 0 = it does not. */
  readonly burns: number;
  /** What people get out of it, apart from what is in it. */
  readonly wood: number;
}

export const THING_DEFS: Record<ThingId, ThingDef> = {
  log: { mass: 4, radius: 0.5, density: 0.65, roll: 2.8, slide: 9, wind: 1.4, bounce: 0.2, breaks: 0, years: 7, burns: 12, wood: 5 },
  boulder: { mass: 8, radius: 0.5, density: 2.6, roll: 1.6, slide: 1.6, wind: 0.2, bounce: 0.3, breaks: 31, years: 60, burns: 0, wood: 0 },
  plank: { mass: 0.5, radius: 0.35, density: 0.6, roll: 9, slide: 9, wind: 6, bounce: 0.25, breaks: 0, years: 5, burns: 6, wood: 1.5 },
  barrel: { mass: 1.6, radius: 0.32, density: 0.7, roll: 1.8, slide: 8, wind: 2.4, bounce: 0.35, breaks: 13, years: 6, burns: 8, wood: 1 },
  crate: { mass: 2.4, radius: 0.38, density: 0.75, roll: 9, slide: 9, wind: 2, bounce: 0.2, breaks: 12, years: 6, burns: 8, wood: 1.5 },
  thatch: { mass: 0.12, radius: 0.3, density: 0.3, roll: 7, slide: 7, wind: 30, bounce: 0.1, breaks: 0, years: 1.2, burns: 3, wood: 0 },
  floe: { mass: 9, radius: 0.7, density: 0.9, roll: 2.4, slide: 2.4, wind: 0.8, bounce: 0.15, breaks: 9, years: 1.2, burns: 0, wood: 0 },
  wheel: { mass: 0.7, radius: 0.28, density: 0.65, roll: 1.1, slide: 7, wind: 2, bounce: 0.4, breaks: 0, years: 6, burns: 6, wood: 0.8 },
  hay: { mass: 0.8, radius: 0.42, density: 0.4, roll: 3, slide: 6, wind: 9, bounce: 0.1, breaks: 0, years: 1.6, burns: 5, wood: 0 },
};

/** What stands on bridges and on ice, in masses: a human weighs 1.1. */
export const LOADS = {
  every: 16,
  /** What one tile of a bridge carries, by the level of its way: a ford and a path need nothing, then planks, then stone. */
  bridge: [Infinity, Infinity, 9, 30],
  /** Share of it that is lost when a flood runs over it. */
  flooded: 0.6,
  /** The same for ice as thick as it gets. The square of the thickness counts. */
  ice: 38,
  /** Shares of the load from which on it creaks, ticks between two creaks, and how much heavier a rolling body is per tile and second. */
  creaks: 0.75,
  silent: 60,
  jolt: 0.12,
  /** Ice around a hole that is not much stronger breaks too: down to `left`. */
  cracks: 1.1,
  left: 40,
  /** Planks that drift away, what is left of the traces of the walkers, and heads from which on it is told. */
  planks: 3,
  shunned: 0.35,
  told: 3,
} as const;

/** Where a body came from. Part of the save format: only append. */
export const SOURCES = ['god', 'storm', 'tornado', 'quake', 'blast', 'slide', 'eruption', 'flood', 'boulder', 'ruin', 'wreck', 'caravan', 'ice', 'broken', 'wind', 'dragon'] as const;
export type SourceId = (typeof SOURCES)[number];
export const SOURCE = Object.fromEntries(SOURCES.map((key, i) => [key, i])) as Record<SourceId, number>;

export const LOOSE = {
  /** Room for so many bodies. Above the first share of it, less and less comes of a felled wood or a ruin. */
  room: 800,
  spare: 0.45,
  /** Sizes a boulder can have. */
  boulder: [0.6, 1, 1.6],

  /** Tiles that one height unit of the land counts for: how steep a slope is. */
  rise: 9,
  /** Air against a body (1/s) and against one at great speed (1/tile); wind of a full gale, and its share close to the ground. */
  drag: 0.25,
  air: 0.024,
  gale: 13,
  lee: 0.55,
  /** Nothing gets faster. */
  most: 38,
  /** A body on the ground leaves it over an edge from this vertical speed on, and falls to rest below it. */
  hop: 0.8,
  rest: 1.3,
  /** Heavy round ones jump on rough ground: chance per tick from this speed on, and how high. */
  jolt: { chance: 0.07, from: 5, up: 0.24 },
  /** Resting ground holds better than it slows. */
  hold: 1.3,
  /** Slower than this it is at rest, and after so many ticks it falls asleep. */
  still: 0.14,
  quiet: 8,
  /** How fast long bodies turn across the slope, or along the current (radians per second). */
  turn: 3.2,
  align: 2.2,

  /** In the water: how soon it moves with it (1/s, for a mass of 1), how much of the wind and the waves it takes, all in tiles per second. */
  grip: 2.4,
  /** Between two banks the water has a body on all sides: it follows this many times sooner. */
  bedGrip: 2.6,
  windage: 0.75,
  swell: 0.9,
  /** Steps of `world.flood` that lift what swims, and that hold what sinks. */
  lifts: 36,
  /** Brooks and rivers for as long as nothing else says how fast they run: speed at the spring, and more for each doubling of the water. */
  brook: 0.9,
  river: 0.13,
  /** Lakes creep toward their outlet. */
  lake: 0.12,
  /** Tiles beside its bed at which a body no longer belongs to the river. */
  banks: 0.85,
  /** What wood loses of its years in the water, and seconds that something takes to go down. */
  soaked: 1.6,
  sinks: 1.4,
  /** Logs that catch: chance at a bridge, at a sharp bend of a brook with less water than this, and per look (every two seconds) to come free again; the flood frees at once. */
  jam: { bridge: 0.3, bend: 0.05, brook: 90, loose: 0.025 },

  /** Damage to buildings per mass × speed, on the scale of BUILDINGS.health; below the first number nothing happens. */
  wreck: { least: 9, share: 0.0068, wall: 0.45 },
  /** Harm to creatures per mass × speed over their own mass, from this speed on, at most this much; and the share of the speed they get. */
  harm: { from: 2.2, share: 0.034, most: 1.4, give: 0.6, light: 0.3 },
  /** Mass × speed that breaks a young tree, brings down a grown one, or an old one; chance that a tree on the tile is in the way, plus so much per tile of radius. */
  trees: { young: 5, grown: 85, old: 150, meets: 0.3, wide: 0.45, cost: 0.55 },
  /** Two bodies: what is left of their speed against each other, and the speed from which a sleeping one is woken. */
  knock: { bounce: 0.3, wakes: 0.35 },
  /** Trail of what weighs this much: share of the grass that is left, and ticks between two clouds of dust. */
  trail: { mass: 1.4, grass: 0.62, dust: 4 },
  /** A blow from outside: speed that force 1 gives to a mass of 1, and how much of it goes upward. */
  shove: { lift: 0.45 },
  /** In a whirlwind: pull upward and around (tiles/s²) on a mass of 1, and highest height. */
  whirl: { up: 62, around: 60, inward: 26, top: 6 },

  /** Every sleeping body is looked at once in so many ticks. */
  look: 40,
  /** What rotting wood gives to the soil. */
  soil: 0.05,
  /** Floes: chance per second to break off a cold coast in the warm half of the year, most of them on the reference map, the coldest and the warmest sea for it (°C over the year). */
  floes: { chance: 0.22, most: 14, cold: -1.5, tries: 10 },

  /** One in so many of the tall trees that something tears out leaves its trunk. */
  logs: 1 / 3,
  /** Pieces of a house by its tiles: planks, bundles of thatch; crates of a store, goods in one, and the share of the stock of a city that can be saved from the ruins. */
  ruin: { planks: 0.55, thatch: 0.5, crates: 4, load: 9, saved: 0.35, fling: [1.5, 4.5] },
  /** Wreckage of a boat: planks per tile of length, and how much of the load is still afloat, in pieces of so much. */
  boat: { planks: 0.8, load: 0.7, piece: 14, most: 5 },
  /** Boulders that a quake of force 1 loosens, that a meteor throws out per tile of its radius, and the share of the lumps of a volcano that stay whole. */
  rocks: { quake: 9, steep: 0.028, meteor: 0.7, volcano: 0.3 },

  /** Creatures go around what is heavy: tiles from its middle at most, free space beside it, and how hard they turn away (tiles/s). */
  sidestep: { bulk: 1.1, room: 0.32, force: 2.6 },
  /** People: how far they see something, and how far beyond their land they fetch it; tiles of way that a full crate is worth; share of the stores up to which they want more wood; strokes for breaking it up, most they carry at once, and ticks for which one of them has it to themselves. */
  gather: { sight: 15, beyond: 7, cargo: 9, enough: 0.85, strokes: 2, load: 9, claim: 500 },

  /** The Hand: heaviest mass it moves like a creature, and how much slower a throw gets beyond it. */
  hand: { light: 2, heavy: 0.42, reach: 0.75 },
  /** The Boulder power: brush sizes for the three sizes, height from which one falls; speed of a throw per tile drawn, at most, and its share upward; tiles drawn from which it is a throw; places of its way that are shown. */
  power: { most: 12, sizes: [4, 9], height: 11, pull: 1.7, fastest: 20, lift: 0.28, drag: 0.9, steps: 60 },
} as const;

/** How loose bodies are drawn. */
export const STRAYS = {
  /** Tiles around the view in which they are still drawn, and most of them in one picture. */
  margin: 3,
  most: 800,
  /** Milliseconds per frame for pictures from sides that were never seen before. */
  bake: 2,
  /** Native pixels below the water when they swim. */
  draft: { log: 2, boulder: 0, plank: 0, barrel: 2, crate: 2, thatch: 0, floe: 1, wheel: 0, hay: 2 } satisfies Record<ThingId, number>,
  /** Seconds in which something goes under. */
  sinks: LOOSE.sinks,
  /** Reach in tiles from which it is seen as a dot from afar. */
  dot: 0.3,
  /** Tiles per second through the water that raise a wave. */
  wave: 0.35,
  /** Ticks in which the old fade away, and the new appear. */
  fade: 60,
  comes: 4,
} as const;
