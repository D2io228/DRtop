import { SHIP_DEFS, BOAT_HARM, CITY, FIRST_RACE, GOOD, JOB, secondsToTicks, SECONDS_PER_YEAR, THINK_EVERY, VOYAGE } from '../engine/config';
import { appetite, foodOf, hungerOf, store, take, type City } from '../civ/City';
import { deals } from '../civ/Commerce';
import type { Sim } from '../engine/Sim';
import { shunned } from '../plague/Quarantine';
import { LEG, type Voyage } from '../trade/Merchants';
import { bestVoyage } from '../trade/Overseas';
import { haggle } from '../trade/Stall';
import { harborOf } from '../trade/Survey';
import { mate } from './Crews';
import type { Duty } from './Duties';
import { ORDER } from './Fleet';
import { dares, threatAt } from './Harm';
import type { Harbor } from './Harbors';
import { goHome, sendTo } from './Orders';
import { rest } from './Sailing';

const HAGGLE = secondsToTicks(VOYAGE.haggle);
/** Tiles that keep two ships at anchor apart. */
const APART = 2.6;

/** Goods go over the rail, crate by crate; `into` = on board. True when all of them are where they belong. */
function crane(s: Sim, b: number, goal: number): boolean {
  const { fleet } = s.boats;
  const { load, x, y } = fleet;
  if (Math.abs(load[b] - goal) < 0.01) return true;
  const step = Math.max(-VOYAGE.crane, Math.min(VOYAGE.crane, goal - load[b]));
  load[b] += step;
  s.effects.sound('stow', x[b], y[b], 0.6, step > 0 ? 0.9 : 1.15);
  if (((s.tick / THINK_EVERY) & 1) === 0) s.effects.burst('dust', x[b], y[b], 0.3, 0.6);
  return Math.abs(load[b] - goal) < 0.01;
}

/** A place at anchor before a harbor that nobody lies in: near the gate first. */
function anchorage(s: Sim, b: number, harbor: Harbor): { x: number; y: number } {
  const { fleet } = s.boats;
  for (const place of harbor.roads) {
    let taken = false;
    for (let k = 0; k < fleet.count && !taken; k++) taken = k !== b && fleet.alive[k] === 1 && Math.hypot(fleet.x[k] - place.x, fleet.y[k] - place.y) < APART;
    if (!taken) return place;
  }
  return harbor;
}

/** Whoever speaks for the ship: a trader if there is one on board. */
export function merchantOf(s: Sim, b: number): number {
  const { fleet } = s.boats;
  let first = -1;
  for (let seat = 0; seat < fleet.crew[b]; seat++) {
    const i = mate(s, b, seat);
    if (i < 0) continue;
    if (s.animals.pool.job[i] === JOB.trader) return i;
    if (first < 0) first = i;
  }
  return first;
}

/** Years a ship needs for so many tiles, with bread to spare. */
const yearsFor = (model: number, tiles: number): number => tiles / (SHIP_DEFS[model].speed * VOYAGE.slow) / SECONDS_PER_YEAR + VOYAGE.spare;

/** Bread from the stores of a town for so many years at sea, for everybody on board. */
function victual(s: Sim, b: number, city: City, years: number): void {
  const { fleet } = s.boats;
  const { pool } = s.animals;
  for (let seat = 0; seat < fleet.crew[b]; seat++) {
    const i = mate(s, b, seat);
    if (i < 0) continue;
    let need = years * appetite(pool.species[i] - FIRST_RACE) - pool.rations[i];
    for (let g = 0; g < GOOD.wood && need > 0; g++) {
      const got = take(city, g, need);
      pool.rations[i] += got;
      need -= got;
    }
  }
}

/** Can they still go there? */
const welcome = (s: Sim, c: City, o: City | null): o is City => o !== null && o.members.length > 0 && !shunned(c, o) && deals(s, c.realm, o.realm) && !s.sieges.of(o.id)?.shut;

function begin(s: Sim, b: number, city: City, harbor: Harbor): Voyage | null | undefined {
  const { fleet } = s.boats;
  const best = bestVoyage(s, city, harbor, SHIP_DEFS[fleet.model[b]].hold);
  if (!best) return best;
  if (best.deal.worth < VOYAGE.least) return null;
  const { city: to, good, amount } = best.deal;
  const voyage: Voyage = { from: city.id, to, name: best.port.city.name, leg: LEG.load, good: Math.max(0, good), amount: good < 0 ? 0 : amount, purse: 0, until: 0 };
  s.trade.merchants.voyages.set(fleet.handle(b), voyage);
  fleet.good[b] = voyage.good;
  fleet.load[b] = 0;
  const route = s.trade.between(city.id, to);
  if (route) route.left[route.a === city.id ? 0 : 1] = s.tick;
  return voyage;
}

/** The trip is off: everything back into the store. */
function giveUp(s: Sim, b: number, city: City): void {
  const { fleet } = s.boats;
  store(city, fleet.good[b], fleet.load[b]);
  fleet.load[b] = 0;
  s.trade.merchants.voyages.delete(fleet.handle(b));
}

