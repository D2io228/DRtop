import { SHIP_DEFS, SAILING } from '../engine/config';

/** What a boat is doing. Up to `boarding` it lies at a quay. */
export const BOAT_STATES = ['slip', 'launch', 'moored', 'boarding', 'sail', 'work', 'adrift', 'sink'] as const;
export type BoatStateKey = (typeof BOAT_STATES)[number];
export const AFLOAT = Object.fromEntries(BOAT_STATES.map((key, k) => [key, k])) as Record<BoatStateKey, number>;

/** What it is out for. Every order that has something to do at its goal has a duty (`Duties`). */
export const ORDERS = ['none', 'home', 'beach', 'fish', 'trade', 'ferry', 'guard'] as const;
export type OrderKey = (typeof ORDERS)[number];
export const ORDER = Object.fromEntries(ORDERS.map((key, k) => [key, k])) as Record<OrderKey, number>;

const SLOTS = 512;
const FLOATS = ['x', 'y', 'prevX', 'prevY', 'dir', 'prevDir', 'speed', 'health', 'load', 'brought', 'work', 'goalX', 'goalY', 'near', 'airX', 'airY', 'swellX', 'swellY', 'streamX', 'streamY', 'roll', 'water', 'helm'] as const;
const BYTES = ['alive', 'kind', 'model', 'state', 'order', 'trip', 'good', 'crew', 'color', 'race', 'berth', 'called', 'tries', 'burning', 'marks', 'mark', 'waits', 'hauls'] as const;
const INTS = ['city', 'dock', 'seed', 'since', 'until', 'moved', 'calledAt', 'chart', 'left', 'launched', 'trips', 'army', 'foe'] as const;

/**
 * All boats of a world as a struct of arrays of a fixed size. A handle is never 0 and never points
 * at another boat than the one it was made for.
 */
