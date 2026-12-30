import { TRAITS, type TraitKey } from './rulers';
import { JOBS, type JobKey } from './civ';
import type { ValueKey } from './cultures';
import type { GiftKey } from './persons';

/** What somebody is like, each 0..1 with 0.5 in the middle. Order is part of the save format: only append. */
export const TEMPERS = ['intellect', 'ambition', 'empathy', 'aggression', 'charisma', 'loyalty', 'greed', 'courage', 'piety', 'tradition', 'enterprise'] as const;
export type TemperKey = (typeof TEMPERS)[number];
export const TEMPER = Object.fromEntries(TEMPERS.map((key, n) => [key, n])) as Record<TemperKey, number>;

type Bent = Partial<Record<TemperKey, number>>;

/** What a trait somebody is born with says about them. */
const OF: Partial<Record<TraitKey, Bent>> = {
  brave: { courage: 0.3 }, craven: { courage: -0.35 },
  kind: { empathy: 0.3 }, cruel: { empathy: -0.3, aggression: 0.2 },
  honest: { greed: -0.1, loyalty: 0.15 }, sly: { empathy: -0.1, greed: 0.1, enterprise: 0.1 },
  generous: { greed: -0.3, empathy: 0.1 }, greedy: { greed: 0.35 },
  proud: { ambition: 0.15 }, humble: { ambition: -0.2 },
  clever: { intellect: 0.3 }, simple: { intellect: -0.3 },
  calm: { aggression: -0.25 }, wrathful: { aggression: 0.35 },
  cheerful: { charisma: 0.15 }, grim: { charisma: -0.1 },
  diligent: { enterprise: 0.15 }, lazy: { enterprise: -0.25, ambition: -0.1 },
  charismatic: { charisma: 0.35 }, awkward: { charisma: -0.3 },
  ambitious: { ambition: 0.35 }, content: { ambition: -0.3, greed: -0.1 },
  pious: { piety: 0.35, tradition: 0.1 }, doubting: { piety: -0.35, tradition: -0.15 },
  paranoid: { loyalty: -0.2, courage: -0.1 }, trusting: { loyalty: 0.2, empathy: 0.1 },
};
export const TRAIT_TEMPERS: ReadonlyArray<Bent> = TRAITS.map(({ key }) => OF[key] ?? {});

/** What a culture raises its children to, for caring about something with all its heart. */
export const VALUE_TEMPERS: Record<ValueKey, Bent> = {
  martial: { aggression: 0.12, courage: 0.18 },
  mercantile: { enterprise: 0.2, greed: 0.1 },
  scholarly: { intellect: 0.15, tradition: -0.1 },
  spiritual: { piety: 0.22, empathy: 0.06 },
  expansionist: { ambition: 0.16, enterprise: 0.06 },
  isolationist: { tradition: 0.2, loyalty: 0.12 },
};

/** What a whole step of each characteristic adds to the gifts the body feels. */
export const TEMPER_GIFTS: ReadonlyArray<readonly [GiftKey, TemperKey, number]> = [
  ['heart', 'courage', 0.5], ['wits', 'intellect', 0.4], ['toil', 'ambition', 0.1], ['toil', 'enterprise', 0.12],
  ['social', 'charisma', 0.3], ['social', 'empathy', 0.2], ['force', 'aggression', 0.12],
];

const CALLS: Partial<Record<JobKey, Bent>> = {
  soldier: { courage: 0.5, aggression: 0.4, loyalty: 0.2, empathy: -0.2 },
  priest: { piety: 0.9, empathy: 0.3, tradition: 0.2 },
  scholar: { intellect: 0.9, tradition: -0.3, greed: -0.2 },
  trader: { enterprise: 0.7, greed: 0.4, charisma: 0.3 },
  smith: { enterprise: 0.4 },
  miner: { greed: 0.2, courage: 0.2 },
  hunter: { courage: 0.3, aggression: 0.2 },
  farmer: { tradition: 0.3, ambition: -0.3 },
  gatherer: { ambition: -0.3 },
};
/** Trades somebody feels called to. */
export const CALLING: ReadonlyArray<ReadonlyArray<readonly [number, number]>> = JOBS.map((job) => Object.entries(CALLS[job] ?? {}).map(([key, share]) => [TEMPER[key as TemperKey], share] as const));

