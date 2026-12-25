import { ENGINES } from '../engine/config';

/** What happens before a city: they are seen, build engines, break the wall, storm it, and take what they want. */
export const SIEGE_PHASE = { coming: 0, works: 1, batter: 2, storm: 3, sack: 4 } as const;

/** A ram or a catapult. */
export interface Engine {
  readonly id: number;
  /** Index into ENGINES, and number of the color of its cloth. */
  readonly kind: number;
  readonly color: number;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  /** Where it looks. */
  dx: number;
  dy: number;
  /** 0..1: how much of it is built, and how much of it is still in one piece. */
  built: number;
  health: number;
  /** Marks to the place where it is needed, and how far it has come. */
  way: Float32Array;
  along: number;
  /** Tick of the last blow, and of the next one. */
  struck: number;
  next: number;
  /** For each place in its crew the tick at which somebody was last at work there, and the handle of the last one. */
  readonly seen: number[];
  hand: number;
}

/** An enemy army before a city. */
export interface Siege {
  readonly id: number;
  readonly war: number;
  readonly city: number;
  readonly name: string;
  /** The army that lays it, and its kingdom. */
  readonly army: number;
  readonly kingdom: number;
  readonly by: string;
  phase: number;
  since: number;
  /** Tick at which the army stood before the wall, 0 = not yet. */
  begun: number;
  /** Are the gates shut? */
  shut: boolean;
  /** The piece of the wall they go for, and its middle. */
  goal: number;
  gx: number;
  gy: number;
  /** Marks for the banner of the besiegers up to where their line stands, and how far it has come. */
  line: Float32Array;
  along: number;
  engines: Engine[];
  /** People of the army when places at the engines were given out last. */
  manned: number;
  /** The people on the wall: number of their army, 0 = nobody; places behind it as x and y; tick of the next call. */
  garrison: number;
  nests: number[];
  calls: number;
  /** What becomes of the city once it is taken, and torches that are still to be thrown. */
  razed: boolean;
  torches: number;
}

/** People of a crew who are at work right now. */
export function crewOf(engine: Engine, tick: number): number {
  let n = 0;
  for (const at of engine.seen) if (tick - at < 30) n++;
  return n;
}

/** Does it have enough hands to move? */
export const served = (engine: Engine, tick: number): boolean => crewOf(engine, tick) >= Math.min(engine.seen.length, ENGINES[engine.kind].least);

const seat: { engine: Engine | null; place: number } = { engine: null, place: 0 };
/** The engine somebody with this post belongs to, and their place at it. */
export function seatOf(siege: Siege, post: number): typeof seat {
  let n = post - 2;
  seat.engine = null;
  if (n < 0) return seat;
  for (const engine of siege.engines) {
    if (n < engine.seen.length) {
      seat.engine = engine;
      seat.place = n;
      return seat;
    }
    n -= engine.seen.length;
  }
  return seat;
}
