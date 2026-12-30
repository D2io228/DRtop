import { PATHS } from '../engine/config';

/**
 * What a creature is doing. Up to `indoors` it is master of itself and thinks; from `airborne` on
 * its body belongs to somebody or something else.
 */
export const STATE_KEYS = [
  'wander', 'graze', 'hunt', 'eat', 'flee', 'sleep', 'hibernate', 'mate', 'follow', 'work', 'fight', 'dine', 'indoors',
  'swim', 'airborne', 'dizzy', 'held', 'dead', 'buried',
] as const;
export type StateKey = (typeof STATE_KEYS)[number];
export const STATE = Object.fromEntries(STATE_KEYS.map((k, i) => [k, i])) as Record<StateKey, number>;

/** What it has decided to do; one action can pass through several states. */
export const ACTION_KEYS = [
  'wander', 'graze', 'scavenge', 'hunt', 'flee', 'sleep', 'hibernate', 'mate', 'follow',
  // Only people do these.
  'eat', 'fight', 'work', 'talk', 'settle', 'quench', 'raid', 'errand', 'march', 'hide', 'protest', 'slay', 'ail', 'dig',
] as const;
export type ActionKey = (typeof ACTION_KEYS)[number];
export const ACTION = Object.fromEntries(ACTION_KEYS.map((k, i) => [k, i])) as Record<ActionKey, number>;

export const FLAG = {
  female: 1,
  /** Faces left. */
  left: 2,
  burning: 4,
  /** Reached the goal. */
  arrived: 8,
  /** Has no goal: stands where it is. */
  still: 16,
  /** Waits for a path to be found. */
  searching: 32,
  /** Swims to another shore, not to the nearest one. */
  bound: 64,
} as const;

export const CAUSES = ['age', 'hunger', 'hunted', 'fire', 'drowned', 'fall', 'meteor', 'lightning', 'erased', 'slain', 'dragon', 'plague', 'undead', 'quake', 'lava', 'cold', 'crushed', 'buried', 'judged', 'fever'] as const;
export type Cause = (typeof CAUSES)[number];

const FLOATS = [
  'x', 'y', 'z', 'prevX', 'prevY', 'prevZ', 'vx', 'vy', 'vz', 'hunger', 'energy', 'health', 'age', 'life',
  'animPhase', 'goalX', 'goalY', 'pace', 'stamina', 'food', 'wishX', 'wishY', 'load', 'lonely', 'rations',
  'force', 'toil', 'frail', 'heart', 'wits', 'social', 'luck',
] as const;
const BYTES = [
  'mount', 'captive', 'powder',
  'alive', 'species', 'state', 'action', 'flags', 'variant', 'pathLength', 'pathAt',
  'job', 'task', 'step', 'strokes', 'tries', 'carry', 'arm', 'hero', 'craft',
] as const;
const INTS = [
  'target', 'group', 'mate', 'mother', 'father', 'cooldown', 'until', 'hurtAt', 'kills', 'breathAt', 'barrenUntil',
  'city', 'home', 'work', 'spot', 'inside', 'arrivedAt', 'trek', 'raid', 'errand', 'army', 'post', 'mad', 'who', 'ill', 'coughs', 'boat',
] as const;

/** Nobody. */
export const NONE = -1;

/**
 * All animals as a struct of arrays. A handle packs generation and slot, so a reference to an
 * animal that is gone never points at the one that took its place. Spawning may replace the
 * arrays by larger ones: never keep them across a spawn.
 */
