import type { BuildingKey } from './buildings';
import type { JobKey } from './civ';
import type { ValueKey } from './cultures';
import type { LessonKey } from './eras';
import type { RaceKey } from './races';

/** What there is to know. Every people is somewhere else in each of them. Order is part of the save format: only append. */
export const LORES = ['farming', 'metal', 'building', 'medicine', 'mathematics', 'astronomy', 'seafaring', 'war', 'economy', 'government', 'philosophy', 'maps'] as const;
export type LoreKey = (typeof LORES)[number];
export const LORE = Object.fromEntries(LORES.map((key, n) => [key, n])) as Record<LoreKey, number>;

/** What has to be at hand, or a discovery takes much longer: read by `science/Needs`. */
export type LackKey = 'fields' | 'ore' | 'stone' | 'shore' | 'horses' | 'market' | 'temple' | 'readers' | 'school' | 'towns' | 'ships';

interface LoreDef {
  /** The discovery that opens each age in this field, from the second age on, and what each of them needs. */
  readonly finds: readonly [string, string, string, string, string, string, string, string];
  readonly needs: Readonly<Partial<Record<number, LackKey>>>;
  /** Whose work brings it on, by weight. */
  readonly jobs: Readonly<Partial<Record<JobKey, number>>>;
  /** Share of everything learned that goes here whatever people do. */
  readonly base: number;
}

export const LORE_DEFS: Readonly<Record<LoreKey, LoreDef>> = {
  farming: { finds: ['sowing', 'irrigation', 'plow', 'ironPlow', 'twoFields', 'heavyPlow', 'threeFields', 'seedDrill'], needs: { 2: 'fields', 3: 'fields', 4: 'ore' }, jobs: { farmer: 1, shepherd: 0.8, gatherer: 0.25 }, base: 0.7 },
  metal: { finds: ['coldCopper', 'smelting', 'alloys', 'bloomery', 'quenching', 'mail', 'blastFurnace', 'casting'], needs: { 2: 'ore', 3: 'ore', 4: 'ore', 5: 'ore', 7: 'ore' }, jobs: { smith: 2.2, miner: 1.6 }, base: 0.55 },
  building: { finds: ['mudBrick', 'dressedStone', 'columns', 'arch', 'dome', 'barrelVault', 'pointedArch', 'bastions'], needs: { 2: 'stone', 4: 'stone', 6: 'stone', 7: 'stone' }, jobs: { builder: 0.6, carpenter: 1, woodcutter: 0.2 }, base: 0.6 },
  medicine: { finds: ['herbs', 'splints', 'midwives', 'cleanWater', 'anatomy', 'hospices', 'quarantine', 'bloodstream'], needs: { 5: 'readers', 6: 'temple' }, jobs: { priest: 1, scholar: 0.5 }, base: 0.55 },
  mathematics: { finds: ['tally', 'measures', 'fractions', 'geometry', 'proofs', 'zero', 'algebra', 'logarithms'], needs: { 4: 'readers', 5: 'school', 7: 'school', 8: 'school' }, jobs: { scholar: 1.3, trader: 0.4, builder: 0.3 }, base: 0.4 },
  astronomy: { finds: ['moonCalendar', 'solstice', 'constellations', 'eclipses', 'roundEarth', 'astrolabe', 'mechanicalClock', 'telescope'], needs: { 5: 'readers', 7: 'school', 8: 'school' }, jobs: { scholar: 1.1, priest: 0.8, farmer: 0.15 }, base: 0.4 },
  seafaring: { finds: ['raft', 'sail', 'keel', 'oarBanks', 'moles', 'clinker', 'rudder', 'fullRig'], needs: { 1: 'shore', 2: 'shore', 3: 'shore', 4: 'ships', 5: 'ships', 6: 'ships', 7: 'ships', 8: 'ships' }, jobs: { fisher: 2.4 }, base: 0.3 },
  war: { finds: ['shields', 'spearLine', 'chariot', 'cavalry', 'drill', 'stirrup', 'crossbow', 'gunpowder'], needs: { 3: 'horses', 4: 'horses', 6: 'horses', 8: 'ore' }, jobs: { soldier: 2.2, hunter: 0.4 }, base: 0.5 },
  economy: { finds: ['barterDays', 'weights', 'ledgers', 'coinage', 'lenders', 'fairs', 'billsOfExchange', 'jointStock'], needs: { 3: 'market', 4: 'ore', 5: 'market', 6: 'market', 7: 'readers', 8: 'readers' }, jobs: { trader: 2.4 }, base: 0.5 },
  government: { finds: ['elders', 'tribute', 'scribes', 'lawCode', 'census', 'oaths', 'charters', 'offices'], needs: { 3: 'towns', 4: 'readers', 5: 'towns', 6: 'towns', 8: 'readers' }, jobs: { ruler: 3, soldier: 0.3, scholar: 0.3 }, base: 0.6 },
  philosophy: { finds: ['myths', 'pictures', 'writing', 'alphabet', 'logic', 'commentaries', 'printing', 'experiment'], needs: { 5: 'school', 6: 'temple', 7: 'readers', 8: 'school' }, jobs: { scholar: 1.4, priest: 1.2 }, base: 0.45 },
  maps: { finds: ['trailMarks', 'sketches', 'itineraries', 'seaCharts', 'grid', 'pilgrimRoads', 'compass', 'worldAtlas'], needs: { 4: 'shore', 5: 'readers', 7: 'ships', 8: 'ships' }, jobs: { trader: 1.2, fisher: 0.7, gatherer: 0.2 }, base: 0.35 },
};

