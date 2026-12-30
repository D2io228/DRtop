import { gapOf } from '../economy/Market';
import { BULKY, CITY, COMMERCE, FOODS, GOOD, GOODS, KNOWLEDGE, LEAGUE, LESSON, PACTS, RELATION, TRADE_ROUTE } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { foodOf, goodsOf, hungerOf, isFood, store, take, wayOf, type City } from './City';
import { remember } from '../realm/Memory';
import { shunned } from '../plague/Quarantine';
import { atOdds } from './Grudges';
import { learn, meet, witOf } from './Knowledge';
import { goalOf, lackOf, spareOf } from './Supply';
import { boon } from '../science/Fields';

const { price, bag: BAG, least: LEAST } = COMMERCE;
const COIN = price[GOOD.gold];

/** What a trader would take to another city, and what the trip is worth. */
export interface Deal {
  city: number;
  /** Goods to carry there; -1 = go with empty hands and fetch something. */
  good: number;
  amount: number;
  worth: number;
}

/** How goods travel. */
/** What fits in, and the share of it that is left for bulky goods (all, if nothing is said). */
export interface Room {
  readonly bag: number;
  readonly bulk?: number;
}

export interface Carrier extends Room {
  /** The worth the way costs. */
  readonly toll: number;
  /** A standing route: there people also buy what they do not need, and somebody waits for them. */
  readonly keen: boolean;
  /** Points for a partner they are used to. */
  readonly habit: number;
}

/** What people like to have although they do not lack it, as long as the others have clearly more of it. */
function fancyOf(from: City, to: City, good: number): number {
  const { fill, more, food } = TRADE_ROUTE.wares;
  const [ours, theirs] = [from.stock[good] / Math.max(1, from.members.length), to.stock[good] / Math.max(1, to.members.length)];
  if (theirs > ours * 0.7) return 0;
  const evenly = ((ours - theirs) / 2) * to.members.length;
  if (isFood(good)) return Math.max(0, Math.min(evenly, to.foodRoom - foodOf(to), hungerOf(to) * CITY.reserve * food - foodOf(to)));
  return Math.max(0, Math.min(evenly, to.goodsRoom * 0.95 - goodsOf(to), goalOf(to, good) * fill + more - to.stock[good]));
}

interface Load {
  good: number;
  amount: number;
  /** By usual prices, and by what it brings in this trip. */
  worth: number;
  gain: number;
}

/** The most valuable load that `from` can spare and `to` lacks, or null if there is none. `not` = what comes the other way. */
function bestLoad(from: City, to: City, credit: number, { bag, bulk = 1 }: Room, keen = false, not = -1): Load | null {
  let best: Load | null = null;
  for (let g = 0; g < GOODS.length; g++) {
    if (g === GOOD.gold || (keen && g === not)) continue;
    const amount = Math.min(spareOf(from, g), keen ? Math.max(lackOf(to, g), fancyOf(from, to, g)) : lackOf(to, g), BULKY.has(g) ? bag * bulk : bag, credit / price[g]);
    if (amount < LEAST * Math.min(1, 2 / price[g])) continue;
    const worth = amount * price[g] * (g < FOODS && to.famine ? COMMERCE.mercy : 1);
    // Cheap here and dear there: that is what traders live on.
    const gain = worth * gapOf(from, to, g);
    if (!best || gain > best.gain) best = { good: g, amount, worth, gain };
  }
  return best;
}

/** What a trader of a city carries. */
export const bagOf = (c: City): number => BAG * wayOf(c).trading;
/** One trader with a bag, on foot; with a standing route there and time for it, a caravan. */
const onFoot = (s: Sim, c: City, o: City): Carrier => s.trade.caravan(s, c, o) ?? { bag: bagOf(c) * s.companies.bag(c.id), toll: s.routes.between(s, c, o) * COMMERCE.perTile, keen: false, habit: s.trade.known(s, c, o) };
/** Gold that can be spent: some never let go of it. */
const purseOf = (c: City): number => (wayOf(c).hoards ? 0 : c.stock[GOOD.gold]);

