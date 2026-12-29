import { BOAT, BOAT_HARM, BUILDING, JOB, secondsToTicks, SHIP_DEFS, VOYAGE } from '../engine/config';
import type { City } from '../civ/City';
import type { Sim } from '../engine/Sim';
import { landAtDock, mate } from '../sea/Crews';
import { AFLOAT, ORDER } from '../sea/Fleet';
import { threatAt } from '../sea/Harm';
import { turnTo } from '../sea/Orders';
import { layKeel, modelFor } from '../sea/Shipyard';
import { STAND, type Building } from '../world/Building';
import { bestVoyage } from './Overseas';

const EVERY = secondsToTicks(VOYAGE.every);
const WAITS = secondsToTicks(VOYAGE.waits);
const RESTS = secondsToTicks(VOYAGE.rests);
/** Hands on a trade ship besides its merchant: fishers who come along. */
const SAILORS = 2;

/** Where a trade ship is in its trip: taking goods on board, under way, at the quay of the others, and on its way back. */
export const LEG = { load: 0, out: 1, unload: 2, haggle: 3, stow: 4, home: 5 } as const;

/** One trip of a trade ship. */
export interface Voyage {
  readonly from: number;
  readonly to: number;
  readonly name: string;
  leg: number;
  /** Goods it takes there, how much of them it is to have on board, what it brings back, and gold that belongs to its town. */
  good: number;
  amount: number;
  purse: number;
  /** Tick until which they haggle. */
  until: number;
}

/** Trade ships: when a town builds one, who goes on board, and where they are bound for. How they sail is the business of `sea/`. */
export class Merchants {
  /** By handle of the ship. */
  readonly voyages = new Map<number, Voyage>();
  /** Worth of the best trip a town could send a ship on, from the last look; absent = there is none. */
  private readonly offers = new Map<number, number>();

  clear(): void {
    this.voyages.clear();
    this.offers.clear();
  }

  tick(s: Sim): void {
    const { fleet } = s.boats;
    if (s.tick % EVERY === 0) for (const handle of this.voyages.keys()) if (fleet.resolve(handle) < 0) this.voyages.delete(handle);
    for (const c of s.cities.list) if ((s.tick + c.id * 11) % EVERY === 0) this.tend(s, c);
  }

  /** Looks at the prices beyond the sea, and at the ships in the harbor. */
  private tend(s: Sim, c: City): void {
    const { boats } = s;
    this.offers.delete(c.id);
    if (c.shore < 0 && c.jobs[JOB.fisher] === 0) return;
    const model = modelFor(c, BOAT.trader);
    if (model < 0 || c.members.length === 0) return;
    const { hold } = SHIP_DEFS[model];
    let docked: Building | null = null;
    let slipFree = false;
    let market = false;
    for (const b of c.buildings) {
      if (b.type === BUILDING.market && b.stand === STAND.whole) market = true;
      if (b.type !== BUILDING.dock || b.stand !== STAND.whole || !boats.harbors.of(s, b.id)) continue;
      docked ??= b;
      if (slipFree || !this.slipFree(s, b.id)) continue;
      slipFree = true;
      docked = b;
    }
    const harbor = docked && boats.harbors.of(s, docked.id);
    if (!docked || !harbor) return;
    const best = bestVoyage(s, c, harbor, hold);
    if (best && best.deal.worth >= VOYAGE.least) this.offers.set(c.id, best.deal.worth);
    this.release(s, c);
    const { per, most } = VOYAGE.ships;
    const ships = boats.countOf(c.id, BOAT.trader, true);
    // Without a market nobody knows what to do with a whole ship full of goods.
    if (market && slipFree && !s.navy.claims(docked.id) && this.allBusy(s, c) && best && best.deal.worth >= VOYAGE.build * (1 + ships) && ships < Math.min(most, 1 + Math.floor(c.members.length / per))) layKeel(s, c, docked, BOAT.trader);
  }

  /** Nobody builds a second ship while the first one lies idle. */
  private allBusy(s: Sim, c: City): boolean {
    const { fleet } = s.boats;
    for (let b = 0; b < fleet.count; b++) if (fleet.alive[b] === 1 && fleet.city[b] === c.id && fleet.kind[b] === BOAT.trader && fleet.state[b] <= AFLOAT.boarding && !this.of(s, b)) return false;
    return true;
  }

