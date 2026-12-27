import type { Lane } from '../sea/Lanes';
import type { Fleet } from '../sea/Fleet';
import type { Army } from './Army';

/** The legs of a way over the sea, there and back. From `ashore` to `back` an army is like any other. */
export const LEG = { port: 0, embark: 1, sail: 2, land: 3, ashore: 4, back: 5, board: 6, home: 7 } as const;

/** Where one boat runs up to the shore, and the dry ground before its bow. */
export interface Landing {
  readonly x: number;
  readonly y: number;
  readonly dryX: number;
  readonly dryY: number;
}

/** What an army that crosses the sea has besides its banner. */
export interface Voyage {
  readonly lane: Lane;
  /** Handles of its transports, and where each of them lands. The first that still swims carries the banner. */
  readonly boats: number[];
  landings: readonly Landing[];
  leg: number;
  since: number;
  /** Tick at which the last one has stepped ashore. */
  touched: number;
  /** People who have set sail. */
  sailed: number;
}

/** Are its people on the water, or about to be? Nobody meets them in the field then. */
export const embarked = ({ voyage }: Army): boolean => voyage !== null && voyage.leg !== LEG.port && (voyage.leg < LEG.land || voyage.leg >= LEG.board);

/** Has it crossed the sea, and does it stand on foreign ground? */
export const overThere = ({ voyage }: Army): boolean => voyage !== null && voyage.leg >= LEG.land && voyage.leg <= LEG.board;

/** The boat with the banner, or -1. */
export function flagshipOf(fleet: Fleet, { voyage }: Army): number {
  if (!voyage) return -1;
  for (const handle of voyage.boats) {
    const b = fleet.resolve(handle);
    if (b >= 0 && fleet.health[b] > 0) return b;
  }
  return -1;
}
