/** Wind, fire, rain and lightning (sections 5.9 and 5.10). */

export const WIND = {
  /** Seconds between new goals for direction and strength, and how fast they are approached. */
  change: 14,
  approach: 0.004,
  /** Largest turn per goal, radians. */
  turn: 0.9,
  calm: 0.15,
} as const;

export const FIRE = {
  /** The automaton runs every second tick; `fuel` counts these runs. */
  every: 2,
  spread: 0.052,
  /** Runs a tile burns: grass alone, and added by a grown tree with fuel 1. */
  grassFuel: 24,
  treeFuel: 60,
  /** A wooden house against a grown tree. */
  houseFuel: 1.6,
  /** Grass (0..255) needed to carry a flame. */
  minGrass: 60,
  /** Dryness by season: spring, summer, autumn, winter. */
  season: [0.75, 1.25, 0.95, 0.35],
  moisture: 0.8,
  wind: 1.2,
  /** Flames lean against a slope that rises: how much faster per unit of height and tile, and the least and the most that makes. */
  climbs: 55,
  slopes: [0.4, 3.2],
  /** Each run a burning tile dies out by itself with this chance, more in wet ground. */
  dieOut: 0.004,
  /** A tile burns as bright as what there is to burn: least (0..255) and per unit of fuel. */
  glow: [95, 2.6],
  /** Embers of a fire of this many tiles fly twice as far: the heat carries them up. */
  lifts: 260,
  /** From so many burning tiles on the heat can begin to turn: chance per run, size (0..1) and share of the usual life of such a whirl. */
  whirl: { from: 150, chance: 0.004, size: [0, 0.3], life: 0.4, lights: 0.3 },
  /** Spot fires: chance per run of a burning tree, and how far embers fly. */
  ember: 0.0012,
  emberRange: [2, 5],
  /** Share of that distance in still air, and what a full gale adds. */
  emberLift: [0.55, 0.95],
  /** Wet ground refuses to burn above this value of the rain layer. */
  soaked: 60,
  wildfire: 60,
  /** Burnt ground: visits until ash is gone (3 years), fade per visit. */
  ashFade: 9,
  heatDamage: 0.6,
  fearRadius: 4,
} as const;

export const RAIN = {
  /** Added to the wet layer per tick under a cloud; it dries over a season. */
  wetting: 9,
  drying: 95,
  /** Chance per tick that rain puts out a burning tile. */
  douse: 0.09,
} as const;

export const LIGHTNING = {
  /** Expected natural strikes per summer on the reference map; other seasons are this share. */
  perSummer: 3.2,
  offSeason: 0.12,
  /** Tiles sampled for the driest wooded one, and the least dryness a strike needs. */
  samples: 24,
  minDryness: 0.38,
  scorch: 200,
  /** A bolt hurts everybody this close: share of health right under it, down to the edge. */
  radius: 1.6,
  hurt: [1.3, 0.55],
  /** Survivors are thrown this fast (tiles/s) and animals this near run away. */
  toss: 5,
} as const;
