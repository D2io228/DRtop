/** Waves, surf and storm tides (docs/PHYSICS.md, section 6). A height of 1 is the wildest sea of an ordinary storm, a great storm makes 1.6. */
export const SEAS = {
  /** Side of a cell of the sea in tiles. */
  cell: 4,
  /** Every cell is looked at once in this many runs of the system. */
  slices: 5,
  /** Metres from trough to crest that a height of 1 stands for. */
  meters: 5,
  /** Lakes of fewer tiles have no waves of their own. */
  lake: 60,
  /** Height of the waves that a full gale raises over endless water; it goes with the square of the wind. */
  full: 0.9,
  /** Highest waves there are. */
  most: 1.8,
  /** Force of the wind below the thickest thunderclouds, and in the middle of a blizzard. */
  squall: 1.2,
  /** Seconds in which waves grow by two thirds of what the wind can still give them. */
  grow: 11,
  /** Seconds in which swell without wind loses two thirds of its energy, and foam that has broken loses it. */
  fade: 30,
  white: 1.6,
  /** Share per second by which a gale turns running waves into its own direction. */
  turn: 0.14,
  /** Tiles per second the smallest waves travel, and what a height of 1 adds. */
  slow: 1.8,
  fast: 3,
  /** Waves come from a fan, not from a line: how far to each side per tile ahead. It fills the lee of an island again. */
  spread: 0.3,
  /** Energy of the waves that come in from beyond the edge of the map, as a share of what the wind there can raise. */
  beyond: 0.7,
  /** Water this deep (height units) does not feel the waves; over shallower ground they slow down to `drag` of their pace, rise and turn toward the coast. */
  feel: 0.07,
  drag: 0.4,
  bend: 0.55,
  /** A wave higher than this share of the depth breaks (McCowan). */
  breaking: 0.78,
  /** Surf on a coast along which the waves run, as a share of that on one they run into. */
  along: 0.3,
  /** Surf this strong roars and foams far up the beach; below the first value the sea only laps. */
  laps: 0.12,
  roars: 0.5,
} as const;

/** The sea stands higher than usual: wind that presses it against a coast, and the low pressure of a great storm. In height units. */
export const SURGE = {
  /** No wind below this force moves the level. A full gale over a long way brings `setup`. */
  wind: 0.74,
  setup: 0.013,
  /** In a bay it piles up higher: factor where land lies on all sides. */
  bay: 1.5,
  /** Below the middle of a great storm of force 1. */
  pressure: 0.007,
  most: 0.022,
  /** Share by which it follows every second. */
  follow: 0.12,
} as const;

/** Boats in the waves. What a kind of boat can take is its `waves` in BOATS. */
export const SWELL = {
  /** Share of a full wave that a boat feels when it takes it with the bow; the rest comes with the side it shows. */
  bow: 0.4,
  /** Share of the hold that fills per second when the waves are twice what the boat can take, and what one hand bails out. */
  wash: 0.13,
  bail: 0.012,
  /** What a hold full of water takes from the pace. */
  heavy: 0.45,
  /** Pace lost against waves of height 1, won with them, and lost to waves from the side, for a fishing boat. */
  against: 0.5,
  along: 0.14,
  beam: 0.2,
  /** A helmsman turns this far (radians) from his course to keep the bow or the stern to the waves, once they are this large a share of what the boat can take. */
  helm: 0.75,
  heeds: 0.85,
  /** Tiles per second a boat without a crew is carried by waves of height 1, and by a gale. */
  carries: 0.22,
  blows: 0.2,
  /** Fishers sail to a shoal only while the waves there and on the way are below this share of `BOAT_HARM.rough`. */
  wary: 0.9,
  /** Surf that breaks boats at their moorings, and what a surf of 1 takes from them per second; the same for boats without a crew that are thrown on the shore. */
  quay: 0.62,
  chafe: 0.012,
  smash: 0.05,
} as const;

/** What the surf does to everything on the shore. */
export const SHORE = {
  /** Tiles from the water up to which the breakers reach: with surf 0, and more with every full step. */
  reach: 0.6,
  runup: 1.9,
  /** Surf that knocks people and animals over, chance per second in surf of 1, and how hard it throws them (tiles per second). */
  knocks: 0.55,
  chance: 0.35,
  throws: 3.2,
  /** How much faster swimmers tire in waves of height 1, and tiles per second these carry them. */
  tires: 1.8,
  carries: 0.5,
  /** Surf that puts out fires within its reach, and chance per second. */
  douses: 0.3,
  quench: 0.5,
  /** Below the first value the piles of a dock stand; share of its health that a surf of 1 takes per second. */
  piles: 0.66,
  batter: 0.013,
  /** Years over which a coast remembers its surf. Where the mean is above `salt`, no tree takes root within that many tiles of the water. */
  years: 5,
  salt: 0.3,
  spray: 2,
  /** What a harbor on the wildest coast is worth, in tiles of additional way to a calm one. */
  exposed: 14,
} as const;

/** Coasts that move: storms eat beaches and cliffs, calm bays silt up, and rivers build land into the sea. */
export const STRAND = {
  /** Ticks between two runs, and cells of the coast looked at in one of them to find a wild one. */
  every: 20,
  looks: 24,
  /** Surf from which a coast loses ground, height units per bite for each unit beyond, and how well rock withstands. */
  eats: 0.42,
  bite: 0.0055,
  rock: 0.07,
  /** Land higher than this above the sea is a cliff: the waves hollow it out until a piece of this height falls. Chance per bite. */
  cliff: 0.022,
  falls: 0.016,
  breaks: 0.3,
  /** What the waves have taken comes to rest where the surf stays below this mean, in water no deeper than that, so much at a time. */
  calm: 0.07,
  shoal: 0.03,
  grain: 0.0011,
  /** Mud that a river of the largest flow brings to its mouth per visit (height units), how much more in a flood, and the flow (tiles of its valley) from which it is a large one. */
  mud: 0.0021,
  spate: 5,
  great: 1400,
  /** Tiles to which it spreads out, depth it can fill, and height of the new land above the sea. */
  fan: 3.6,
  deep: 0.07,
  above: 0.0009,
  /** Visits after which the mouths are looked for again. */
  mouths: 60,
} as const;
