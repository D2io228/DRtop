import { RACES, type RaceKey } from './races';

/** What a war can be about. A kingdom that has none of these stays at home, however strong it is. */
export const CAUSES = ['raid', 'felling', 'broken', 'insult', 'border', 'hatred', 'conquest', 'revolt', 'throne', 'divine', 'faith', 'waters', 'kindred', 'port', 'spied', 'balance'] as const;
export type CauseKey = (typeof CAUSES)[number];

/** What the attacker wants to have in the end. */
export const GOALS_OF_WAR = ['land', 'tribute', 'vassal', 'throne', 'creed'] as const;
export type GoalKey = (typeof GOALS_OF_WAR)[number];

/** Whose sword is loose, before anybody has said a word: points for going to war. */
const READY: Record<RaceKey, number> = { human: 0, elf: -10, dwarf: -4, orc: 12 };
export const READINESS: readonly number[] = RACES.map(({ key }) => READY[key]);

/** What makes up the score of a war, as points for the side of the attacker. Order is part of the save format: only append. */
export const SCORES = ['battle', 'fallen', 'raid', 'razed', 'melted'] as const;
export type ScoreKey = (typeof SCORES)[number];
export const SCORE = Object.fromEntries(SCORES.map((k, i) => [k, i])) as Record<ScoreKey, number>;

export const WAR = {
  /** Points a war needs from everything that speaks for it, and points for each point of ill will. */
  caution: -62,
  opinion: 0.62,
  /** What each cause weighs in full, and what the attacker wants for it. */
  causes: {
    raid: { points: 22, goal: 'tribute' },
    felling: { points: 16, goal: 'tribute' },
    broken: { points: 16, goal: 'vassal' },
    insult: { points: 14, goal: 'tribute' },
    border: { points: 18, goal: 'land' },
    hatred: { points: 14, goal: 'land' },
    conquest: { points: 10, goal: 'land' },
    revolt: { points: 30, goal: 'land' },
    throne: { points: 40, goal: 'throne' },
    divine: { points: 0, goal: 'land' },
    faith: { points: 27, goal: 'creed' },
    waters: { points: 18, goal: 'land' },
    kindred: { points: 20, goal: 'land' },
    port: { points: 15, goal: 'land' },
    spied: { points: 12, goal: 'tribute' },
    balance: { points: 24, goal: 'land' },
  } as const satisfies Record<CauseKey, { points: number; goal: GoalKey }>,
  /** Tiles of common border from which there is something to quarrel about, and for all the points of it. */
  border: [14, 70],
  /** Points for being twice as strong, the most of it, and the share of an ally's strength that is counted on. */
  might: { double: 26, most: 44, allies: 0.6 },
  /** Points for a whole point of warlike spirit and pride; for each tile of the way; for every war that is already going on; for having an overlord. */
  traits: { war: 46, pride: 10 },
  distance: -0.12,
  busy: -45,
  leave: -26,
  hunger: -24,
  /** The fewest fighters with whom a war is begun. */
  fighters: 6,
  /** Rulers who say no to a war because it has just been one: points per point of weariness. */
  weary: -0.7,

  /** Points of an ally who is asked to come along. */
  call: { base: -8, opinion: 0.5, foe: -0.25, trust: 26, war: 16, vassal: 60, lord: 34, weary: -0.7, hunger: -20, attack: -14 },

  /** Points of score for a won battle at most, for each fallen soldier, for a raid that struck, for a city burnt down; and the limits of each. */
  score: { battle: 14, fallen: 1.6, raid: 5, razed: 24, melted: 12, most: { battle: 60, fallen: 30, raid: 15, razed: 72, melted: 36 } as const satisfies Record<ScoreKey, number>, held: 26, capital: 22 },
  /** Weariness in points of 100: per year, for the share of the people that has fallen, for a city in enemy hands, for a famine. Per season so much of it is forgotten in peace. */
  exhaustion: { year: 5, fallen: 260, city: 14, famine: 12, rest: 0.94 },

  /** Points that speak for and against peace: from 0 on somebody gives in. */
  peace: { base: -46, losing: 0.7, winning: -0.35, goal: 84, loss: -0.45, pride: -22, war: -14, might: 14 },
  /** What a treaty costs in points of score: a city, more for the share of the people who live there, less when it is held already or was the reason for the war; tribute; an oath; a crown two fight for; another altar. */
  treaty: { least: 14, city: 22, people: 46, held: 0.45, wanted: 0.7, tribute: 18, vassal: 62, throne: 45, creed: 34 },
  /** Years of tribute after a lost war, and years for which both sides swear to keep the peace. */
  tribute: 3,
  truce: 8,
  /** Seasons between two offers of peace. */
  offers: 2,
  /** Events that are remembered of one war, and wars of the past that are. */
  course: 60,
  remembered: 8,
} as const;

/** `wartest`: how four peoples are set down on a fresh world, and what must have become of it. */
export const WAR_TEST = {
  seeds: 3,
  years: 50,
  /** Bands of every race, people of each, and tiles from the most beautiful spot to the first and on to the next, on a world of this size, and the grass that must grow there. */
  bands: 4,
  heads: 8,
  near: 50,
  step: 30,
  size: 512,
  spread: 14,
  green: 90,
  /** Share of the years after which the dragon is called; burned houses, and tiles of ash and burned ground (so many for each house) that change a region. */
  dragon: 0.7,
  houses: 4,
  ground: 9,
  ash: 200,
} as const;
