import { COINS, GOOD, MARKET, MINT, MONEY, RACES, TEMPER, TICKS_PER_YEAR } from '../engine/config';
import { hash2 } from '../engine/Rng';
import type { Sim } from '../engine/Sim';
import type { Kingdom } from '../civ/Kingdoms';
import { take, type City } from '../civ/City';
import { moneyOf } from './Market';
import { rateOf } from './Wages';

const COINED = MONEY.indexOf('coins');
const OWN = MONEY.indexOf('currency');

/** Where new money comes from: goods while people swap, gold as soon as they count coins, and less gold per coin when a ruler needs more than there is. */
export function mint(s: Sim, c: City): void {
  const stage = moneyOf(c);
  const heads = c.members.length;
  if (stage < COINED) {
    const lacks = MARKET.norm * heads - c.coffer - c.wealth;
    if (lacks > 0) c.coffer += lacks * MARKET.kind;
    return;
  }
  const gold = take(c, GOOD.gold, c.stock[GOOD.gold] * MINT.share);
  c.coffer += gold * MINT.worth;
  const k = s.kingdoms.get(c.realm);
  if (!k || k.capital !== c.id || stage < OWN) {
    // Without any gold in the land old coins, copper and promises do.
    const lacks = MARKET.norm * MARKET.levels[0] * 1.6 * heads - c.coffer - c.wealth;
    if (lacks > 0) c.coffer += lacks * MARKET.kind;
    return;
  }
  if (k.coin === '') strike(s, k, c);
  debase(s, k, c);
}

/** A kingdom gets coins of its own, and they get a name. */
function strike(s: Sim, k: Kingdom, c: City): void {
  const names = COINS[RACES[k.race].key];
  const taken = new Set(s.kingdoms.list.map(({ coin }) => coin));
  const first = hash2(k.id, k.race, 0x3c1) % names.length;
  k.coin = names.map((_, n) => names[(first + n) % names.length]).find((name) => !taken.has(name)) ?? names[first];
  s.events.emit('realm.coined', 2, { realm: k.id, name: k.name, coin: k.coin }, c.x, c.y);
}

/** Wars and empty chests lead rulers into temptation: more coins out of the same gold. */
function debase(s: Sim, k: Kingdom, c: City): void {
  if (rateOf(c) > MINT.need || s.tick < k.debased + TICKS_PER_YEAR * 2) return;
  const ruler = s.folk.get(k.ruler?.person ?? 0);
  if (!ruler || (s.diplomacy.wars(k.id) === 0 && ruler.temper[TEMPER.greed] < MINT.greed)) return;
  k.debased = s.tick;
  for (const town of s.cities.list) if (town.realm === k.id) town.coffer += (town.coffer + town.wealth) * MINT.debase;
  s.market.count.debased++;
  s.events.emit('realm.debased', 1, { realm: k.id, name: k.name, ruler: ruler.name, person: ruler.id, coin: k.coin }, c.x, c.y);
}
