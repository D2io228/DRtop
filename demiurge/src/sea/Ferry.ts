import { SHIP_DEFS, NAVY, SAILING, secondsToTicks } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { LEG, type Voyage } from '../war/Voyage';
import { goAshore, landAtDock, mate } from './Crews';
import type { Duty } from './Duties';
import { AFLOAT, ORDER } from './Fleet';
import { goHome, sendTo, turnTo } from './Orders';
import { rest } from './Sailing';

/** Ticks between two creaks of a hull that lies on the sand. */
const CREAKS = secondsToTicks(9);
/** Share of the way from the middle of the boat to dry ground where somebody jumps into the water. */
const WADES = 0.85;

/** The voyage a transport takes part in, or null. */
const voyageOf = (s: Sim, b: number): Voyage | null => s.armies.get(s.boats.fleet.army[b])?.voyage ?? null;

/** Transports: an army on board, over the sea, and up to the beach; there they wait until it comes back. */
/** At the quay: whoever is still on board of a transport no army needs any more gets off. */
export function release(s: Sim, b: number): void {
  const { fleet } = s.boats;
  if (voyageOf(s, b)) return;
  fleet.army[b] = 0;
  if (fleet.crew[b] === 0) return;
  landAtDock(s, b);
  turnTo(s, b, AFLOAT.moored, ORDER.none);
}

/** The general gets off first, wherever they sit, and never stays behind with the boat. */
function leadOut(s: Sim, b: number): void {
  const { fleet } = s.boats;
  const from = b * SAILING.seats;
  const general = s.armies.get(fleet.army[b])?.general ?? 0;
  for (let seat = 1; seat < fleet.crew[b]; seat++) {
    if (fleet.seats[from + seat] !== general) continue;
    fleet.seats[from + seat] = fleet.seats[from];
    fleet.seats[from] = general;
  }
}

export const ferry: Duty = {
  steady: (s, b) => voyageOf(s, b) !== null,

  setOut(s, b) {
    const { fleet } = s.boats;
    const voyage = voyageOf(s, b);
    if (voyage && voyage.leg <= LEG.embark) return null;
    const spot = voyage?.leg === LEG.sail ? voyage.landings[voyage.boats.indexOf(fleet.handle(b))] : undefined;
    if (!spot) {
      fleet.army[b] = 0;
      return false;
    }
    sendTo(s, b, spot.x, spot.y, ORDER.ferry);
    return true;
  },

  arrive(s, b) {
    const { fleet } = s.boats;
    const bow = SHIP_DEFS[fleet.model[b]].long * 0.6;
    s.effects.burst('splash', fleet.x[b] + Math.cos(fleet.dir[b]) * bow, fleet.y[b] + Math.sin(fleet.dir[b]) * bow, 1);
    s.effects.sound('creak', fleet.x[b], fleet.y[b], 0.8, 0.8);
  },

  work(s, b) {
    const { fleet } = s.boats;
    const voyage = voyageOf(s, b);
    if (!voyage || voyage.leg === LEG.home) {
      goHome(s, b);
      return;
    }
    rest(fleet, b, fleet.goalX[b], fleet.goalY[b], fleet.dir[b]);
    if ((s.tick + b * 31) % CREAKS === 0) s.effects.sound('creak', fleet.x[b], fleet.y[b], 0.3, 0.8);
    if (voyage.leg !== LEG.land || (s.tick + b * 3) % NAVY.steps !== 0 || fleet.crew[b] <= NAVY.watch) return;
    const spot = voyage.landings[voyage.boats.indexOf(fleet.handle(b))];
    // The last two stay with the boat.
    leadOut(s, b);
    const i = mate(s, b, 0);
    s.boats.fleet.shift(b);
    if (i < 0 || !spot) return;
    goAshore(s, i, spot.dryX + ((s.tick % 3) - 1) * 0.3, spot.dryY);
    s.effects.burst('splash', fleet.x[b] + (spot.dryX - fleet.x[b]) * WADES, fleet.y[b] + (spot.dryY - fleet.y[b]) * WADES, 0.45);
    fleet.brought[b]++;
    voyage.touched = s.tick;
  },

  unload(s, b) {
    s.boats.fleet.army[b] = 0;
  },
};
