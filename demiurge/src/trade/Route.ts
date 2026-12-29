import { GOODS, ICE, RELATION, ROAD, TICKS_PER_YEAR, TRADE_GAIN, TRADE_ROUTE, WATER } from '../engine/config';
import type { City } from '../civ/City';
import { onBridge } from '../physics/Wading';
import type { Sim } from '../engine/Sim';
import type { Reason } from '../realm/Opinions';
import { worthOfLoad } from '../civ/Plunder';

/** Goods that go one way on a route, by GOOD: this year so far, and per year. */
export interface Flow {
  readonly now: Float32Array;
  readonly pace: Float32Array;
}

/** What keeps the gates closed for a while, and why a route has come to its end. */
export type HaltKey = 'plague' | 'siege' | 'blockade';
export type EndKey = 'war' | 'grudge' | 'embargo' | 'robbed' | 'idle' | 'gone' | 'way' | 'harbor' | HaltKey;

/** Two towns that trade with each other as a matter of course. */
export interface TradeRoute {
  readonly id: number;
  /** Numbers of the two towns, the older one first, and their names when it was opened. */
  readonly a: number;
  readonly b: number;
  readonly names: readonly [string, string];
  /** By ship, or on foot. */
  readonly sea: boolean;
  readonly since: number;
  /** What goes from `a` to `b`, and back. */
  readonly there: Flow;
  readonly back: Flow;
  /** Worth of all that: this year, and per year. */
  now: number;
  pace: number;
  /** Years that are in the books, journeys, the tick of the last one, and when a caravan or a ship last left each town. */
  years: number;
  trips: number;
  last: number;
  readonly left: [number, number];
  /** Gold it has earned, knowledge it has passed on, people it has won for a faith, and the sicknesses that came this way. */
  gold: number;
  lessons: number;
  souls: number;
  readonly ills: Array<{ readonly plague: number; readonly name: string; readonly tick: number }>;
  /** When travellers were robbed, latest last. */
  readonly robbed: number[];
  /** What closes it right now, and since when. */
  halt: HaltKey | null;
  haltedAt: number;
  /** The way itself: x and y of its marks, in tiles, from `a` to `b`; how long it is; how much of it is road; when it was looked at. */
  way: Float32Array;
  length: number;
  paved: number;
  /** Rivers on it that no cart gets across, because there is no bridge. */
  fords: number;
  surveyed: number;
  /** The map of the seas it was drawn from. */
  chart: number;
  /** Counts the changes of the way: whoever draws it looks here. */
  version: number;
}

const flow = (): Flow => ({ now: new Float32Array(GOODS.length), pace: new Float32Array(GOODS.length) });

export function newRoute(id: number, a: City, b: City, sea: boolean, tick: number): TradeRoute {
  return {
    id, a: a.id, b: b.id, names: [a.name, b.name], sea, since: tick, there: flow(), back: flow(), now: 0, pace: 0, years: 0, trips: 0, last: tick, left: [-TICKS_PER_YEAR * 9, -TICKS_PER_YEAR * 9],
    gold: 0, lessons: 0, souls: 0, ills: [], robbed: [], halt: null, haltedAt: 0, way: new Float32Array(0), length: 0, paved: 0, fords: 0, surveyed: -Infinity, chart: -1, version: 0,
  };
}

/** Years since a route was opened. */
export const ageOf = (route: Pick<TradeRoute, 'since'>, tick: number): number => (tick - route.since) / TICKS_PER_YEAR;

/** A year is over: what a route is worth is what it brings in a year, and habits of the last ones count too. */
export function closeBooks(route: TradeRoute): void {
  // The mean of the first years, and later one that slowly forgets.
  const share = Math.max(TRADE_ROUTE.weight, 1 / (route.years + 1));
  route.years++;
  for (const { now, pace } of [route.there, route.back]) {
    for (let g = 0; g < now.length; g++) {
      pace[g] += (now[g] - pace[g]) * share;
      if (pace[g] < 0.05) pace[g] = 0;
      now[g] = 0;
    }
  }
  route.pace += (route.now - route.pace) * share;
  route.now = 0;
}

