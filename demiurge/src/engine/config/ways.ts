import type { RaceKey } from './races';
import { RACES } from './races';

/**
 * What sets the four peoples apart in peace and war, besides their bodies. For all shares of
 * work, 1 is what everybody else gets done.
 */
export interface Way {
  farming: number;
  hunting: number;
  gathering: number;
  mining: number;
  smithing: number;
  /** How much they care for stone and metal: how early and how many quarries, mines and smithies, and what is kept in store. */
  earth: number;
  /** Load of a trader. */
  trading: number;
  /** Tiles an arrow of its soldiers flies; 0 = they fight hand to hand. */
  bow: number;
  /** Share of arrows that hit, for hunters and soldiers alike. */
  aim: number;
  /** Share of the hands that carry weapons once there is a barracks, and ages they know it earlier. */
  guards: number;
  drill: number;
  /** Weapons they want to have, compared with others. */
  arms: number;
  /** People from which a barracks is wanted, and how many more bring another one. */
  barracks: { from: number; each: number };
  /** Share of the room for goods that may fill with gold; hoarders never pay with it. */
  gold: number;
  hoards: boolean;
  /** How many looks their walls are ahead. */
  masonry: number;
  /** Trees planted for every one that is felled. */
  replant: number;
  /** Do they take offense when strangers fell trees on their land? */
  forest: boolean;
  /** Weight of a footstep: how quickly paths appear. */
  tread: number;
  /** Years for which a wrong is remembered. */
  grudge: number;
  /** Share of what others wait for before they send out settlers: people in town, and years since the last time. */
  crowd: number;
  rest: number;
  /** How quickly they learn, how many scholars they want, and how long strangers from afar think about coming. */
  wit: number;
  study: number;
  strangers: number;
  /** Who they march against: everybody for loot, only those who wronged them, or nobody. */
  marches: 'loot' | 'debt' | null;
}

const EVERYBODY: Way = {
  farming: 1, hunting: 1, gathering: 1, mining: 1, smithing: 1, earth: 1, trading: 1,
  bow: 0, aim: 0.75, guards: 0.06, drill: 0, arms: 1, barracks: { from: 40, each: 110 },
  gold: 0.2, hoards: false, masonry: 0, replant: 0, forest: false, tread: 1, grudge: 15, crowd: 1, rest: 1, wit: 1, study: 1, strangers: 1, marches: null,
};

const OF: Record<RaceKey, Way> = {
  /** Good farmers and better traders. */
  human: { ...EVERYBODY, farming: 1.15, trading: 1.5 },
  /** Archers who take little and plant again. */
  elf: { ...EVERYBODY, farming: 0.9, hunting: 1.5, gathering: 1.6, mining: 0.7, earth: 0.6, bow: 7.5, aim: 0.92, replant: 2, forest: true, tread: 0.55, grudge: 40 },
  /** Miners, smiths and masons, fond of gold and slow to forgive. */
  dwarf: { ...EVERYBODY, farming: 0.95, mining: 1.7, smithing: 1.6, earth: 1.8, guards: 0.08, arms: 1.5, gold: 0.45, hoards: true, masonry: 1, grudge: 90, marches: 'debt' },
  /** Hunters and warriors who take what others make. */
  orc: { ...EVERYBODY, farming: 0.8, hunting: 1.5, mining: 0.9, smithing: 0.85, guards: 0.2, drill: 2, arms: 2, barracks: { from: 20, each: 45 }, grudge: 6, marches: 'loot' },
};
/** By number of the race, like RACES. */
export const WAYS: readonly Way[] = RACES.map(({ key }) => OF[key]);

/** Those who carry weapons for a living. */
export const SOLDIER = {
  /** Force of their blows, and share of a blow that gets through helmet and mail. */
  force: 1.5,
  armor: 0.6,
  /** What full training adds, how much a bout of every soldier at the barracks teaches, and the share a season forgets. */
  drill: 0.5,
  bout: 0.3,
  forget: 0.12,
  /** Strokes of one bout, seconds at a post, and the chance that a round begins with training. */
  strokes: 9,
  watch: [3, 7],
  trains: 0.4,
  /** Tiles beyond the last houses where they stand guard when there is no gate. */
  beyond: 3,
  /** Seconds between two arrows, their harm, and the distance at which an archer draws a knife. */
  arrowEvery: 1.1,
  arrow: 15,
  near: 2.2,
  /** They follow somebody this many tiles. */
  chase: 9,
  /** Years for which a city stays on its guard after a raid, and how many more guards it calls up. */
  alarm: 3,
  called: 1.8,
} as const;

/** What gives people heart against people, besides `COURAGE`. */
export const NERVE = { soldier: 1.2, foe: 0.3, peasant: 0.55 } as const;

/** Bands of warriors who march on other cities. */
export const RAID = {
  /** Least and most warriors, and the share that stays at home. */
  band: [4, 12],
  stay: 0.2,
  /** Farthest target in tiles, and years between two raids of one city. */
  reach: 90,
  years: [2.5, 5],
  /** Seconds they wait for each other, tiles between first and last on the march, pace. */
  gather: 14,
  spread: 5,
  haste: 1.2,
  /** Years they have in the city before a raid is given up, besides the way. */
  giveUp: 1.5,
  /** Seconds at a store, load of one warrior, and food for the way as a share of what it costs. */
  loot: 2.5,
  bag: 16,
  ration: 1.3,
  /** What one guard, one fighter's worth of walls and a tile of the way cost, against the worth of the loot. */
  guard: 9,
  wall: 30,
  perTile: 0.25,
  /** Least worth of a raid. */
  least: 25,
  /** Share of the band that must fall or be badly hurt before the others run. */
  rout: 0.5,
  /** Health below which a raider goes home alone. */
  hurt: 0.35,
  /** How much they want it, compared with eating and sleeping: while they gather, on the march, and among the enemy. */
  wish: [0.5, 0.78, 1.12, 0.78],
} as const;

/** Wrongs a kingdom does not forget. A sum of 1 begins a grudge. */
export const WRONGS = ['raid', 'felling'] as const;
export type WrongKey = (typeof WRONGS)[number];
export const WRONG_WEIGHT: Record<WrongKey, number> = { raid: 1, felling: 0.2 };
