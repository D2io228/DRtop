import type { HighWater } from './WaterWatch';
import type { Reason } from '../realm/Opinions';
import { BUILDING_DEFS, CITY, COMMERCE, FIRST_RACE, FOODS, GOODS, JOBS, LORES, LOYALTY, PLAIN, RANKS, TICKS_PER_YEAR, WAYS, type SiteKey, type Way } from '../engine/config';
import { DEFS } from '../sim/Kinds';
import { STAND, type Building } from '../world/Building';
import type { World } from '../world/World';
import type { Ring } from './Ring';
import { newLedger, type Ledger } from '../society/Order';

/** One settlement, from the first fire to a metropolis. */
export interface City {
  readonly id: number;
  /** Counted from 0. */
  readonly race: number;
  name: string;
  /** Middle of the plaza in tiles. */
  readonly x: number;
  readonly y: number;
  readonly founded: number;
  /** Its kingdom, and the color of the clothes: number of that kingdom's color + 1. */
  realm: number;
  color: number;
  /** Number of the enemy kingdom whose soldiers hold it in a war; 0 = none. */
  held: number;
  /** What its people think of their crown, 0..100; tick at which it was taken by treaty, 0 = never; and number of the kingdom it was taken from. */
  loyalty: number;
  /** What it held against the crown when its loyalty last sank to where people begin to shout. */
  grief: string;
  taken: number;
  before: number;
  /** Number of the culture most of its people live by, how many live by which, how far it has grown away from the heart of that culture (0..100), and its way of life. */
  culture: number;
  readonly customs: Map<number, number>;
  /** Number of the faith most of its people hold, 0 = none; how many hold which; how far it has grown away from the holy city (0..100). */
  faith: number;
  readonly creeds: Map<number, number>;
  strain: number;
  apart: number;
  way: Way;
  /** The age of its kingdom: index into ERAS. */
  era: number;
  /** Level it has reached in every field: the list of its kingdom. */
  ages: Uint8Array;
  /** Tick from which the city may send out settlers again. */
  nextTrek: number;
  /** The last search for free land around it found none. */
  landless: boolean;
  /** Index into RANKS. */
  rank: number;
  readonly stock: Float32Array;
  /** What a unit of each good costs here, in worth and without the price level; and that level: how dear everything has become. */
  readonly prices: Float32Array;
  level: number;
  /** Tiles of dry land it holds, from the last survey. */
  tiles: number;
  /** Money in the chest of the town; what all its families own, and the richest and the poorest tenth of them on average. */
  coffer: number;
  /** Taxes gathered since the state last sent for them; what the laws of the state change here; what people think of it, -100..100. */
  taxed: number;
  knobs: Float32Array;
  mood: number;
  wealth: number;
  richest: number;
  poorest: number;
  /** Share of the goods people want beside food that they could buy last. */
  comfort: number;
  /** What the town owes, and how far it is trusted to pay, 0..1. */
  debts: number;
  trust: number;
  /** Clean streets and water, care for the sick, joy and pride, 0..1: what public buildings do. */
  clean: number;
  care: number;
  joy: number;
  /** Share of the grown people who can read. */
  letters: number;
  /** The feast that is held right now (FEASTS, -1 = none), the tick of the last one, and the day of the year on which a rescue is remembered (-1 = there was none). */
  feast: number;
  feasted: number;
  feasts: number;
  rescueDay: number;
  /** Years for which two peoples have lived here side by side, neither of them the smaller one. */
  blend: number;
  /** Young horses nobody can ride yet, and how well the horses are kept, 0..1. */
  foals: number;
  mettle: number;
  pride: number;
  /** Why people settled here. */
  site: ReadonlyArray<Reason<SiteKey>>;
  /** Goods won and used in the last four seasons, and what this season has added so far. */
  readonly won: Float32Array;
  readonly used: Float32Array;
  readonly winning: Float32Array;
  readonly using: Float32Array;
  /** Those four seasons one by one: a harvest must not look like a habit. */
  readonly past: Float32Array;
  /** What a year's air lets its fields bring, compared with mild land; looked up once per season. */
  climate: number;
  /** What its people think of the one on the throne, for what they have lived through under them: -100..100 on average. */
  remembers: number;
  /** Families that have come from other towns by themselves, and gone there. */
  come: number;
  gone: number;
  /** What it remembers of floods; null = it has never seen one, or nobody knows of it any more. */
  high: HighWater | null;
  /** How full its basin is, 0..1. */
  basin: number;
  /** Seasons written down so far. */
  seasons: number;
  /** Counted anew with every census. Slots of the pool are only valid until the next birth. */
  readonly members: number[];
  readonly buildings: Building[];
  /** Pieces of the city wall, and the line it is meant to follow. */
  readonly walls: Building[];
  ring: Ring | null;
  /** Pieces of it that nobody has begun, and goods all building sites wait for. */
  unbuilt: number;
  readonly due: Float32Array;
  /** Couples who could have a child right now. */
  couples: number;
  /** Grown people; everybody who can learn a trade; children old enough to help. */
  adults: number;
  hands: number;
  helpers: number;
  /** People by trade, and how many of each are wanted. */
  readonly jobs: Uint16Array;
  /** How many of them have mastered it. */
  readonly masters: Uint16Array;
  readonly wanted: Uint16Array;
  /** Beds and storage that stand. */
  beds: number;
  foodRoom: number;
  goodsRoom: number;
  births: number;
  deaths: number;
  /** Share of the people with good tools, and with good weapons, 0..1. */
  equipped: number;
  armed: number;
  /** How well its soldiers are trained, 0..1. */
  drill: number;
  /** Tick until which everybody is on their guard, and from which it may send out warriors again. */
  alarm: number;
  nextRaid: number;
  /** The nearest tile of ore, and of gold or gems, on its land; -1 = none is known. */
  ore: number;
  gold: number;
  /** A dry tile at the water where a pier could stand, or -1. */
  shore: number;
  /** Everybody is starving. */
  famine: boolean;
  /** Tick at which that began. */
  starving: number;
  /** People with a cough, by the last count; the plague most of them have (0 = none); tick since which strangers are locked out (0 = they are not). */
  sick: number;
  plague: number;
  locked: number;
  /** Visits of traders from other cities so far. */
  visits: number;
  /** What people do to each other here. */
  readonly wrongs: Ledger;
  /** Burning tiles close to home. */
  readonly flames: number[];
  /** Tick since which nobody lives here; 0 = somebody does. */
  emptySince: number;
  /** People from beyond the horizon who came to stay, and the tick from which another one may come. */
  strangers: number;
  nextStranger: number;
}

