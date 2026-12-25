import { AURA, AURA_KIND, AURAS, yearsToTicks } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import type { World } from '../world/World';
import { FLAG, STATE } from './Creatures';

const { fertility: FERTILITY, bless: BLESS, curse: CURSE } = AURA_KIND;
/** The kind that lifts another one; -1 = none. */
const OPPOSITE = Int8Array.from(AURAS, (_, kind) => (kind === BLESS ? CURSE : kind === CURSE ? BLESS : -1));
/** Blessing and curse on the same tile are worth nothing. */
const BOTH = (1 << BLESS) | (1 << CURSE);

/** A circle on the land that works for some years. */
export interface Aura {
  readonly kind: number;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  until: number;
  /** Changes whenever it is laid anew: the picture answers with a wave. */
  stamp: number;
}

/** What a god has laid over the land: who lives, works or grows there feels it. */
export class Auras implements System {
  readonly id = 'auras';
  readonly every = 20;
  /** The oldest first. */
  readonly list: Aura[] = [];
  private stamps = 0;

  init(): void {
    this.list.length = 0;
  }

  tick(s: Sim): void {
    const { list } = this;
    for (let k = list.length - 1; k >= 0; k--) {
      if (s.tick < list[k].until) continue;
      const aura = list[k];
      this.remove(s.world, k);
      const city = s.cities.list.find((c) => Math.hypot(c.x - aura.x, c.y - aura.y) <= aura.radius);
      s.events.emit('aura.faded', 1, { kind: aura.kind, city: city?.name ?? '' }, aura.x, aura.y);
    }
  }

  /** Which kinds work at a place, as a mask for `FATE`. */
  at(world: World, x: number, y: number): number {
    if (this.list.length === 0) return 0;
    const i = world.at(x, y);
    return i < 0 ? 0 : world.aura[i];
  }

  /** Lays a circle. One of the same kind in the same place is renewed, one of the opposite kind lifted. Returns how many were lifted. */
  cast(s: Sim, kind: number, x: number, y: number, radius: number): number {
    const { list } = this;
    const until = s.tick + yearsToTicks(AURAS[kind].years);
    let lifted = 0;
    let renewed: Aura | null = null;
    for (let k = list.length - 1; k >= 0; k--) {
      const a = list[k];
      const d = Math.hypot(a.x - x, a.y - y);
      if (a.kind === OPPOSITE[kind] && d <= radius && a.radius <= radius * AURA.wipes) {
        this.remove(s.world, k);
        lifted++;
      } else if (a.kind === kind && d <= Math.max(radius, a.radius) / 2) {
        if (a.radius > radius) renewed = a;
        else this.remove(s.world, k);
      }
    }
    if (renewed) {
      renewed.until = until;
      renewed.stamp = ++this.stamps;
    } else {
      if (list.length >= AURA.most) this.remove(s.world, 0);
      const aura = { kind, x, y, radius, until, stamp: ++this.stamps };
      list.push(aura);
      this.paint(s.world, aura);
    }
    this.touch(s, kind, x, y, radius);
    return lifted;
  }

  /** Everything that lies over a place, the newest first. */
  over(x: number, y: number): Aura[] {
    return this.list.filter((a) => Math.hypot(a.x - x, a.y - y) <= a.radius).reverse();
  }

  private remove(world: World, k: number): void {
    const [aura] = this.list.splice(k, 1);
    this.paint(world, aura);
  }

  /** Works out the masks of all tiles that a circle covers. */
  private paint(world: World, { x, y, radius }: Aura): void {
    const { w, h, aura: mask } = world;
    const near = this.list.filter((a) => Math.hypot(a.x - x, a.y - y) <= a.radius + radius + 1);
    for (let ty = Math.max(0, Math.floor(y - radius)); ty <= Math.min(h - 1, y + radius); ty++) {
      for (let tx = Math.max(0, Math.floor(x - radius)); tx <= Math.min(w - 1, x + radius); tx++) {
        let bits = 0;
        for (const a of near) if (Math.hypot(tx + 0.5 - a.x, ty + 0.5 - a.y) <= a.radius) bits |= 1 << a.kind;
        mask[ty * w + tx] = (bits & BOTH) === BOTH ? bits & ~BOTH : bits;
      }
    }
    // Maps of the soil are out of date.
    world.version++;
  }

  /** What everybody in the circle feels at once. */
  private touch(s: Sim, kind: number, x: number, y: number, radius: number): void {
    const { pool } = s.animals;
    for (let i = 0; i < pool.count; i++) {
      if (pool.alive[i] === 0 || pool.state[i] === STATE.dead || Math.hypot(pool.x[i] - x, pool.y[i] - y) > radius) continue;
      if (kind === BLESS) {
        pool.health[i] = Math.min(1, pool.health[i] + AURA.relief);
        s.fates.heal(s, i);
      }
      else if (kind === FERTILITY && pool.cooldown[i] > s.tick) pool.cooldown[i] = s.tick + Math.round((pool.cooldown[i] - s.tick) * AURA.soon);
      if (pool.inside[i] !== 0) continue;
      if (kind === FERTILITY && (pool.flags[i] & FLAG.female) === 0) continue;
      s.effects.burst(kind === BLESS ? 'insight' : kind === CURSE ? 'gloom' : 'heart', pool.x[i], pool.y[i], 0.4, 0.8);
    }
  }
}