export class Creatures {
  capacity = 0;
  /** Slots ever used; loops run from 0 to here. */
  count = 0;
  living = 0;
  /** Position in tiles; z is the height above the ground. */
  x = new Float32Array(0);
  y = new Float32Array(0);
  z = new Float32Array(0);
  /** Where it was at the start of the tick, for smooth drawing. */
  prevX = new Float32Array(0);
  prevY = new Float32Array(0);
  prevZ = new Float32Array(0);
  vx = new Float32Array(0);
  vy = new Float32Array(0);
  vz = new Float32Array(0);
  /** 0 = full … 1 = starving. */
  hunger = new Float32Array(0);
  /** 1 = rested … 0 = exhausted. */
  energy = new Float32Array(0);
  /** Share of full health. */
  health = new Float32Array(0);
  /** Years, and how many it will have. */
  age = new Float32Array(0);
  life = new Float32Array(0);
  /** Walk cycles so far. */
  animPhase = new Float32Array(0);
  /** Where it is going, at what speed (tiles/s). */
  goalX = new Float32Array(0);
  goalY = new Float32Array(0);
  pace = new Float32Array(0);
  /** Seconds of running left. */
  stamina = new Float32Array(0);
  /** Meat on a carcass. While swimming: seconds in the water. */
  food = new Float32Array(0);
  /** Velocity it would like to have. */
  wishX = new Float32Array(0);
  wishY = new Float32Array(0);
  /** People: how much they carry, and how much they miss company, 0..1. */
  load = new Float32Array(0);
  lonely = new Float32Array(0);
  /** People: what their nature adds to blows, work, harm taken, courage, learning, the wish for company, and the chance to get away (GIFTS). */
  force = new Float32Array(0);
  toil = new Float32Array(0);
  frail = new Float32Array(0);
  heart = new Float32Array(0);
  wits = new Float32Array(0);
  social = new Float32Array(0);
  luck = new Float32Array(0);
  alive = new Uint8Array(0);
  species = new Uint8Array(0);
  state = new Uint8Array(0);
  action = new Uint8Array(0);
  flags = new Uint8Array(0);
  /** Coat. */
  variant = new Uint8Array(0);
  /** Waypoints found, and the next one to reach. */
  pathLength = new Uint8Array(0);
  pathAt = new Uint8Array(0);
  /** People: their trade (JOB), what they are at right now (JOB, STEP), strokes done, fruitless walks. */
  job = new Uint8Array(0);
  task = new Uint8Array(0);
  step = new Uint8Array(0);
  strokes = new Uint8Array(0);
  /** Which of the recipes of their trade somebody works at. */
  craft = new Uint8Array(0);
  tries = new Uint8Array(0);
  /** What is in their hands: GOOD. */
  carry = new Uint8Array(0);
  /** Weapons of somebody in an army: bits of ARM. */
  arm = new Uint8Array(0);
  /** 1 = a hero a god has sent. */
  hero = new Uint8Array(0);
  /** Handles of prey, carcass or threat, of the partner and of the mother. */
  target = new Int32Array(0);
  group = new Int32Array(0);
  mate = new Int32Array(0);
  mother = new Int32Array(0);
  /** People: handle of the father. */
  father = new Int32Array(0);
  /** Tick from which it can breed again. */
  cooldown = new Int32Array(0);
  /** Tick until which the current business lasts at most. */
  until = new Int32Array(0);
  /** Tick of the last wound. */
  hurtAt = new Int32Array(0);
  kills = new Int32Array(0);
  /** Ticks from which it can hunt and will look for berries again. */
  breathAt = new Int32Array(0);
  barrenUntil = new Int32Array(0);
  /** People: their settlement, and the buildings where they live, work and are right now; 0 = none. */
  city = new Int32Array(0);
  home = new Int32Array(0);
  work = new Int32Array(0);
  inside = new Int32Array(0);
  /** Food in the bag of somebody who travels. */
  rations = new Float32Array(0);
  /** Tick since which they are here. */
  arrivedAt = new Int32Array(0);
  /** Group of settlers on their way to a new home; 0 = none. */
  trek = new Int32Array(0);
  /** Band of warriors they march with; 0 = none. */
  raid = new Int32Array(0);
  /** Army they belong to, and their place in its ranks; 0 = none. */
  army = new Int32Array(0);
  post = new Int32Array(0);
  /** Word they carry to another throne; 0 = none. */
  /** 0 = on foot, otherwise the coat of the horse below them + 1. */
  mount = new Uint8Array(0);
  /** Led away after a battle: `s.captives` knows by whom. */
  captive = new Uint8Array(0);
  /** Shots left in the bag of somebody with a gun. */
  powder = new Uint8Array(0);
  errand = new Int32Array(0);
  /** Tick until which somebody is out of their mind; 0 = never was. */
  mad = new Int32Array(0);
  /** People: number of the plague they have, 0 = none, and the tick of the first cough. Of the dead: the one that has raised them. */
  ill = new Int32Array(0);
  coughs = new Int32Array(0);
  /** People: handle of the boat they are on (`src/sea`); 0 = none. */
  boat = new Int32Array(0);
  /** Number of the record that tells who somebody is (`Folk`). */
  who = new Int32Array(0);
  /** Tile or building the work in hand is about. */
  spot = new Int32Array(0);
  generation = new Uint16Array(0);
  /** Waypoints: PATHS.waypoints tiles per slot. */
  pathX = new Int16Array(0);
  pathY = new Int16Array(0);
  private readonly free: number[] = [];

  constructor(capacity = 2048) {
    this.grow(capacity);
  }

  private grow(capacity: number): void {
    for (const key of FLOATS) this[key] = extend(new Float32Array(capacity), this[key]);
    for (const key of BYTES) this[key] = extend(new Uint8Array(capacity), this[key]);
    for (const key of INTS) this[key] = extend(new Int32Array(capacity), this[key]);
    this.generation = extend(new Uint16Array(capacity), this.generation);
    this.pathX = extend(new Int16Array(capacity * PATHS.waypoints), this.pathX);
    this.pathY = extend(new Int16Array(capacity * PATHS.waypoints), this.pathY);
    this.capacity = capacity;
  }

  /** A cleared slot. The caller fills in what is not zero. */
  allocate(): number {
    let i = this.free.pop() ?? -1;
    if (i < 0) {
      if (this.count === this.capacity) this.grow(this.capacity * 2);
      i = this.count++;
    }
    for (const key of FLOATS) this[key][i] = 0;
    for (const key of BYTES) this[key][i] = 0;
    for (const key of INTS) this[key][i] = 0;
    this.alive[i] = 1;
    this.target[i] = this.mate[i] = this.mother[i] = this.father[i] = NONE;
    return i;
  }

  release(i: number): void {
    this.alive[i] = 0;
    // 15 bits keep handles positive.
    this.generation[i] = (this.generation[i] + 1) & 0x7fff;
    this.free.push(i);
  }

  handle(i: number): number {
    return (this.generation[i] << 16) | i;
  }

  /** Slot of a handle, or -1 when that animal is gone. */
  resolve(handle: number): number {
    if (handle < 0) return -1;
    const i = handle & 0xffff;
    return i < this.count && this.alive[i] === 1 && this.generation[i] === handle >>> 16 ? i : -1;
  }
}

function extend<A extends Float32Array | Uint8Array | Int32Array | Uint16Array | Int16Array>(next: A, old: A): A {
  next.set(old);
  return next;
}