export function newCity(id: number, race: number, name: string, x: number, y: number, tick: number): City {
  return {
    id, race, name, x, y, founded: tick, realm: 0, color: 0, held: 0, loyalty: LOYALTY.start, grief: '', taken: 0, before: 0, culture: 0, customs: new Map(), apart: 0, faith: 0, creeds: new Map(), strain: 0, way: WAYS[race], tiles: 0, wrongs: newLedger(), era: 0, ages: new Uint8Array(LORES.length), nextTrek: 0, landless: false, rank: 0,
    stock: new Float32Array(GOODS.length),
    won: new Float32Array(GOODS.length), used: new Float32Array(GOODS.length),
    winning: new Float32Array(GOODS.length), using: new Float32Array(GOODS.length),
    past: new Float32Array(GOODS.length * 8), climate: 1, remembers: 0, come: 0, gone: 0, high: null, basin: 0, seasons: 0,
    members: [], buildings: [], walls: [], ring: null, unbuilt: 0, due: new Float32Array(GOODS.length), couples: 0, adults: 0, hands: 0, helpers: 0,
    prices: Float32Array.from(COMMERCE.price), level: 1, coffer: 0, taxed: 0, knobs: Float32Array.from(PLAIN), mood: 0, wealth: 0, richest: 0, poorest: 0, comfort: 0.5, debts: 0, trust: 1,
    clean: 1, care: 0, joy: 0, pride: 0, letters: 0, feast: -1, feasted: -TICKS_PER_YEAR * 9, feasts: 0, rescueDay: -1, blend: 0, foals: 0, mettle: 1, site: [],
    jobs: new Uint16Array(JOBS.length), masters: new Uint16Array(JOBS.length), wanted: new Uint16Array(JOBS.length),
    beds: 0, foodRoom: 0, goodsRoom: 0, births: 0, deaths: 0, equipped: 0, armed: 0, drill: 0, alarm: 0, nextRaid: 0, ore: -1, gold: -1, shore: -1, famine: false, starving: 0, sick: 0, plague: 0, locked: 0, visits: 0, flames: [], emptySince: 0, strangers: 0, nextStranger: 0,
  };
}

