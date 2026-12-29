import type { RampId } from './palette';

/** What cities store. The first five can be eaten. Order is part of the save format: only append. */
export const GOODS = [
  { key: 'grain', ramp: 'thatch' },
  { key: 'meat', ramp: 'danger' },
  { key: 'fish', ramp: 'scaleBlue' },
  { key: 'berries', ramp: 'berry' },
  { key: 'bread', ramp: 'plank' },
  { key: 'wood', ramp: 'bark' },
  { key: 'stone', ramp: 'masonry' },
  { key: 'ore', ramp: 'ironOre' },
  { key: 'gold', ramp: 'gold' },
  { key: 'tools', ramp: 'iron' },
  { key: 'weapons', ramp: 'slate' },
  { key: 'flour', ramp: 'linen' },
  { key: 'boards', ramp: 'timber' },
  { key: 'furniture', ramp: 'plank' },
  { key: 'wool', ramp: 'plaster' },
  { key: 'cloth', ramp: 'linen' },
  { key: 'clay', ramp: 'soil' },
  { key: 'pottery', ramp: 'roofRed' },
  { key: 'grapes', ramp: 'berry' },
  { key: 'wine', ramp: 'danger' },
  { key: 'hides', ramp: 'hide' },
  { key: 'leather', ramp: 'furFawn' },
  { key: 'horses', ramp: 'furBrown' },
  { key: 'carts', ramp: 'plank' },
] as const satisfies ReadonlyArray<{ key: string; ramp: RampId }>;
export type GoodKey = (typeof GOODS)[number]['key'];
export const GOOD = Object.fromEntries(GOODS.map((g, i) => [g.key, i])) as Record<GoodKey, number>;
export const FOODS = 5;

/** Trades. Order is part of the save format: only append. */
export const JOBS = ['none', 'gatherer', 'farmer', 'woodcutter', 'builder', 'hunter', 'fisher', 'miner', 'smith', 'trader', 'scholar', 'soldier', 'ruler', 'priest',
  'miller', 'baker', 'carpenter', 'shepherd', 'weaver', 'potter', 'vintner', 'tanner', 'banker', 'groom', 'official'] as const;
export type JobKey = (typeof JOBS)[number];
export const JOB = Object.fromEntries(JOBS.map((k, i) => [k, i])) as Record<JobKey, number>;

/** Where somebody is within a task. */
export const STEP = { none: 0, labor: 1, haul: 2 } as const;

/** From a fire in the wilderness to a metropolis: people needed for each rank. */
export const RANKS = [
  { key: 'camp', people: 0 },
  { key: 'village', people: 10 },
  { key: 'bigVillage', people: 25 },
  { key: 'smallTown', people: 42 },
  { key: 'town', people: 70 },
  { key: 'city', people: 110 },
  { key: 'metropolis', people: 200 },
] as const;

export const CITY = {
  /** Ticks between two counts of all people, and between two decisions of one city. */
  census: 20,
  decide: 40,
  /** What a child eats, compared with a grown person. */
  child: 0.6,
  /** Hunger one unit of food stills, seconds at the table, and hunger from which people think of it. */
  meal: 0.2,
  table: 1.5,
  hungry: 0.3,
  /** Share of the adult age from which children lend a hand. */
  helpsFrom: 0.6,
  /** Share from which apprentices do the work of a grown person. */
  worksFrom: 0.8,
  /** Years of food a careful city keeps. */
  reserve: 0.9,
  /** Tiles around the center where people work, and what every root of a head adds. */
  radius: 13,
  radiusPerHead: 1,
  radiusMost: 26,
  /** Tiles around the plaza that stay open. */
  plaza: 2.6,
  /** Years after which an empty settlement is given up. */
  ghostYears: 0.6,
  /** Years of food in store before children are born. */
  birthFood: 0.25,
  /** People from which a settlement also needs a yearly surplus, and the share of its hunger it must win. */
  careful: 14,
  surplus: 1,
  /** Hunger above which nobody has a child. */
  starving: 0.75,
  /** Chance that a child gets skin or hair of neither parent. */
  ancestor: 0.16,
  /** People of all kingdoms together from which births slow down, and where they stop. */
  worldFrom: 2400,
  worldMost: 3600,
} as const;

/** How new settlements begin. */
export const SETTLE = {
  /** Seconds people look around before they look for a home, and how much they want one. */
  after: 2.5,
  wish: 0.36,
  /** Tiles searched around, places compared, and the least worth of a place. */
  reach: 22,
  tries: 60,
  /** People without a home join their own kind within this many tiles. */
  join: 55,
  /** Least distance between two centers. */
  apart: 24,
  /** How far a bad climate spoils good soil in the eyes of settlers: 0 = they do not care, 1 = as much as it spoils the harvest. */
  air: 0.7,
} as const;

/** What one pair of hands gets done. Times are strokes of half a second. */
export const TRADE = {
  /** Most a person carries, by trade. */
  bags: { none: 0, gatherer: 8, farmer: 70, woodcutter: 8, builder: 8, hunter: 9, fisher: 8, miner: 3, smith: 1, trader: 1, scholar: 1, soldier: 1, ruler: 1, priest: 1, miller: 1, baker: 1, carpenter: 1, shepherd: 1, weaver: 1, potter: 1, vintner: 1, tanner: 1, banker: 1, groom: 1, official: 1 },
  /** Food one of each brings home per year, for planning. */
  yields: { farmer: 26, fisher: 13, hunter: 13, gatherer: 9 },
  chop: { strokes: 5, mature: 5, old: 7, sapling: 1 },
  gather: { strokes: 2, roots: 2, berries: 5 },
  farm: { tiles: 14, sow: 1, reap: 1, grain: 7 },
  /** Growth of a field per step of `every` ticks: ripe after a good half year. */
  crop: { every: 10, grow: 9.5, season: [1.05, 1.2, 0.95, 0.4], rot: 0.02 },
  fish: { strokes: 6, catch: 4, cost: 9, least: 26 },
  hunt: { range: 4.8, reach: 26, meat: 7, harm: 17, spare: 10, giveUp: 16 },
  /** Seconds before somebody who found nothing to do looks again. */
  barren: 3,
  /** Hammering share of a repair, and the health from which one is due. */
  mend: { share: 0.04, below: 0.8 },
} as const;

/** Values of the crop layer. Fields that nobody has touched yet are still 0. */
export const CROP = { none: 0, tilled: 1, sown: 2, ripe: 250 } as const;
/** Growth from which sprouts, green blades and tall stalks show. */
export const CROP_STAGES = [2, 60, 150, 250] as const;

/** How people save their homes from a fire. */
export const BRIGADE = {
  /** Share of the settlement's radius that is watched, and flames kept in mind. */
  reach: 0.85,
  most: 32,
  /** With fewer grown people than this nobody risks their life: they fight the flames only in good health. */
  few: 5,
  careful: 0.75,
  /** Tiles somebody runs to help, distance to pour from, and share of buckets that hit. */
  run: 24,
  haste: 1.6,
  pour: 2.3,
  hit: 0.7,
} as const;

export const TOGETHER = {
  /** Years until company is missed, and seconds of company that are enough. */
  lonely: 3,
  chat: 4,
  /** Chance per half second that somebody on the plaza says something. */
  speaks: 0.16,
  score: 0.4,
  /** Tiles from the plaza where people meet and children play. */
  spread: 4.5,
  /** Score of a day's work, and of finishing what is in hand. */
  work: 0.42,
  carrying: 0.12,
} as const;