export const MIND_OF = {
  /** Ticks between two looks at the minds of one city, and into how many turns its people are divided: everybody has a thought of their own five times a year. */
  every: 10,
  turns: 12,
  /** How much a child has of the parents, and how much is chance. */
  descent: 0.55,
  chance: 0.17,
  /** Share of the way per year on which children become like those who raise them. */
  raised: 0.06,
  /** How much more what a child lives through shapes it. */
  young: 2,
  /** Points for the trade one feels called to, and for the one one's wishes lead to. */
  calling: 0.5,
  wish: 0.35,
  /** Chance that rivals with hot blood come to blows when they meet, harm of it, and the warmth that is left. */
  blows: 0.12,
  blow: 0.3,
  struck: -25,
  /** Chances that a meeting becomes a help, or a fraud, for a whole heart, or none. */
  help: 0.12,
  fraud: 0.07,
} as const;

/** What everybody needs, the most basic first. Order is part of the save format: only append. */
export const NEED_KEYS = ['body', 'safety', 'company', 'esteem', 'wealth', 'purpose', 'belonging'] as const;
export type NeedKey = (typeof NEED_KEYS)[number];
export const NEED = Object.fromEntries(NEED_KEYS.map((key, n) => [key, n])) as Record<NeedKey, number>;

interface NeedDef {
  /** How much it counts for everybody, and more of it for whoever is like this. */
  weight: number;
  bent: Bent;
  /** How far an unmet need pushes everything after it aside. */
  first: number;
}
export const NEED_DEFS: Record<NeedKey, NeedDef> = {
  body: { weight: 1.7, bent: {}, first: 0.8 },
  safety: { weight: 1.35, bent: { courage: -0.6 }, first: 0.6 },
  company: { weight: 1, bent: { empathy: 0.4, charisma: 0.3 }, first: 0.25 },
  esteem: { weight: 0.55, bent: { ambition: 0.9, charisma: 0.2 }, first: 0.1 },
  wealth: { weight: 0.6, bent: { greed: 0.9, enterprise: 0.3 }, first: 0.1 },
  purpose: { weight: 0.5, bent: { intellect: 0.5, enterprise: 0.4 }, first: 0 },
  belonging: { weight: 0.5, bent: { piety: 0.6, tradition: 0.4 }, first: 0 },
};

/** What somebody wants most right now. Order is part of the save format: only append. */
export const AIMS = ['content', 'food', 'home', 'haven', 'love', 'friends', 'glory', 'fame', 'riches', 'mastery', 'faith', 'roots', 'vengeance'] as const;
export type AimKey = (typeof AIMS)[number];
export const AIM = Object.fromEntries(AIMS.map((key, n) => [key, n])) as Record<AimKey, number>;

/** Lack of something, by weight, from which it becomes a wish; and how much stronger another one must be to take its place. */
export const WISH = { from: 0.2, holds: 1.25 } as const;

const LEADS: Partial<Record<AimKey, Partial<Record<JobKey, number>>>> = {
  food: { farmer: 1, fisher: 1, hunter: 0.8, gatherer: 0.6 },
  home: { builder: 1, woodcutter: 0.8 },
  glory: { soldier: 1, hunter: 0.4 },
  fame: { scholar: 1, priest: 0.4 },
  riches: { trader: 1, smith: 0.6, miner: 0.6 },
  faith: { priest: 1 },
  vengeance: { soldier: 0.8 },
};
export const AIM_TRADES: ReadonlyArray<ReadonlyMap<number, number>> = AIMS.map((aim) => new Map(Object.entries(LEADS[aim] ?? {}).map(([job, share]) => [JOBS.indexOf(job as JobKey), share])));
/** What a wish adds to the love of work, and to the pace of learning. */
export const AIM_ZEAL: Partial<Record<AimKey, number>> = { riches: 0.06, mastery: 0.06, glory: 0.03, food: 0.05, content: -0.02 };
export const MASTERY = 0.35;

/** Families that go elsewhere because of what they want. Points per reason; see `weighMove`. */
export const MOVING = {
  /** Years a wish must last, tiles to look around, points from which it is worth it, and people below which nobody leaves. */
  years: 0.7,
  reach: 90,
  least: 8,
  few: 12,
  /** Shares of a city's people who may go in one year. */
  most: 0.06,
  food: 45,
  bed: 22,
  danger: 40,
  roots: 34,
  gold: 16,
  kin: 14,
  habit: -10,
  far: -0.12,
  foreign: -16,
  love: 18,
} as const;