/** A trip to one other city. Kin share what they have; strangers pay with goods or gold. */
export function dealWith(s: Sim, c: City, o: City, how = onFoot(s, c, o)): Deal | null {
  const kin = c.realm === o.realm;
  const { keen } = how;
  const back = bestLoad(o, c, Infinity, how, keen);
  let out = bestLoad(c, o, kin ? Infinity : (back?.worth ?? 0) + purseOf(o) * COIN, how, keen, back?.good);
  let gain = back?.gain ?? 0;
  if (!out && back && !kin) {
    // Nothing to barter with: then gold must do.
    const coins = Math.min(purseOf(c), back.worth / COIN, how.bag);
    if (coins < 1) return null;
    out = { good: GOOD.gold, amount: coins, worth: 0, gain: 0 };
    gain = Math.min(gain, coins * COIN);
  }
  if (!out && !back) return null;
  const bond = kin ? RELATION.peace : s.diplomacy.relation(c.realm, o.realm);
  // Among friends there are no tolls.
  const favor = s.leagues.together(c.id, o.id) ? LEAGUE.bonus : FAVORED.has(bond) || s.companies.housed(c.id, o.id) ? PACTS.bonus : 1;
  const worth = ((out?.gain ?? 0) + gain) * favor + how.habit - how.toll;
  return worth <= 0 ? null : { city: o.id, good: out?.good ?? -1, amount: out?.amount ?? 0, worth };
}

/** Do people of two kingdoms trade at all? */
export function deals(s: Sim, a: number, b: number): boolean {
  const kind = s.diplomacy.relation(a, b);
  return kind !== RELATION.war && kind !== RELATION.embargo && !atOdds(s, a, b);
}

/** Has the league of one town closed its markets to the crown of the other? */
export const barred = (s: Sim, c: City, o: City): boolean => s.leagues.shuns(s, c.id, o.realm) || s.leagues.shuns(s, o.id, c.realm);

/** Partners: whoever has signed something with somebody. */
export const FAVORED: ReadonlySet<number> = new Set([RELATION.trade, RELATION.alliance, RELATION.vassal, RELATION.defense, RELATION.crowns]);

/** How far traders go on foot: the better their maps, the farther. */
export const reachOf = (c: City): number => COMMERCE.reach * boon(c.ages, 'maps');

/** Cities a trader can walk to. Those beyond the sea are the business of ships (`trade/Overseas`). */
export function* partners(s: Sim, c: City): Generator<City> {
  const { world } = s;
  const land = world.landmass[world.at(c.x, c.y)];
  for (const o of s.cities.list) {
    if (o !== c && o.members.length > 0 && !shunned(c, o) && Math.hypot(o.x - c.x, o.y - c.y) <= reachOf(c) && world.landmass[world.at(o.x, o.y)] === land && deals(s, c.realm, o.realm) && !barred(s, c, o) && s.routes.between(s, c, o) <= COMMERCE.reach) yield o;
  }
}

/** The best of all trips, or null when nobody has anything the others need. */
export function bestDeal(s: Sim, c: City): Deal | null {
  let best: Deal | null = null;
  for (const o of partners(s, c)) {
    const deal = dealWith(s, c, o);
    if (deal && (!best || deal.worth > best.worth)) best = deal;
  }
  return best;
}

/** Hands over a load at the market of `o` and picks what goes home; `wit` = what a good or a poor trader makes of its price. Both sides learn from it. `room` = what fits in on the way back; `keen` = a standing route. Returns it, or null for empty hands. */
export function bargain(s: Sim, c: City, o: City, good: number, amount: number, wit = 0, room: Room = { bag: bagOf(c) }, keen = false): { good: number; amount: number } | null {
  if (amount > 0) store(o, good, amount);
  c.visits++;
  o.visits++;
  const kin = c.realm === o.realm;
  const [here, there] = [s.kingdoms.get(c.realm), s.kingdoms.get(o.realm)];
  meet(here, there);
  remember(here, there, 'trade');
  remember(there, here, 'trade');
  for (const k of kin ? [here] : [here, there]) if (k) learn(s, k, LESSON.trade, (kin ? KNOWLEDGE.kin : KNOWLEDGE.journey) * witOf(k) * (1 + wit));
  const credit = kin ? Infinity : amount * price[good] * (1 + wit);
  const back = bestLoad(o, c, credit, room, keen, amount > 0 ? good : -1);
  if (back) return { good: back.good, amount: take(o, back.good, back.amount) };
  if (kin || good === GOOD.gold) return null;
  const coins = take(o, GOOD.gold, Math.min(credit / COIN, room.bag, purseOf(o)));
  return coins > 0 ? { good: GOOD.gold, amount: coins } : null;
}