  private slipFree(s: Sim, dock: number): boolean {
    const { fleet } = s.boats;
    for (let b = 0; b < fleet.count; b++) if (fleet.alive[b] === 1 && fleet.dock[b] === dock && fleet.state[b] <= AFLOAT.launch) return false;
    return true;
  }

  /** Nobody waits forever on a ship that finds no crew. */
  private release(s: Sim, c: City): void {
    const { fleet } = s.boats;
    for (let b = 0; b < fleet.count; b++) {
      if (fleet.alive[b] === 0 || fleet.city[b] !== c.id || fleet.kind[b] !== BOAT.trader || fleet.state[b] !== AFLOAT.boarding) continue;
      if (fleet.crew[b] >= SHIP_DEFS[fleet.model[b]].crew[0] || s.tick - fleet.since[b] < WAITS) continue;
      landAtDock(s, b);
      turnTo(s, b, AFLOAT.moored, ORDER.none);
    }
  }

  /** Does this ship look for hands? A merchant goes first; `sailor` = a fisher who would come along. */
  calls(s: Sim, b: number, city: City, sailor: boolean): boolean {
    const { fleet, harbors } = s.boats;
    if (fleet.kind[b] !== BOAT.trader || fleet.burning[b] !== 0 || s.tick < fleet.until[b] || fleet.health[b] < BOAT_HARM.worn || !(this.offers.has(city.id) || this.voyages.has(fleet.handle(b)))) return false;
    if (fleet.state[b] === AFLOAT.moored && s.tick - fleet.since[b] < RESTS) return false;
    // Two sailors leave room for a merchant. When all of them are away for long, somebody else has to haggle.
    if (sailor && city.jobs[JOB.trader] > 0 && (fleet.crew[b] + fleet.called[b] > SAILORS || (fleet.crew[b] === 0 && s.tick - fleet.since[b] < RESTS + WAITS))) return false;
    return s.sieges.of(city.id) === null && harbors.of(s, fleet.dock[b]) !== null && threatAt(s, fleet.x[b], fleet.y[b]) <= BOAT_HARM.rough;
  }

  /** Is there a trip worth the way right now? */
  hasOffer(city: number): boolean {
    return this.offers.has(city);
  }

  /** Where a ship is bound for, or null. */
  of(s: Sim, b: number): Voyage | null {
    return this.voyages.get(s.boats.fleet.handle(b)) ?? null;
  }
}

/** A trade ship on the slip can use every hand: merchants without a trip pick up a hammer. */
export function slipCall(s: Sim, i: number, city: City): boolean {
  const { fleet } = s.boats;
  if (fleet.living === 0) return false;
  for (let b = 0; b < fleet.count; b++) {
    if (fleet.alive[b] === 0 || fleet.city[b] !== city.id || fleet.kind[b] !== BOAT.trader || fleet.state[b] !== AFLOAT.slip || fleet.called[b] > SAILORS) continue;
    fleet.called[b]++;
    fleet.calledAt[b] = s.tick;
    s.animals.pool.spot[i] = -fleet.handle(b);
    return true;
  }
  return false;
}

/** A trade ship that has room for a merchant calls one from the market. Remembers it in `spot`, as a negative number. */
export function harborCall(s: Sim, i: number, city: City): boolean {
  const { fleet } = s.boats;
  if (fleet.living === 0) return false;
  for (let b = 0; b < fleet.count; b++) {
    if (fleet.alive[b] === 0 || fleet.city[b] !== city.id || (fleet.state[b] !== AFLOAT.moored && fleet.state[b] !== AFLOAT.boarding)) continue;
    if (fleet.benches(b) <= fleet.called[b] || !s.trade.merchants.calls(s, b, city, false) || hasMerchant(s, b)) continue;
    fleet.called[b]++;
    fleet.calledAt[b] = s.tick;
    s.animals.pool.spot[i] = -fleet.handle(b);
    return true;
  }
  return false;
}

function hasMerchant(s: Sim, b: number): boolean {
  for (let seat = 0; seat < s.boats.fleet.crew[b]; seat++) {
    const i = mate(s, b, seat);
    if (i >= 0 && s.animals.pool.job[i] === JOB.trader) return true;
  }
  return false;
}