interface MemoryDef {
  key: string;
  /** How it feels, -100..100; share of it that is left after a year; what it makes of people; and does it make them afraid? */
  feels: number;
  keeps: number;
  shapes: Bent;
  fear?: number;
}
/** What people remember of their own lives. Order is part of the save format: only append. */
export const MEMORIES = [
  { key: 'loss', feels: -45, keeps: 0.8, shapes: { piety: 0.02, empathy: 0.01 } },
  { key: 'slain', feels: -90, keeps: 0.97, shapes: { aggression: 0.05, empathy: -0.02 } },
  { key: 'saved', feels: 85, keeps: 0.97, shapes: { empathy: 0.05, loyalty: 0.03 } },
  { key: 'helped', feels: 30, keeps: 0.8, shapes: { empathy: 0.015 } },
  { key: 'cheated', feels: -40, keeps: 0.85, shapes: { empathy: -0.015, loyalty: -0.015, greed: 0.01 } },
  { key: 'struck', feels: -35, keeps: 0.8, shapes: { aggression: 0.02 } },
  { key: 'hunger', feels: -70, keeps: 0.92, shapes: { greed: 0.04, loyalty: -0.03 }, fear: 0.2 },
  { key: 'plenty', feels: 20, keeps: 0.7, shapes: { greed: -0.01 } },
  { key: 'quake', feels: -60, keeps: 0.88, shapes: { piety: 0.03, courage: -0.02 }, fear: 0.7 },
  { key: 'eruption', feels: -75, keeps: 0.9, shapes: { piety: 0.04, courage: -0.02 }, fear: 0.9 },
  { key: 'flood', feels: -60, keeps: 0.88, shapes: { tradition: 0.02 }, fear: 0.8 },
  { key: 'storm', feels: -45, keeps: 0.8, shapes: { courage: 0.01 }, fear: 0.4 },
  { key: 'slide', feels: -50, keeps: 0.85, shapes: { courage: -0.01 }, fear: 0.6 },
  { key: 'plague', feels: -60, keeps: 0.88, shapes: { piety: 0.03, empathy: -0.01 }, fear: 0.4 },
  { key: 'dragon', feels: -70, keeps: 0.93, shapes: { courage: -0.03 }, fear: 0.7 },
  { key: 'raid', feels: -65, keeps: 0.93, shapes: { aggression: 0.04, loyalty: 0.02 }, fear: 0.6 },
  { key: 'conquest', feels: -80, keeps: 0.95, shapes: { aggression: 0.03, loyalty: -0.04 }, fear: 0.5 },
  { key: 'meteor', feels: -70, keeps: 0.93, shapes: { piety: 0.05 }, fear: 0.4 },
  { key: 'homeless', feels: -55, keeps: 0.85, shapes: { greed: 0.02 }, fear: 0.3 },
  { key: 'wed', feels: 60, keeps: 0.9, shapes: { empathy: 0.01 } },
  { key: 'child', feels: 45, keeps: 0.85, shapes: { empathy: 0.01, loyalty: 0.01 } },
  { key: 'moved', feels: -10, keeps: 0.9, shapes: { tradition: -0.02, enterprise: 0.02 } },
  { key: 'avenged', feels: 55, keeps: 0.9, shapes: { aggression: 0.03 } },
  { key: 'betrayed', feels: -75, keeps: 0.9, shapes: { loyalty: -0.03, empathy: -0.02 } },
  { key: 'divorced', feels: -40, keeps: 0.85, shapes: { tradition: -0.02 } },
  { key: 'ruined', feels: -70, keeps: 0.9, shapes: { greed: 0.03, enterprise: -0.05, ambition: 0.03 } },
  { key: 'founded', feels: 45, keeps: 0.92, shapes: { enterprise: 0.03 } },
  { key: 'adopted', feels: 70, keeps: 0.97, shapes: { empathy: 0.05, loyalty: 0.05 } },
  { key: 'feast', feels: 30, keeps: 0.9, shapes: { tradition: 0.02 } },
  { key: 'fled', feels: -35, keeps: 0.85, shapes: { loyalty: -0.03, courage: -0.02 } },
  { key: 'captive', feels: -65, keeps: 0.92, shapes: { courage: -0.01, empathy: 0.015 } },
] as const satisfies readonly MemoryDef[];
export type MemoryKey = (typeof MEMORIES)[number]['key'];
export const MEMORY = Object.fromEntries(MEMORIES.map(({ key }, n) => [key, n])) as Record<MemoryKey, number>;
export const MEMORY_DEFS: ReadonlyArray<Required<MemoryDef>> = MEMORIES.map((def) => ({ fear: 0, ...def }));

export const REMEMBER = {
  /** So many things stay in mind; what is felt less than this is forgotten. */
  most: 10,
  least: 4,
  /** Age, as a share of the adult one, from which a child keeps things in mind. */
  from: 0.25,
  /** Years a disaster frightens. */
  fear: 6,
  /** Warmth between two when one has saved, helped or cheated the other. */
  saved: 60,
  helped: 14,
  cheated: -30,
  slain: -100,
  /** Points of loyalty for what a whole city remembers of its ruler, and of the last ones on the same throne. */
  loyalty: 0.25,
} as const;
