import { DRAGON, TICKS_PER_SECOND } from '../engine/config';
import type { Blaze } from '../sim/Fire';

/** What a dragon is doing. Order is part of the save format: only append. */
export const MOOD = {
  /** On the way to the place it has chosen for its lair. */
  arrive: 0,
  /** Asleep on its hoard. */
  rest: 1,
  /** On the way to a city, and over it. */
  raid: 2,
  burn: 3,
  /** After an animal, and eating it. */
  hunt: 4,
  feast: 5,
  home: 6,
  /** Awake on the ground before its lair, against everybody who comes near. */
  guard: 7,
  /** Out of the sky, and what is left of it. */
  fall: 8,
  dead: 9,
} as const;

/** What draws a dragon to a place. */
export type AimKey = 'people' | 'gold' | 'way' | 'bows' | 'towers' | 'wounds' | 'hunger' | 'luck' | 'ashes';

/** One trip to a city. */
export interface Raid {
  readonly city: number;
  readonly name: string;
  /** Tick at which it began. */
  readonly at: number;
  people: number;
  houses: number;
}

export interface Dragon {
  readonly id: number;
  readonly name: string;
  /** Colors, as an index into `HIDES`. */
  readonly hide: number;
  /** Tick at which it came. */
  readonly since: number;
  x: number;
  y: number;
  /** Height over the ground in tiles. */
  z: number;
  /** Where it was at the start of the tick, for smooth drawing. */
  prevX: number;
  prevY: number;
  prevZ: number;
  /** Direction in radians, and tiles per second. */
  dir: number;
  speed: number;
  /** Wing beats so far; the fraction says where the wings are. */
  beat: number;
  mood: number;
  moodAt: number;
  /** Tick at which it has rested, eaten or raged enough. */
  until: number;
  /** 0..1, and what it was when this trip began. */
  health: number;
  fresh: number;
  hurtAt: number;
  /** 0..1 */
  hunger: number;
  /** Where it is heading. */
  goalX: number;
  goalY: number;
  /** City it raids, or 0; handle of the animal it is after, or -1. */
  city: number;
  prey: number;
  /** Runs over the city, or animals, that are still to come; and is it flying out for the next run? */
  passes: number;
  outward: boolean;
  /** Has it already left the ground in despair, since it last slept? */
  desperate: boolean;
  /** The wildfire that it is spreading. */
  blaze: Blaze | null;
  /** Last tick at which fire came out of its mouth, and from which it can come again. */
  breathes: number;
  breathAt: number;
  tailAt: number;
  /** Middle of the lair. */
  readonly lairX: number;
  readonly lairY: number;
  /** Has it ever been there? */
  settled: boolean;
  /** Tiles around the lair on which nothing grows any more. */
  waste: number;
  /** Gold in the lair, and in its claws. */
  hoard: number;
  loot: number;
  /** What it has done. */
  people: number;
  beasts: number;
  houses: number;
  readonly raids: Raid[];
  /** Share of its health that single cities have taken, and the anger of kingdoms, by number. */
  readonly wounds: Map<number, number>;
  /** Records of all who have ever hurt it. */
  readonly foes: Set<number>;
  readonly anger: Map<number, number>;
  /** Why it flies where it flies, in points. */
  reasons: Array<{ readonly key: AimKey; readonly points: number }>;
  /** Who gave it the last blow: name, and kingdom; empty = the sky, or time. */
  slayer: string;
  slayerId: number;
  slayerRealm: string;
  slayerRealmId: number;
}

export const isFlying = (d: Dragon): boolean => d.z > 0.6;
/** Can it still do any harm? */
export const isAlive = (d: Dragon): boolean => d.mood < MOOD.fall;
export const isAwake = (d: Dragon): boolean => isAlive(d) && d.mood !== MOOD.rest;

/** The mouth, seen from above, and its height. */
export const mouthX = (d: Dragon): number => d.x + Math.cos(d.dir) * DRAGON.neck;
export const mouthY = (d: Dragon): number => d.y + Math.sin(d.dir) * DRAGON.neck * 0.8;
export const mouthZ = (d: Dragon): number => d.z + (isFlying(d) ? 0.7 : 1.8);

/** The way from one direction to another, −π..π. */
export function turnTo(from: number, to: number): number {
  const d = (to - from) % (Math.PI * 2);
  return d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d;
}

const DT = 1 / TICKS_PER_SECOND;

/** One tick in the air toward a point, at a height. Returns the distance that is left. */
export function fly(d: Dragon, x: number, y: number, height: number, speed: number): number {
  const [dx, dy] = [x - d.x, y - d.y];
  const far = Math.hypot(dx, dy);
  if (far > 0.05) {
    const off = turnTo(d.dir, Math.atan2(dy, dx));
    // What is near and beside it can only be reached in a tighter turn.
    const tight = DRAGON.turn * (far < 6 && Math.abs(off) > 0.8 ? 1.5 : 1) * DT;
    d.dir = turnTo(0, d.dir + Math.max(-tight, Math.min(tight, off)));
  }
  d.speed += Math.max(-DRAGON.speed.gain * DT, Math.min(DRAGON.speed.gain * DT, speed - d.speed));
  const rise = Math.max(-DRAGON.climb * DT, Math.min(DRAGON.climb * DT, height - d.z));
  d.x += Math.cos(d.dir) * d.speed * DT;
  d.y += Math.sin(d.dir) * d.speed * DT;
  d.z += rise;
  // It works hard to climb, and glides down.
  d.beat += (DRAGON.beats[0] + DRAGON.beats[1] * Math.max(-0.8, rise / (DRAGON.climb * DT))) * DT;
  return far;
}

/** The last tiles down to a place, straight and slowly. Returns whether it has landed. */
export function touchDown(d: Dragon, x: number, y: number): boolean {
  const [dx, dy] = [x - d.x, y - d.y];
  const far = Math.hypot(dx, dy);
  if (far > 0.2) d.dir = turnTo(0, d.dir + Math.max(-0.14, Math.min(0.14, turnTo(d.dir, Math.atan2(dy, dx)))));
  const step = Math.min(far, Math.max(1.2, Math.min(5, far * 1.6)) * DT);
  if (far > 0.01) {
    d.x += (dx / far) * step;
    d.y += (dy / far) * step;
  }
  d.z = Math.max(0, d.z - DRAGON.climb * 0.6 * DT);
  d.speed = 0;
  d.beat += DRAGON.beats[0] * 1.7 * DT;
  return far < 0.25 && d.z === 0;
}

/** Is this place in the bowl that a dragon has dug? */
export const inLair = (list: readonly Dragon[], x: number, y: number): boolean =>
  list.some((d) => d.settled && Math.hypot(d.lairX - x, d.lairY - y) < DRAGON.lair.radius * 1.5);

/** The dragon whose picture covers a place, the nearest first; from far away it is easier to hit. */
export function dragonAt(list: readonly Dragon[], x: number, y: number, zoom: number): Dragon | null {
  let best: Dragon | null = null;
  let least = Math.max(2.4, 14 / zoom);
  for (const d of list) {
    const far = Math.hypot(d.x - x, d.y - d.z - y);
    if (far >= least) continue;
    least = far;
    best = d;
  }
  return best;
}