/** The field that a kind of building belongs to; everything else is a matter of building. */
export const LORE_OF_BUILDING: Readonly<Partial<Record<BuildingKey, LoreKey>>> = {
  farm: 'farming', pasture: 'farming', vineyard: 'farming', granary: 'farming', mill: 'farming', stable: 'farming',
  mine: 'metal', smithy: 'metal',
  hospital: 'medicine', bath: 'medicine',
  dock: 'seafaring', shipyard: 'seafaring', lighthouse: 'seafaring',
  barracks: 'war', arsenal: 'war', castle: 'war', fortress: 'war', wall: 'war', gate: 'war', tower: 'war',
  market: 'economy', shop: 'economy', bank: 'economy', warehouse: 'economy',
  court: 'government', treasury: 'government', governor: 'government', post: 'government', palace: 'government',
  temple: 'philosophy', shrine: 'philosophy', monastery: 'philosophy', school: 'philosophy', library: 'philosophy', academy: 'philosophy', university: 'philosophy', press: 'philosophy',
};

export const SCIENCE = {
  /** Ticks between two looks: each kingdom has its turn once in this many of them. */
  every: 25,
  turns: 6,
  /** What it takes to open an age in one field, as a share of what the age takes altogether. */
  cost: 0.8,
  /** Fields that have to be there before a people counts as living in an age. */
  fields: 6,
  /** No field runs ahead of the age of the people by more than this. */
  ahead: 2,
  /** How much the work of all hands counts beside what everybody thinks about anyway. */
  work: 3,
  /** How much a people sticks to what it is good at: above one, favorite fields run ahead and the others fall behind. */
  focus: 1.45,
  /** Chance per look once enough is known; what is left of it when something is missing; how a good head and a pressing need raise it. */
  chance: 0.45,
  lacks: 0.12,
  head: 0.6,
  need: 1.7,
  /** Learned from others: what each neighbor who has it takes off the cost, what is left at least, chance beside a discovery of their own,
   *  and what a people counts that is only known, not a partner. Enemies teach nothing but war. */
  borrow: { each: 0.09, least: 0.6, chance: 0.4, stranger: 0.3 },
  /** How much more people learn in a field that is pressing, and what their culture adds to its own fields. */
  presses: 1.6,
  lean: 0.8,
  /** Something is forgotten: share of the best years from which too few are left who know it, how slowly those years fade per look, chance per look,
   *  what a library, a press and readers take off it, share of the way that stays, years until it can happen again. */
  forgets: { below: 0.6, fades: 0.985, chance: 0.12, library: 0.35, press: 0.7, readers: 0.8, keeps: 0.75, rest: 6 },
  /** Chance per field that a town which breaks away has nobody who still knows the latest. */
  breaks: 0.12,
  /** What each age in a field gives: illness less, work more, harvest more, ways farther. */
  gives: { medicine: 0.055, mathematics: 0.015, astronomy: 0.01, maps: 0.05 },
  /** From this level on the first of the world is worth a toast. */
  toast: 3,
} as const;

/** Where a lesson goes, beside what people do: share more or less. */
export const LESSON_TILT: Readonly<Record<LessonKey, Readonly<Partial<Record<LoreKey, number>>>>> = {
  people: { farming: 0.3, building: 0.2, medicine: 0.2 },
  scholars: { mathematics: 1.2, astronomy: 1.2, medicine: 0.6, philosophy: 1, farming: -0.5, metal: -0.3, war: -0.4 },
  trade: { economy: 1.2, maps: 1, seafaring: 0.6, philosophy: 0.2, war: -0.4 },
  contact: { war: 0.5, government: 0.5, metal: 0.3, building: 0.2 },
  gift: {},
};
/** What each people has always had a hand for: that much more. */
export const RACE_LORES: Readonly<Record<RaceKey, readonly LoreKey[]>> = {
  human: ['economy', 'government', 'farming'], elf: ['medicine', 'astronomy', 'philosophy'], dwarf: ['metal', 'building', 'mathematics'], orc: ['war', 'maps', 'seafaring'],
};
export const RACE_LEAN = 1.3;
/** What a culture that cares about something thinks about most. */
export const LEAN_LORES: Readonly<Record<ValueKey, readonly LoreKey[]>> = {
  martial: ['war', 'metal'], mercantile: ['economy', 'maps', 'seafaring'], scholarly: ['mathematics', 'astronomy', 'medicine'],
  spiritual: ['philosophy', 'astronomy'], expansionist: ['maps', 'government'], isolationist: ['farming', 'building'],
};

/** A people with a press: children learn to read that much sooner, talk needs only this share of its time, and lines in a paper. */
export const PRINT = { letters: 1.5, news: 0.45, lines: 3 } as const;