export class Fleet {
  /** Slots ever used; loops run from 0 to here. */
  count = 0;
  living = 0;
  /** Position in tiles, and at the start of the tick; heading in radians (0 = east, a quarter turn = south). */
  readonly x = new Float32Array(SAILING.most);
  readonly y = new Float32Array(SAILING.most);
  readonly prevX = new Float32Array(SAILING.most);
  readonly prevY = new Float32Array(SAILING.most);
  readonly dir = new Float32Array(SAILING.most);
  readonly prevDir = new Float32Array(SAILING.most);
  /** Tiles per second over the water. */
  readonly speed = new Float32Array(SAILING.most);
  /** 0..1 */
  readonly health = new Float32Array(SAILING.most);
  /** The wind around it, and the waves below it as a vector as long as they are high: looked at twice a second. */
  readonly airX = new Float32Array(SAILING.most);
  readonly airY = new Float32Array(SAILING.most);
  readonly swellX = new Float32Array(SAILING.most);
  readonly swellY = new Float32Array(SAILING.most);
  /** The current below it, in tiles per second. */
  readonly streamX = new Float32Array(SAILING.most);
  readonly streamY = new Float32Array(SAILING.most);
  /** How hard it rolls: 1 = as far as it can without taking in water. Share of its hold that is full of it. */
  readonly roll = new Float32Array(SAILING.most);
  readonly water = new Float32Array(SAILING.most);
  /** How far the helmsman turns away from the course to spare the boat, in radians. */
  readonly helm = new Float32Array(SAILING.most);
  /** What is in its hold: how much, and which GOOD. */
  readonly load = new Float32Array(SAILING.most);
  readonly good = new Uint8Array(SAILING.most);
  /** Share of the hull that is finished, 0..1. */
  readonly work = new Float32Array(SAILING.most);
  /** Where it is going, and how near it has come so far. */
  readonly goalX = new Float32Array(SAILING.most);
  readonly goalY = new Float32Array(SAILING.most);
  readonly near = new Float32Array(SAILING.most);
  readonly alive = new Uint8Array(SAILING.most);
  /** BOATS, SHIPS, AFLOAT, ORDER. */
  readonly kind = new Uint8Array(SAILING.most);
  readonly model = new Uint8Array(SAILING.most);
  readonly state = new Uint8Array(SAILING.most);
  readonly order = new Uint8Array(SAILING.most);
  /** ORDER it left the harbor for, whatever it does right now. */
  readonly trip = new Uint8Array(SAILING.most);
  /** People on board. */
  readonly crew = new Uint8Array(SAILING.most);
  /** 0 = undyed, otherwise the number of the kingdom's color + 1; race counted from 0. */
  readonly color = new Uint8Array(SAILING.most);
  readonly race = new Uint8Array(SAILING.most);
  /** Its place at the dock. */
  readonly berth = new Uint8Array(SAILING.most);
  /** Hands on their way to it, and since when. */
  readonly called = new Uint8Array(SAILING.most);
  readonly calledAt = new Int32Array(SAILING.most);
  /** Times it has lost its way. */
  readonly tries = new Uint8Array(SAILING.most);
  readonly burning = new Uint8Array(SAILING.most);
  /** Marks of the planned way, and the next one. */
  readonly marks = new Uint8Array(SAILING.most);
  readonly mark = new Uint8Array(SAILING.most);
  /** 1 = the way is still being looked for. */
  readonly waits = new Uint8Array(SAILING.most);
  /** Nets cast on this trip. */
  readonly hauls = new Uint8Array(SAILING.most);
  /** Settlement and dock it belongs to; 0 = nobody's, none. */
  readonly city = new Int32Array(SAILING.most);
  readonly dock = new Int32Array(SAILING.most);
  /** Decides its name and its looks. */
  readonly seed = new Int32Array(SAILING.most);
  /** Tick since which it does what it does, until which it goes on, of the last progress, and of leaving the harbor. */
  readonly since = new Int32Array(SAILING.most);
  readonly until = new Int32Array(SAILING.most);
  readonly moved = new Int32Array(SAILING.most);
  readonly left = new Int32Array(SAILING.most);
  /** When it first swam, how often it came home, and how much it has brought: fish, soldiers put ashore, or, for a warship, the enemy ships its battles have sunk. */
  readonly launched = new Int32Array(SAILING.most);
  readonly trips = new Int32Array(SAILING.most);
  readonly brought = new Float32Array(SAILING.most);
  /** The army it carries or guards, and the handle of the boat it is after; 0 = none. */
  readonly army = new Int32Array(SAILING.most);
  readonly foe = new Int32Array(SAILING.most);
  /** The map of the seas the way was planned with. */
  readonly chart = new Int32Array(SAILING.most);
  /** Handles of the people on board, SAILING.seats per boat, and the marks of the way: x and y in turn. */
  readonly seats = new Int32Array(SAILING.most * SAILING.seats);
  readonly way = new Float32Array(SAILING.most * SAILING.marks * 2);
  private readonly generation = new Uint16Array(SAILING.most);
  private readonly free: number[] = [];

  clear(): void {
    this.count = this.living = this.free.length = 0;
    this.alive.fill(0);
  }

  /** A cleared slot, or -1 when there are as many boats as a world can hold. */
  allocate(): number {
    const slot = this.free.pop() ?? (this.count < SAILING.most ? this.count++ : -1);
    if (slot < 0) return -1;
    for (const key of FLOATS) this[key][slot] = 0;
    for (const key of BYTES) this[key][slot] = 0;
    for (const key of INTS) this[key][slot] = 0;
    this.alive[slot] = 1;
    this.health[slot] = 1;
    this.living++;
    return slot;
  }

  release(b: number): void {
    this.alive[b] = 0;
    this.generation[b] = (this.generation[b] + 1) & 0xffff;
    this.free.push(b);
    this.living--;
  }

  handle(b: number): number {
    return this.generation[b] * SLOTS + b + 1;
  }

  /** Slot of a handle, or -1 when that boat is gone. */
  resolve(handle: number): number {
    if (handle <= 0) return -1;
    const b = (handle - 1) % SLOTS;
    return b < this.count && this.alive[b] === 1 && this.generation[b] === Math.floor((handle - 1) / SLOTS) ? b : -1;
  }

  /** Whoever sits in front gets up; the others move on. */
  shift(b: number): void {
    const from = b * SAILING.seats;
    if (this.crew[b] === 0) return;
    this.seats.copyWithin(from, from + 1, from + this.crew[b]);
    this.crew[b]--;
  }

  /** Benches still empty for the crew. */
  benches(b: number): number {
    return SHIP_DEFS[this.model[b]].crew[1] - this.crew[b];
  }
}
