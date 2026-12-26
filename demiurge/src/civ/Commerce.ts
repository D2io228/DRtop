import { COMMERCE, FOODS, GOOD, GOODS, KNOWLEDGE, LESSON, PACTS, RELATION } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { store, take, wayOf, type City } from './City';
import { remember } from '../realm/Memory';
import { shunned } from '../plague/Quarantine';
import { atOdds } from './Grudges';
import { learn, meet, witOf } from './Knowledge';
import { lackOf, spareOf } from './Supply';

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

/** The most valuable load that `from` can spare and `to` lacks; -1 if there is none. */
function bestLoad(from: City, to: City, credit: number, bag: number): { good: number; amount: number; worth: number } | null {
  let best: { good: number; amount: number; worth: number } | null = null;
  for (let g = 0; g < GOODS.length; g++) {
    if (g === GOOD.gold) continue;
    const amount = Math.min(spareOf(from, g), lackOf(to, g), bag, credit / price[g]);
    if (amount < LEAST * Math.min(1, 2 / price[g])) continue;
    const worth = amount * price[g] * (g < FOODS && to.famine ? COMMERCE.mercy : 1);
    if (!best || worth > best.worth) best = { good: g, amount, worth };
  }
  return best;
}

/** What a trader of a city carries. */
const bagOf = (c: City): number => BAG * wayOf(c).trading;
/** Gold that can be spent: some never let go of it. */
const purseOf = (c: City): number => (wayOf(c).hoards ? 0 : c.stock[GOOD.gold]);

/** A trip to one other city. Kin share what they have; strangers pay with goods or gold. */
export function dealWith(s: Sim, c: City, o: City): Deal | null {
  const kin = c.realm === o.realm;
  const load = bagOf(c);
  const back = bestLoad(o, c, Infinity, load);
  let out = bestLoad(c, o, kin ? Infinity : (back?.worth ?? 0) + purseOf(o) * COIN, load);
  let gain = back?.worth ?? 0;
  if (!out && back && !kin) {
    // Nothing to barter with: then gold must do.
    const coins = Math.min(purseOf(c), back.worth / COIN, load);
    if (coins < 1) return null;
    out = { good: GOOD.gold, amount: coins, worth: 0 };
    gain = Math.min(gain, coins * COIN);
  }
  if (!out && !back) return null;
  const bond = kin ? RELATION.peace : s.diplomacy.relation(c.realm, o.realm);
  // Among friends there are no tolls.
  const favor = bond === RELATION.trade || bond === RELATION.alliance || bond === RELATION.vassal ? PACTS.bonus : 1;
  const worth = ((out?.worth ?? 0) + gain) * favor - s.routes.between(s, c, o) * COMMERCE.perTile;
  return worth <= 0 ? null : { city: o.id, good: out?.good ?? -1, amount: out?.amount ?? 0, worth };
}

/** Do people of two kingdoms trade at all? */
const deals = (s: Sim, a: number, b: number): boolean => !atOdds(s, a, b) && s.diplomacy.relation(a, b) !== RELATION.war;

/** Cities a trader can walk to. */
export function* partners(s: Sim, c: City): Generator<City> {
  const { world } = s;
  const land = world.landmass[world.at(c.x, c.y)];
  for (const o of s.cities.list) {
    if (o !== c && o.members.length > 0 && !shunned(c, o) && Math.hypot(o.x - c.x, o.y - c.y) <= COMMERCE.reach && world.landmass[world.at(o.x, o.y)] === land && deals(s, c.realm, o.realm) && s.routes.between(s, c, o) <= COMMERCE.reach) yield o;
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

/** Hands over a load at the market of `o` and picks what goes home; `wit` = what a good or a poor trader makes of its price. Both sides learn from it. Returns it, or null for empty hands. */
export function bargain(s: Sim, c: City, o: City, good: number, amount: number, wit = 0): { good: number; amount: number } | null {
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
  const back = bestLoad(o, c, credit, bagOf(c));
  if (back) return { good: back.good, amount: take(o, back.good, back.amount) };
  if (kin || good === GOOD.gold) return null;
  const coins = take(o, GOOD.gold, Math.min(credit / COIN, bagOf(c), purseOf(o)));
  return coins > 0 ? { good: GOOD.gold, amount: coins } : null;
}
