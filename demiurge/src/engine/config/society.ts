import { JOB, type JobKey } from './civ';

/** The classes of a society, from those who have nothing to those who rule. `weight` = what a name in it is worth, 0..1. */
export const CLASS_DEFS = [
  { key: 'destitute', weight: 0 },
  { key: 'peasants', weight: 0.2 },
  { key: 'workers', weight: 0.26 },
  { key: 'crafts', weight: 0.4 },
  { key: 'merchants', weight: 0.5 },
  { key: 'soldiers', weight: 0.42 },
  { key: 'clergy', weight: 0.52 },
  { key: 'scholars', weight: 0.52 },
  { key: 'officials', weight: 0.6 },
  { key: 'nobles', weight: 0.85 },
  { key: 'royal', weight: 1 },
] as const;
export type ClassKey = (typeof CLASS_DEFS)[number]['key'];
export const CLASS = Object.fromEntries(CLASS_DEFS.map(({ key }, n) => [key, n])) as Record<ClassKey, number>;

const LIVING: Partial<Record<JobKey, ClassKey>> = {
  gatherer: 'peasants', farmer: 'peasants', hunter: 'peasants', fisher: 'peasants', shepherd: 'peasants', groom: 'peasants',
  woodcutter: 'workers', builder: 'workers', miner: 'workers',
  smith: 'crafts', miller: 'crafts', baker: 'crafts', carpenter: 'crafts', weaver: 'crafts', potter: 'crafts', vintner: 'crafts', tanner: 'crafts',
  trader: 'merchants', banker: 'merchants', soldier: 'soldiers', priest: 'clergy', scholar: 'scholars', official: 'officials', ruler: 'officials',
};
/** The class a trade belongs to, by number of JOBS; whoever has none is counted among the peasants. */
export const CLASS_OF: Uint8Array = Object.entries(JOB).reduce((list, [key, job]) => {
  list[job] = CLASS[LIVING[key as JobKey] ?? 'peasants'];
  return list;
}, new Uint8Array(Object.keys(JOB).length));

/** What the honor of a family is made of, in shares of one, and how it leads up and down. */
export const HONOR = {
  /** How much of the way to what it deserves it goes in a year. */
  pace: 0.3,
  trade: 0.4,
  skill: 0.08,
  /** Per doubling of what people here usually have, and the range of it. */
  wealth: 0.055,
  least: -0.12,
  most: 0.24,
  /** Per building, the most of it, and more for a manor. */
  estate: 0.05,
  estates: 0.2,
  manor: 0.08,
  /** Fame: renown that is worth all of it, and how much that is. */
  renown: 160,
  fame: 0.2,
  noble: 0.2,
  /** Descent from somebody who has worn a crown; the crown itself. */
  blood: 0.08,
  crown: 0.4,
  poor: 0.25,
  clan: 0.12,
  /** Share of their bread a family cannot pay for until it is destitute, and until it is not any more. */
  falls: 0.5,
  rises: 0.25,
  /** So many workshops make a merchant of a craftsman. Steps of a family that are remembered. */
  works: 2,
  past: 14,
} as const;

/** How somebody becomes noble, and how long a poor family keeps the name. */
export const PEERAGE = {
  /** Years between two patents in a kingdom, and the honor a family needs. */
  every: 1.5,
  honor: 0.5,
  /** Points: all that speaks for them has to reach `least`. */
  least: 1,
  worth: 2,
  land: 0.22,
  deeds: 0.012,
  friend: 0.5,
  /** Rulers who love gold sell letters of nobility: price in worth of grain per head of the town, and what it is worth to them. */
  price: 1.6,
  bought: 0.6,
  /** Every share of nobles in the kingdom above this one speaks against another one. */
  few: 0.1,
  crowded: 8,
  custom: 0.6,
  /** What a noble family draws from the chest of its town in a year, in worth of grain. */
  rent: 9,
  /** Years without house and money until nobody bows any more. */
  years: 5,
  /** What trades below them cost in points when they look for one. */
  pride: 1.5,
} as const;

/** What a clan is great in: a part of town life, the trades that belong to it, and the buildings. */
export const DOMAINS = [
  { key: 'land', jobs: ['farmer', 'shepherd', 'miller', 'vintner', 'groom', 'gatherer'] },
  { key: 'craft', jobs: ['smith', 'baker', 'carpenter', 'weaver', 'potter', 'tanner', 'miner', 'woodcutter', 'builder'] },
  { key: 'trade', jobs: ['trader', 'banker'] },
  { key: 'sea', jobs: ['fisher'] },
  { key: 'war', jobs: ['soldier', 'hunter'] },
  { key: 'faith', jobs: ['priest'] },
  { key: 'learning', jobs: ['scholar'] },
  { key: 'rule', jobs: ['ruler', 'official'] },
] as const satisfies ReadonlyArray<{ key: string; jobs: readonly JobKey[] }>;
export type DomainKey = (typeof DOMAINS)[number]['key'];
export const DOMAIN = Object.fromEntries(DOMAINS.map(({ key }, n) => [key, n])) as Record<DomainKey, number>;
export const DOMAIN_OF: Int8Array = DOMAINS.reduce((list, { jobs }, n) => {
  for (const key of jobs) list[JOB[key]] = n;
  return list;
}, new Int8Array(Object.keys(JOB).length).fill(-1));

/** What the head of a clan can be after. */
export const CLAN_AIMS = ['keep', 'wealth', 'match', 'throne', 'revenge', 'peace'] as const;
export type ClanAimKey = (typeof CLAN_AIMS)[number];

export const CLANS = {
  /** Ticks between two looks; every clan has its turn after so many of them: twice a year. */
  every: 50,
  turns: 6,
  /** A line becomes a clan with so many families and people, or fewer if it is noble; it is one no more below that. */
  families: 3,
  living: 9,
  noble: 5,
  ends: 3,
  /** Share of its purse a family gives to the chest of the clan per year, above what it needs itself; most a poor one gets in half a year. */
  dues: 0.06,
  needs: 20,
  alms: 6,
  /** Power, 0..100: per grown member, per doubling of wealth, for nobility, for a crown, per share of a domain in its town. */
  power: { member: 1.1, members: 30, wealth: 3, noble: 14, crown: 18, domain: 22 },
  /** Points of a claim to a throne for all the power there can be. */
  claim: 22,
  /** Relations drift by this share of the way per year. */
  pace: 0.35,
  relations: { kin: 9, kins: 36, faith: 8, creed: -9, rivals: -24, culture: 5, realm: -12, friend: 10, foe: -10, temper: 14 },
  /** What happens between them, in points, and the share of it that is forgotten in a year. */
  events: { wedding: 22, refusal: -10, divorce: -14, fraud: -9, blow: -14, blood: -65, gift: 26 },
  forgets: 0.12,
  /** From here on they are allies, or enemies; a feud is over when they are above `calm`. */
  allied: 32,
  feud: -30,
  calm: -10,
  /** How likely an avenger sets out in half a year, how far they go, for how many ticks they look, from where they strike, and the dead after which a clan has had enough. */
  strikes: 0.6,
  near: 26,
  hunt: 1200,
  arm: 2,
  weary: 3,
  /** Share of the chest that ends a feud. */
  wergild: 0.35,
  /** News are told of clans with so much power. */
  notable: 34,
} as const;
