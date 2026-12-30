/** What is built to break a wall. Order is part of the save format: only append. */
export const ENGINE = { ram: 0, catapult: 1, trebuchet: 2, cannon: 3 } as const;
interface EngineDef {
  readonly key: keyof typeof ENGINE;
  /** People who build it, push it and serve it, and the fewest with whom it still moves. */
  readonly crew: number;
  readonly least: number;
  /** Seconds a full crew needs to build it, and between two blows. */
  readonly builds: number;
  readonly every: number;
  /** Speed on the way, compared with a walk. */
  readonly pace: number;
  /** Damage of one blow to a palisade. */
  readonly harm: number;
  /** Age from which it is known. */
  readonly era: number;
}
export const ENGINES: readonly EngineDef[] = [
  { key: 'ram', crew: 4, least: 2, builds: 7, every: 1.6, pace: 0.62, harm: 0.36, era: 0 },
  { key: 'catapult', crew: 3, least: 1, builds: 10, every: 4, pace: 0.5, harm: 0.75, era: 2 },
  { key: 'trebuchet', crew: 5, least: 3, builds: 16, every: 6.5, pace: 0.4, harm: 1.5, era: 3 },
  { key: 'cannon', crew: 3, least: 2, builds: 6, every: 5.5, pace: 0.42, harm: 1.9, era: 4 },
];

/** An army before a city: from the first alarm to the last house. */
export const SIEGE = {
  /** Tiles from the wall, or from the last houses, at which an enemy is seen coming, and at which the gates are shut. */
  warn: 25,
  shut: 13,
  /** Tiles between the line of the besiegers and the gate, between their archers and the wall, and from the line to a catapult at its side. */
  before: 8.5,
  bows: 6,
  aside: 3.4,
  /** Largest share of an army that serves engines, and years after which it gives up. */
  crews: 0.8,
  patience: 3.4,
  /** Share of those who set out from which an army stays before the walls. */
  holds: 0.5,
  /** How strongly people want to stay in their houses while the enemy is at the gates, and to stand on the wall if they have a weapon. */
  hide: 0.92,
  guard: 0.8,
  /** A city arms everybody who can hold a weapon: compared with a levy for the field. Fewer than `least` do not stand up to anybody. */
  arms: 1.6,
  least: 3,
  /** Seconds between two calls to the wall. */
  calls: 6,
  /** How much sooner a kingdom frees an own city than it takes another. */
  frees: 0.5,
  /** Tiles between two banners inside a city at which the last fight begins. */
  meets: 6,
  /** Tiles that those who wait behind the gate, or behind a breach, keep from it. */
  behind: 4,
  /** Share of a blow that is felt by a palisade, by a wall of stone, by the best walls. */
  soft: [1, 0.6, 0.42],
  /** Towers shoot at everybody in reach: tiles, seconds, force compared with an arrow of a soldier, height. */
  tower: { range: 9, every: 2.2, force: 1.1, high: 2.2 },
  /** A stone comes down: tiles in which it throws people over, what it does to them, and how far it can miss. */
  stone: { splash: 1.3, hurt: 0.42, push: 5, lift: 4, astray: 1.1, from: 5, range: 15 },
  /** Seconds in which a city is plundered, or burnt to the ground, and years the victors stay in it. */
  sack: 8,
  razes: 13,
  stays: 0.7,
  /** Houses set on fire: at least, and for each person who lives there. Chance per thought that a torch is thrown. */
  fires: [1, 0.035],
  torch: 0.12,
  /** Most goods one soldier carries away, and the share of the stores that is left. */
  bag: 9,
  leaves: 0.35,
  /** Share of the people who run away from a city that is taken. */
  refugees: 0.3,
  /** What speaks for burning a city down, in points: from 0 on it is done. `temper` = for a merciless ruler, and for a warlike one. */
  fate: { mercy: -26, hatred: 0.34, temper: [34, 12], far: [55, 0.3], people: -0.5, prize: -60, kin: -18, small: 12 },
} as const;

/** Engines on the screen: seconds of one swing of the ram, and of one throw. */
export const ENGINE_LOOK = { swing: 0.5, throw: 0.45, sway: 0.35 } as const;
