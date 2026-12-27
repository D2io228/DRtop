import type { City } from '../civ/City';
import type { Sim } from '../engine/Sim';
import { ORDERS, type OrderKey } from './Fleet';
import { ferry } from './Ferry';
import { fishing } from './Fishing';
import { trading } from './Trading';
import { guard } from './Guard';

/** What the crew of a boat does on a trip. How it gets from place to place is the business of `Sailing`. */
export interface Duty {
  /** Everybody is on board: gives the first order. False = there is nothing to do out there now; null = ask again in a moment. */
  setOut(s: Sim, b: number): boolean | null;
  /** The boat has reached the point it was sent to; from now on `work` is called with every tick. */
  arrive(s: Sim, b: number): void;
  work(s: Sim, b: number): void;
  /** Does this crew go on whatever has happened to the boat, or to the town it comes from? Everybody else turns back. */
  steady?(s: Sim, b: number): boolean;
  /** Back at the quay, before the crew leaves: what they bring goes ashore. */
  unload(s: Sim, b: number, city: City): void;
}

const BY_ORDER: Partial<Record<OrderKey, Duty>> = { fish: fishing, trade: trading, ferry, guard };
export const DUTIES: ReadonlyArray<Duty | null> = ORDERS.map((key) => BY_ORDER[key] ?? null);