/** Merchants: goods on board, over the sea, a bargain at the other quay, and home with what they got for it. */
export const trading: Duty = {
  setOut(s, b) {
    const { fleet, harbors, ways } = s.boats;
    const city = s.cities.get(fleet.city[b]);
    const harbor = harbors.of(s, fleet.dock[b]);
    // A storm: what is on board already stays there, and the crew goes home until it is over.
    if (!city || !harbor || threatAt(s, harbor.x, harbor.y) > BOAT_HARM.rough) return false;
    let voyage = s.trade.merchants.of(s, b);
    if (!voyage) {
      const fresh = begin(s, b, city, harbor);
      if (!fresh) return fresh === undefined ? null : false;
      voyage = fresh;
    }
    const other = s.cities.get(voyage.to);
    const port = other && harborOf(s, other);
    if (!port || !welcome(s, city, other) || s.sieges.of(city.id)) {
      giveUp(s, b, city);
      return false;
    }
    const before = fleet.load[b];
    const full = crane(s, b, voyage.amount);
    if (fleet.load[b] > before) {
      const wanted = fleet.load[b] - before;
      const got = take(city, voyage.good, wanted);
      // Somebody at home has used it in the meantime.
      if (got < wanted) voyage.amount = fleet.load[b] = before + got;
    }
    if (!full) return null;
    // The way there and back, as the ship goes.
    const course = ways.toward(harbor.gate);
    if (!course) return null;
    const far = ways.length(course, port.x, port.y);
    if (!Number.isFinite(far)) {
      giveUp(s, b, city);
      return false;
    }
    // In the lee of the land it may be calm while the open sea is not.
    if (!dares(s, fleet.model[b], harbor.x, harbor.y, port.x, port.y)) return false;
    victual(s, b, city, yearsFor(fleet.model[b], far * 2));
    voyage.leg = LEG.out;
    const { x, y } = anchorage(s, b, port);
    sendTo(s, b, x, y, ORDER.trade);
    return true;
  },

  arrive(s, b) {
    const voyage = s.trade.merchants.of(s, b);
    if (voyage) voyage.leg = LEG.unload;
  },

  work(s, b) {
    const { fleet } = s.boats;
    const { merchants } = s.trade;
    rest(fleet, b, fleet.goalX[b], fleet.goalY[b], fleet.dir[b]);
    if ((s.tick + b) % THINK_EVERY !== 0) return;
    const voyage = merchants.of(s, b);
    const [city, other] = [s.cities.get(fleet.city[b]), s.cities.get(voyage?.to ?? 0)];
    const i = merchantOf(s, b);
    if (!voyage || !city || i < 0) return goHome(s, b);
    if (voyage.leg < LEG.stow && !welcome(s, city, other)) {
      // The gates are locked, or there is war: home with everything.
      s.effects.burst('talk', fleet.x[b], fleet.y[b], 1, 1.1);
      s.events.emit('trader.refused', 0, { city: voyage.to }, fleet.x[b], fleet.y[b]);
      voyage.leg = LEG.home;
      return goHome(s, b);
    }
    if (voyage.leg === LEG.unload) {
      if (!crane(s, b, 0)) return;
      voyage.leg = LEG.haggle;
      voyage.until = s.tick + HAGGLE;
      s.effects.burst('talk', fleet.x[b], fleet.y[b], 1, 1.1);
    } else if (voyage.leg === LEG.haggle && other) {
      if (s.tick < voyage.until) return;
      const { back, gold } = haggle(s, i, city, other, voyage.good, voyage.amount, { bag: SHIP_DEFS[fleet.model[b]].hold }, true, true);
      voyage.purse += gold;
      voyage.good = back?.good ?? voyage.good;
      voyage.amount = back?.amount ?? 0;
      fleet.good[b] = voyage.good;
      voyage.leg = LEG.stow;
      // Guests do not leave hungry, unless there is nothing to give.
      if (foodOf(other) > hungerOf(other) * CITY.reserve) victual(s, b, other, yearsFor(fleet.model[b], VOYAGE.reach));
    } else if (crane(s, b, voyage.amount) && threatAt(s, fleet.x[b], fleet.y[b]) <= BOAT_HARM.rough) {
      voyage.leg = LEG.home;
      goHome(s, b);
    }
  },

  unload(s, b, city) {
    const { fleet } = s.boats;
    const voyage = s.trade.merchants.of(s, b);
    store(city, fleet.good[b], fleet.load[b]);
    fleet.brought[b] += fleet.load[b];
    fleet.load[b] = 0;
    if (!voyage) return;
    store(city, GOOD.gold, voyage.purse);
    s.effects.sound(voyage.purse > 0 ? 'coin' : 'stow', fleet.x[b], fleet.y[b], 0.7);
    s.trade.merchants.voyages.delete(fleet.handle(b));
  },
};
