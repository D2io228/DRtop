import { RACES, type RaceKey } from './races';

/** How a people goes to war. Cultures will grow from the same table. */
export interface Host {
  /** Share of the grown people who are called up besides the soldiers. */
  levy: number;
  /** Share of the ranks that shoot. */
  bows: number;
  /** Files of a marching column. */
  files: number;
  /** Heart of its fighters before anything has happened, 0..1. */
  spirit: number;
  /** Speed of the column compared with a walk. */
  pace: number;
  /** Rams and catapults of an army that is large enough for them. */
  engines: readonly [number, number];
  /** Pitch of its shouts. */
  voice: number;
}

const HOST: Record<RaceKey, Host> = {
  /** Every village sends a few, and a third of them have learned to shoot. */
  human: { levy: 0.34, bows: 0.34, files: 2, spirit: 0.7, pace: 0.95, engines: [1, 2], voice: 1 },
  /** Few, and all of them archers. */
  elf: { levy: 0.26, bows: 1, files: 2, spirit: 0.66, pace: 1, engines: [1, 1], voice: 1.18 },
  /** A slow wall of iron that does not run. */
  dwarf: { levy: 0.3, bows: 0.15, files: 3, spirit: 0.9, pace: 1, engines: [1, 3], voice: 0.8 },
  /** Everybody who can hold a club. */
  orc: { levy: 0.5, bows: 0.12, files: 3, spirit: 0.74, pace: 1.05, engines: [2, 1], voice: 0.68 },
};
/** By number of the race, like RACES. */
export const HOSTS: readonly Host[] = RACES.map(({ key }) => HOST[key]);

/** What somebody in an army carries: bits of `arm`. */
export const ARM = { bow: 1, levy: 2, horse: 4, pike: 8, gun: 16 } as const;

export const ARMY = {
  /** Seconds between two beats of the drum on the march, and people from which it is at full loudness. */
  drum: { every: 2.5, full: 34 },
  /** Fewest and most people of one army, and the share of the soldiers of a city that stay behind its walls. */
  least: 6,
  most: 90,
  stay: 0.25,
  /** Cities within this many tiles of the place of muster send their people; only grown ones below this share of their life go. */
  call: 48,
  oldest: 0.7,
  /** Seconds it takes to form up, seconds the first ones wait for the last, the share of all from which nobody is waited for, and tiles from their places within which people count as arrived. */
  forms: 9,
  gather: 32,
  ready: 0.85,
  arrived: 11,
  /** Tiles beyond the last houses where the column forms up, and tiles from the last houses of the enemy where it halts. */
  out: 4,
  halt: 7,
  /** Tiles between ranks and between files. */
  rank: 1,
  file: 0.85,
  /** The column halts when more than this share is farther than `lag` tiles from their places. Who is `lost` tiles behind is not waited for. */
  late: 0.3,
  lag: 3.5,
  lost: 24,
  /** How much faster than the column somebody walks who has fallen behind. */
  catchUp: 1.45,
  /** The army makes camp when its people are this tired on average, and breaks it when they are this rested, or after so many seconds. */
  tired: 0.35,
  rested: 0.75,
  night: 22,
  /** How quickly marching tires, and standing in the ranks, compared with a day's work. */
  tires: 0.6,
  stands: 0.3,
  /** How much people want to follow the banner, compared with eating and sleeping: on the way, and in camp. */
  wish: 0.98,
  camp: 0.2,
  /** Enemies this near are fought even on the march. */
  guard: 4.5,
  /** Health below which somebody is sent home. */
  hurt: 0.2,
  /** Tiles from its houses, or from its border posts, at which an enemy army makes a city call for help, and the strength it needs for that compared with the enemy. */
  alarm: 42,
  dares: 0.6,
  /** Food for the way and for this many years before the enemy, but never more than this share of what a city has. */
  food: 1.2,
  stock: 3.2,
  share: 0.4,
  /** A city sends only as many as it can feed on the way there and for this many years; an army that would lose more than this share of its people to that stays at home. */
  bread: 0.5,
  missing: 0.5,
  /** Seasons until a kingdom raises the next army after the last one has come home. */
  again: 3,
  /** From this hunger on they eat as they walk: what friends bring from stores that last for at least this many years, else what is in the bag. */
  eats: 0.35,
  spares: 0.25,
  /** An army that is this hungry on average makes camp to look for food, and an even hungrier one goes home. */
  forages: 0.55,
  starves: 0.85,
  /** Nobody is called up in a hungry city, nor by a kingdom that is this tired of war. */
  weary: 85,
  /** Range of a bow in the hands of somebody who is no elf. */
  range: 6,
  /** Blows and armor of people who were called from their fields. */
  levy: { force: 1.15, armor: 0.85 },
  /** A ruler this warlike leads the army in person. */
  leads: 0.3,
  /** What makes a general: the least, points for a warlike temper, for a crown; renown and practice add to it (RENOWN). */
  skill: { base: 0.82, war: 0.2, crown: 0.15 },
} as const;

/** Banners over armies: pixels of the cloth in CSS pixels at least, size of the number, zoom from which the banner stands beside its bearer and the number is left out, and tiles between general and banner. */
export const ARMY_BANNER = { dot: 1.5, size: 12, beside: 18, near: 5, pick: 16 } as const;
