import { SLIDE } from '../engine/config';
import type { World } from '../world/World';

/** What a clod carries along. */
export const CARGO = { none: 0, trunk: 1, boulder: 2 } as const;

const FLOATS = ['x', 'y', 'prevX', 'prevY', 'vx', 'vy', 'volume'] as const;

/** The moving mass of all slides, broken into clods: plain columns, the living ones in front. */
export class Clods {
  count = 0;
  readonly x!: Float32Array;
  readonly y!: Float32Array;
  readonly prevX!: Float32Array;
  readonly prevY!: Float32Array;
  readonly vx!: Float32Array;
  readonly vy!: Float32Array;
  /** Height units on one tile. */
  readonly volume!: Float32Array;
  /** Place of its slide in `Slides.list`, ticks it has hardly moved, what it carries, and a number that gives it its look. */
  readonly of = new Uint8Array(SLIDE.clods);
  readonly rest = new Uint8Array(SLIDE.clods);
  readonly cargo = new Uint8Array(SLIDE.clods);
  readonly wood = new Uint8Array(SLIDE.clods);
  readonly look = new Uint8Array(SLIDE.clods);
  readonly age = new Uint16Array(SLIDE.clods);
  readonly tile = new Int32Array(SLIDE.clods);

  constructor() {
    for (const key of FLOATS) Object.assign(this, { [key]: new Float32Array(SLIDE.clods) });
  }

  /** Adds one that lies still; returns its place, or -1. */
  add(world: World, x: number, y: number, volume: number, of: number, look: number): number {
    if (this.count >= SLIDE.clods) return -1;
    const k = this.count++;
    this.x[k] = this.prevX[k] = x;
    this.y[k] = this.prevY[k] = y;
    this.vx[k] = this.vy[k] = 0;
    this.volume[k] = volume;
    this.of[k] = of;
    this.look[k] = look;
    this.rest[k] = this.cargo[k] = this.wood[k] = this.age[k] = 0;
    this.tile[k] = world.at(x, y);
    return k;
  }

  /** The last one takes its place. */
  remove(k: number): void {
    const last = --this.count;
    if (k === last) return;
    for (const key of FLOATS) this[key][k] = this[key][last];
    this.of[k] = this.of[last];
    this.rest[k] = this.rest[last];
    this.cargo[k] = this.cargo[last];
    this.wood[k] = this.wood[last];
    this.look[k] = this.look[last];
    this.age[k] = this.age[last];
    this.tile[k] = this.tile[last];
  }
}
