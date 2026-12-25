import type { RampId } from './palette';

/** Dragons: what they can do, what draws them, and what brings them down. Lengths in tiles, times in seconds. */
export const DRAGON = {
  /** Most dragons at the same time. */
  most: 3,
  /** Harm they can take, in the units of blows and arrows. */
  health: 3300,
  /** Speed over the ground: on the way, over a city, wounded; how fast speed changes, and radians per second of a turn. */
  speed: { cruise: 8.5, attack: 9.5, wounded: 6.5, gain: 5 },
  turn: 1.55,
  /** Height on the way, over a city, and when it snatches something; tiles per second up and down. */
  height: { cruise: 7, attack: 3.6, snatch: 1.1, arrive: 15 },
  climb: 4,
  /** Wing beats per second in level flight, and how much climbing adds. */
  beats: [0.75, 0.7],
  /** Tiles from its middle to its mouth, and how far from its middle an arrow still hits. */
  neck: 2.9,
  body: 2.2,
  /** Seconds before a raid, a hunt or a visit begins to bore it on the way. */
  patience: 60,

  breath: {
    /** Tiles from the mouth to the end of the flame, and half of its angle in radians. */
    long: 6.5,
    wide: 0.34,
    /** Places per tick at which the flame meets the ground, and the chance that something there catches fire. */
    places: 5,
    kindles: 0.4,
    /** Ticks between two looks at who stands in it, and the share of health it costs them then. */
    every: 4,
    hurt: 0.12,
    /** Harm to a house or a wall per place. */
    wall: 5,
    /** Distance and angle to the aim at which it begins, and distance behind which it ends. */
    from: 9,
    angle: 0.4,
    until: 1.6,
    /** On the ground: seconds of fire, and seconds of rest after them. */
    bursts: [1.4, 2.2],
  },

  /** Runs over a city, and how far it flies on after each. */
  passes: [4, 7],
  beyond: 9,
  /** Share of its health that a city has to take before it breaks off, and share below which it only defends itself. */
  enough: 0.16,
  weak: 0.45,
  /** Share of the gold of a city that it takes along, and the most it can carry. */
  loot: 0.6,
  carries: 120,

  /** Seconds it stays in its lair after a trip, and share of its health that it wins back per second there. */
  rest: [20, 34],
  heals: 0.009,
  /** Seconds it takes over a meal, and meals of one hunt. */
  meal: 5,
  meals: 2,

  lair: {
    /** Tiles around the call in which it looks for a place, how many places it looks at, and how much a place loses at the far end. */
    search: 75,
    looks: 260,
    far: 1.1,
    /** Least tiles to the middle of a city, and to the edge of the world. */
    away: 26,
    edge: 9,
    /** Radius of the burnt rock around it, and how high the ground is thrown up there. */
    radius: 5.5,
    rim: 0.05,
    /** Gold for each size of the hoard. */
    hoard: [1, 40, 110, 220, 380],
    /** The land around it dies: first tiles, tiles per year, most, and tiles per year that come back after its death. */
    waste: { from: 10, grows: 1.7, most: 24, heals: 1.1 },
    /** Years after which the bones of a dragon have become dust. */
    bones: 30,
    /** How near somebody armed may come before it wakes up. */
    wakes: 10,
  },

  /** What draws it to a city, in points: per root of its people, per root of its gold, per tile of the way, per arrow it has to expect, for old wounds, and for a city that it has just burnt: this passes within so many years. */
  aims: { people: 7, gold: 3, way: -0.3, bows: -2.2, towers: -5, wounds: 0.5, luck: 22, ashes: -34, cools: 3, hunger: 90, far: 150, least: -20 },
  /** How much hungrier each trip makes it. */
  hunger: 0.42,

  /** People who see one within `dread` tiles run, soldiers within `sees` run toward it. */
  dread: 11,
  sees: 17,
  /** How much soldiers and heroes want to fight it, compared with everything else, and how near flames may be then. */
  wish: 1.6,
  singes: 1.5,
  /** Tiles within which even a single soldier fights a dragon in its lair. */
  alone: 6,
  /** Tiles a spear is thrown, and its harm compared with an arrow. */
  spear: { range: 6.5, harm: 0.7, every: 2.2 },
  /** Harm of a blow against its scales, compared with one against a person, and how near they have to stand. */
  blow: 1.6,
  reach: 2.4,
  /** The tail: tiles, seconds between two swings, share of health, and how far it throws people. */
  tail: { reach: 3, every: 2.6, hurt: 0.3, push: 7, lift: 6 },
  /** Harm of an arrow from a tower, and seconds between two. */
  tower: { range: 11, harm: 26, every: 1.8 },

  /** Those who go out to slay it: least fighters, for how many of them a hero counts, tiles from the lair, years after its last raid, anger they need, and seconds they wait before it, and gold worth the way to a dead one. */
  hunt: { least: 22, hero: 9, far: 130, after: 0.4, anger: 20, stays: 45, gold: 15 },
  /** Points of anger for a raid, and per burnt house; share that fades per year. */
  anger: { raid: 14, house: 2, fades: 0.12 },
  /** Share of its health taken by a bolt, by a falling star, and tiles around a bolt in which it is hit. */
  bolt: 0.16,
  star: 0.75,
  near: 2.6,
} as const;

/** What one kind of dragon looks like. Order is part of the save format: only append. */
export const HIDES: ReadonlyArray<{ readonly scales: RampId; readonly skin: RampId; readonly horn: RampId; readonly eye: RampId }> = [
  { scales: 'hideRed', skin: 'scaleRed', horn: 'bone', eye: 'ember' },
  { scales: 'night', skin: 'gems', horn: 'bone', eye: 'danger' },
  { scales: 'copperOre', skin: 'silverLeaf', horn: 'bone', eye: 'gold' },
  { scales: 'gold', skin: 'ember', horn: 'marble', eye: 'danger' },
];
