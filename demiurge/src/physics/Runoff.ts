import { RUNOFF } from '../engine/config';
import type { World } from '../world/World';
import type { Beds } from './Beds';
import type { Shallow } from './Shallow';

/**
 * What the ground could not take is on its way down the slopes: every bed has a store that empties slowly into it, the
 * wider its valley, the slower. A river carries a little of it without rising; the rest is high water.
 */
export class Runoff {
  /** Water on its way to a bed, and where in the list that bed is (+1). */
  readonly store: Float32Array;
  /** Share of melted snow in it. */
  readonly thaw: Float32Array;
  private readonly place: Int32Array;
  private list = new Int32Array(256);
  private count = 0;

  constructor(
    { size }: World,
    private readonly beds: Beds,
  ) {
    this.store = new Float32Array(size);
    this.thaw = new Float32Array(size);
    this.place = new Int32Array(size);
  }

  /** Beds that have something coming. */
  get waiting(): number {
    return this.count;
  }

  /** `volume` height units of water leave a tile and look for their bed; `thaw` = share of them that was snow. False where they reach none. */
  send(i: number, volume: number, thaw: number): boolean {
    const bed = this.beds.outlet[i];
    if (bed < 0 || volume <= 0) return false;
    const { store } = this;
    this.thaw[bed] = (this.thaw[bed] * store[bed] + thaw * volume) / (store[bed] + volume);
    store[bed] += volume;
    if (this.place[bed] !== 0) return true;
    if (this.count === this.list.length) {
      const longer = new Int32Array(this.count * 2);
      longer.set(this.list);
      this.list = longer;
    }
    this.list[this.count] = bed;
    this.place[bed] = ++this.count;
    return true;
  }

  /** `ticks` later: what arrives in the beds. Returns how much of it is more than they carry every day. */
  tick(water: Shallow, ticks: number): number {
    const { store, place, beds, list } = this;
    let sum = 0;
    for (let k = this.count - 1; k >= 0; k--) {
      const bed = list[k];
      const comes = Math.min(1, beds.paceOf(bed) * ticks) * store[bed];
      const rises = comes - RUNOFF.usual * beds.area[bed] * ticks;
      if (rises > 0) {
        water.add(bed, rises);
        sum += rises;
      }
      store[bed] -= comes;
      if (store[bed] > RUNOFF.least) continue;
      store[bed] = 0;
      place[bed] = 0;
      const last = list[--this.count];
      if (last === bed) continue;
      list[k] = last;
      place[last] = k + 1;
    }
    return sum;
  }

  /** Rivers have moved: what waits above a bed that is none any longer goes to the one it drains to now. */
  rehome(): void {
    for (let k = this.count - 1; k >= 0; k--) {
      const bed = this.list[k];
      const to = this.beds.outlet[bed];
      if (to === bed) continue;
      const volume = this.store[bed];
      this.store[bed] = 0;
      if (to >= 0) this.send(bed, volume, this.thaw[bed]);
    }
  }
}
