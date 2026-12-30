import type { RampId } from './palette';

/**
 * The ages of a kingdom. Order is part of the save format.
 * `knowledge` = what it takes to enter; `look` of buildings and of `wall`s (-1 = none yet);
 * `metal` of tools; `craft`, `harvest` = how much more good tools and fields give.
 */
interface EraDef {
  key: string;
  knowledge: number;
  look: number;
  wall: number;
  metal: RampId;
  craft: number;
  harvest: number;
}

export const ERAS = [
  { key: 'first', knowledge: 0, look: 0, wall: -1, metal: 'bone', craft: 1, harvest: 1 },
  { key: 'neolithic', knowledge: 10, look: 0, wall: -1, metal: 'masonry', craft: 1.05, harvest: 1.02 },
  { key: 'copper', knowledge: 30, look: 0, wall: -1, metal: 'copper', craft: 1.12, harvest: 1.05 },
  { key: 'bronze', knowledge: 65, look: 0, wall: -1, metal: 'bronze', craft: 1.2, harvest: 1.08 },
  { key: 'iron', knowledge: 260, look: 1, wall: 0, metal: 'iron', craft: 1.45, harvest: 1.18 },
  { key: 'antiquity', knowledge: 520, look: 1, wall: 0, metal: 'wrought', craft: 1.56, harvest: 1.24 },
  { key: 'early', knowledge: 900, look: 1, wall: 1, metal: 'steel', craft: 1.7, harvest: 1.3 },
  { key: 'high', knowledge: 1900, look: 2, wall: 1, metal: 'brightSteel', craft: 1.85, harvest: 1.38 },
  { key: 'modern', knowledge: 3800, look: 2, wall: 2, metal: 'blueSteel', craft: 2, harvest: 1.45 },
] as const satisfies readonly EraDef[];
export type EraKey = (typeof ERAS)[number]['key'];
export const ERA = Object.fromEntries(ERAS.map((e, i) => [e.key, i])) as Record<EraKey, number>;

/** Where knowledge comes from. Order is part of the save format: only append. */
export const LESSONS = ['people', 'scholars', 'trade', 'contact', 'gift'] as const;
export type LessonKey = (typeof LESSONS)[number];
export const LESSON = Object.fromEntries(LESSONS.map((k, i) => [k, i])) as Record<LessonKey, number>;

/** Knowledge won. All rates are per year. */
export const KNOWLEDGE = {
  /** Every root of a head. */
  perHead: 1.1,
  /** One study of a scholar, one journey to strangers and one to kin. */
  study: 1.6,
  journey: 1.2,
  kin: 0.3,
  /** Every people that is known, and every age it is ahead. */
  known: 0.8,
  ahead: 1.3,
  /** A gift of the gods: share of the way from one age to the next. */
  gift: 0.25,
  /** How quickly each race learns. */
  wit: { human: 1.25, elf: 1, dwarf: 0.95, orc: 0.65 },
  /** Share of the people with good tools from which the metal of the age is seen in every hand. */
  shows: 0.3,
} as const;

/** Scholars think inside, then go out to see whether it is true. */
export const SCHOLAR = { study: 5, watch: 2.5, reach: 9 } as const;

/** Buildings are brought to the look of a new age one after the other, the plaza first. */
export const RENEW = {
  /** Share of the wood of a new building, stone per unit of its materials, and share of the work. */
  wood: 0.35,
  stone: 0.3,
  work: 0.5,
  /** One more at the same time for this many people. */
  each: 30,
} as const;

/** Walls follow the edge of a town. Lengths in tiles. */
export const WALLS = {
  /** Rank of a city that builds one. */
  rank: 3,
  /** Between the houses and the wall, and how much its corners are rounded. */
  margin: 3,
  round: 3,
  /** Farthest a wall runs from the plaza. */
  most: 34,
  /** Gates: distance to each other, tiles of wall for each, least and most of them. */
  gates: { apart: 11, each: 20, least: 2, most: 8 },
  towers: 7,
  /** Pieces built at the same time, and one more for this many grown people. */
  sites: 4,
  each: 6,
  /** Houses outside from which a new, larger wall is drawn. */
  outgrown: 9,
  /** Share of its goals a city keeps for houses before it gives anything for the wall. */
  spare: 0.45,
  /** Share of the material of an old wall that can be used again. */
  back: 0.5,
} as const;