/** What it brings per year, as far as one can tell: in its first year, what it has brought so far. */
export const worthOf = (route: TradeRoute): number => (route.years === 0 ? route.now : route.pace);
export const amountOf = (route: TradeRoute, { now, pace }: Flow, good: number): number => (route.years === 0 ? now[good] : pace[good]);

/** The goods of one direction, the most valuable first: numbers of GOODS. */
export function goodsOn(route: TradeRoute, flow: Flow): number[] {
  const list: number[] = [];
  for (let g = 0; g < GOODS.length; g++) if (amountOf(route, flow, g) >= 0.5) list.push(g);
  return list.sort((x, y) => worthOfLoad(y, amountOf(route, flow, y)) - worthOfLoad(x, amountOf(route, flow, x)));
}

/** The good that is worth most on a route, or -1. */
export function bestGood(route: TradeRoute): number {
  let best = -1;
  let most = 0;
  for (let g = 0; g < GOODS.length; g++) {
    const worth = worthOfLoad(g, amountOf(route, route.there, g) + amountOf(route, route.back, g));
    if (worth <= most) continue;
    most = worth;
    best = g;
  }
  return best;
}

/** Kinds of goods that travel on it. */
function kindsOn(route: TradeRoute): number {
  let n = 0;
  for (let g = 0; g < GOODS.length; g++) if (route.there.now[g] + route.there.pace[g] + route.back.now[g] + route.back.pace[g] >= 0.5) n++;
  return n;
}

export type GainKey = 'base' | 'age' | 'far' | 'goods' | 'roads' | 'pact' | 'sea';

/** Itemized: the gold a full journey on this route earns each of the two towns. */
export function gainOf(s: Sim, route: TradeRoute, a: City, b: City): Array<Reason<GainKey>> {
  const { age, far, goods, roads, pact, sea } = TRADE_GAIN;
  const list: Array<Reason<GainKey>> = [{ key: 'base', points: TRADE_GAIN.base }];
  const add = (key: GainKey, points: number): void => {
    if (points >= 0.05) list.push({ key, points });
  };
  add('age', Math.min(age.most, ageOf(route, s.tick) * age.each));
  add('far', Math.min(far.most, route.length * far.each));
  add('goods', Math.min(goods.most, Math.max(0, kindsOn(route) - 1) * goods.each));
  if (route.sea) add('sea', sea);
  else add('roads', route.paved * roads);
  const bond = a.realm === b.realm ? RELATION.peace : s.diplomacy.relation(a.realm, b.realm);
  if (bond === RELATION.trade || bond === RELATION.alliance || bond === RELATION.vassal) add('pact', pact);
  return list;
}

/** Gold a town can make use of; the rest would only lie around. */
export const richFrom = (c: City): number => TRADE_GAIN.rich.base + c.members.length * TRADE_GAIN.rich.perHead;

/** Share of a way that is road: a beaten path counts half. */
export function pavedOf(s: Sim, way: Float32Array): number {
  const { world } = s;
  let sum = 0;
  for (let k = 0; k < way.length; k += 2) {
    const tile = world.at(way[k], way[k + 1]);
    if (tile >= 0) sum += world.road[tile] === ROAD.none ? 0 : world.road[tile] === ROAD.path ? 0.5 : 1;
  }
  return way.length === 0 ? 0 : sum / (way.length / 2);
}

/** Rivers a way leads through without a bridge, or ice that would carry a cart. */
export function fordsOf(s: Sim, way: Float32Array): number {
  const { world } = s;
  let n = 0;
  let wet = false;
  for (let k = 0; k < way.length; k += 2) {
    const tile = world.at(way[k], way[k + 1]);
    const ford = tile >= 0 && world.water[tile] === WATER.river && world.ice[tile] < ICE.bears && !onBridge(world, tile);
    if (ford && !wet) n++;
    wet = ford;
  }
  return n;
}

/** Length of a line in tiles. */
export function lengthOf(way: Float32Array): number {
  let sum = 0;
  for (let k = 2; k < way.length; k += 2) sum += Math.hypot(way[k] - way[k - 2], way[k + 1] - way[k - 1]);
  return sum;
}