/** The way of life of its people. */
export const wayOf = (c: City): Way => c.way;

/** Tiles around the plaza where people work. */
export const radiusOf = (c: City): number => Math.min(CITY.radiusMost, CITY.radius + CITY.radiusPerHead * Math.sqrt(c.members.length));

export const isFood = (good: number): boolean => good < FOODS;

/** All food in store. */
export function foodOf(c: City): number {
  let sum = 0;
  for (let g = 0; g < FOODS; g++) sum += c.stock[g];
  return sum;
}

/** Food won, and eaten, in the last year. */
export function wonFood(c: City): number {
  let sum = 0;
  for (let g = 0; g < FOODS; g++) sum += c.won[g];
  return sum;
}

export function usedFood(c: City): number {
  let sum = 0;
  for (let g = 0; g < FOODS; g++) sum += c.used[g];
  return sum;
}

/** Everything else in store. */
export function goodsOf(c: City): number {
  let sum = 0;
  for (let g = FOODS; g < c.stock.length; g++) sum += c.stock[g];
  return sum;
}

/** Food one grown person of a race eats per year. */
export const appetite = (race: number): number => 1 / (DEFS[race + FIRST_RACE].hungerYears * CITY.meal);

/** Food the whole settlement eats per year. */
export function hungerOf(c: City): number {
  return appetite(c.race) * (c.adults + (c.members.length - c.adults) * CITY.child);
}

/** Puts goods into store; what does not fit is lost. */
export function store(c: City, good: number, amount: number): void {
  const room = isFood(good) ? c.foodRoom - foodOf(c) : c.goodsRoom - goodsOf(c);
  const kept = Math.max(0, Math.min(amount, room));
  c.stock[good] += kept;
  c.winning[good] += kept;
}

/** Takes goods out of store. Returns how much there was. */
export function take(c: City, good: number, amount: number): number {
  const got = Math.min(amount, c.stock[good]);
  c.stock[good] -= got;
  c.using[good] += got;
  return got;
}

/** A meal from whatever there is most of. */
export function serve(c: City, amount: number): number {
  let got = 0;
  for (let n = 0; n < FOODS && got < amount; n++) {
    let best = 0;
    for (let g = 1; g < FOODS; g++) if (c.stock[g] > c.stock[best]) best = g;
    got += take(c, best, amount - got);
  }
  return got;
}

/** The nearest place that keeps this kind of goods, or null: then they are piled up on the plaza. */
export function storageFor(c: City, good: number, x: number, y: number): Building | null {
  const food = isFood(good);
  let best: Building | null = null;
  let bestD = Infinity;
  for (const b of c.buildings) {
    if (b.stand !== STAND.whole || (food ? BUILDING_DEFS[b.type].food : BUILDING_DEFS[b.type].goods) === 0) continue;
    const d = (b.x + b.w / 2 - x) ** 2 + (b.y + b.h - y) ** 2;
    if (d >= bestD) continue;
    best = b;
    bestD = d;
  }
  return best;
}

export function rankFor(people: number, before: number): number {
  let rank = 0;
  for (let r = 1; r < RANKS.length; r++) if (people >= RANKS[r].people) rank = r;
  // A town stays a town through a few bad years.
  return rank < before && people > RANKS[before].people * 0.7 ? before : rank;
}

export const doorX = (world: World, b: Building): number => (b.door % world.w) + 0.5;
export const doorY = (world: World, b: Building): number => ((b.door / world.w) | 0) + 0.3;
