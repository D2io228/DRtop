import { DRAGON, HIDES, secondsToTicks, TICKS_PER_SEASON, yearsToTicks } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { dragonName } from '../civ/Naming';
import { FLAG, type Cause } from '../sim/Creatures';
import type { Heat } from '../sim/Heat';
import { isAlive, isFlying, MOOD, type Dragon } from './Dragon';
import { mend, wither } from './Lair';
import { live } from './Life';
import { towers } from './Slayers';

/** Ticks after which somebody who still burns, burns on their own account. */
const LIT = secondsToTicks(16);
const FADES = 1 - DRAGON.anger.fades / 4;
/** Distance at which a flame frightens; dragons are measured on the same scale. */
const SCALE = 4;
/** Share of the dread that a sleeping one spreads. */
const ASLEEP = 0.45;

/** Dragons: single beings, not part of the pool of creatures. The dead stay in the list until their bones are dust. */
export class Dragons implements System {
  readonly id = 'dragons';
  readonly every = 1;
  readonly list: Dragon[] = [];
  /** Whom a dragon has set on fire: handle → its number, and the tick. */
  private readonly lit = new Map<number, { readonly by: number; readonly at: number }>();
  private count = 0;

  init(s: Sim): void {
    this.list.length = 0;
    this.lit.clear();
    this.count = 0;
    s.events.on('building.lost', ({ data }) => this.ruined(s, Number(data?.city), String(data?.cause)));
  }

  get(id: number): Dragon | null {
    return this.list.find((d) => d.id === id) ?? null;
  }

  get living(): number {
    let n = 0;
    for (const d of this.list) if (isAlive(d)) n++;
    return n;
  }

  get full(): boolean {
    return this.living >= DRAGON.most;
  }

  /** One comes down from the sky over x, y, and flies to the lair it has chosen. */
  call(s: Sim, x: number, y: number, lair: { readonly x: number; readonly y: number }): Dragon {
    const { rng } = s;
    const dir = Math.atan2(lair.y - y, lair.x - x);
    const d: Dragon = {
      id: ++this.count, name: dragonName(s, this.list), hide: this.count % HIDES.length === 1 ? 0 : rng.int(0, HIDES.length - 1), since: s.tick,
      x: x - Math.cos(dir) * 12, y: y - Math.sin(dir) * 12, z: DRAGON.height.arrive, prevX: x, prevY: y, prevZ: DRAGON.height.arrive,
      dir, speed: DRAGON.speed.cruise, beat: 0, mood: MOOD.arrive, moodAt: s.tick, until: 0, health: 1, fresh: 1, hurtAt: -1e9, hunger: 0.2, goalX: x, goalY: y,
      city: 0, prey: -1, passes: 0, outward: false, desperate: false, blaze: null, breathes: 0, breathAt: 0, tailAt: 0, lairX: lair.x, lairY: lair.y, settled: false,
      waste: 0, hoard: rng.range(8, 30), loot: 0, people: 0, beasts: 0, houses: 0, raids: [], wounds: new Map(), foes: new Set(), anger: new Map(), reasons: [], slayer: '', slayerId: 0, slayerRealm: '', slayerRealmId: 0,
    };
    d.prevX = d.x;
    d.prevY = d.y;
    this.list.push(d);
    s.effects.sound('roar', x, y, 1.2);
    s.effects.shake(0.3, x, y);
    s.effects.scatterBirds(x, y, 26);
    s.events.emit('dragon.came', 3, { dragon: d.id, name: d.name }, x, y);
    return d;
  }

  tick(s: Sim): void {
    if (this.list.length === 0) return;
    for (let n = this.list.length - 1; n >= 0; n--) {
      const d = this.list[n];
      d.prevX = d.x;
      d.prevY = d.y;
      d.prevZ = d.z;
      live(s, d);
      if (d.mood === MOOD.dead && s.tick - d.moodAt > yearsToTicks(DRAGON.lair.bones)) {
        this.list.splice(n, 1);
        mend(s, d);
      }
    }
    towers(s);
    if (s.tick % TICKS_PER_SEASON !== 0) return;
    for (const d of this.list) {
      const { anger, wounds } = d;
      wither(s, d);
      for (const [id, points] of anger) points < 1 ? anger.delete(id) : anger.set(id, points * FADES);
      for (const [id, share] of wounds) share < 0.01 ? wounds.delete(id) : wounds.set(id, share * 0.94);
    }
    for (const [handle, { at }] of this.lit) if (s.tick - at > LIT) this.lit.delete(handle);
  }

  /** The nearest living dragon within so many tiles; sleeping ones only if asked for. */
  near(x: number, y: number, reach: number, asleep = false): Dragon | null {
    let best: Dragon | null = null;
    let least = reach;
    for (const d of this.list) {
      if (!isAlive(d) || (!asleep && d.mood === MOOD.rest)) continue;
      const far = Math.hypot(d.x - x, d.y - y);
      if (far >= least) continue;
      least = far;
      best = d;
    }
    return best;
  }

  /** A dragon frightens like a fire, only from much farther away. */
  scare(x: number, y: number, out: Heat): void {
    for (const d of this.list) {
      if (!isAlive(d)) continue;
      const far = (Math.hypot(d.x - x, d.y - y) / (DRAGON.dread * (d.mood === MOOD.rest ? ASLEEP : 1))) * SCALE;
      if (far > SCALE || far >= out.fireAt) continue;
      out.fireAt = far;
      out.fireX = d.x;
      out.fireY = d.y;
      out.dragon = d.id;
    }
  }

  /** What happens to somebody from now on is the work of this dragon. */
  touch(s: Sim, i: number, d: Dragon): void {
    this.lit.set(s.animals.pool.handle(i), { by: d.id, at: s.tick });
  }

  ignite(s: Sim, i: number, d: Dragon): void {
    s.animals.pool.flags[i] |= FLAG.burning;
    this.touch(s, i, d);
  }

  /** Slot `i` dies of `cause`. If a dragon is behind it, it goes into its record. Returns the true cause. */
  blame(s: Sim, i: number, cause: Cause): Cause {
    const { pool } = s.animals;
    const mark = this.lit.get(pool.handle(i));
    if (!mark || (cause !== 'dragon' && cause !== 'fire')) return cause;
    const d = this.get(mark.by);
    this.lit.delete(pool.handle(i));
    if (!d || (cause === 'fire' && s.tick - mark.at > LIT)) return cause;
    if (pool.city[i] === 0) d.beasts++;
    else {
      d.people++;
      const raid = d.raids.at(-1);
      if (raid && raid.city === pool.city[i]) raid.people++;
    }
    return 'dragon';
  }

  /** A house is gone. Did a dragon set fire to the city? */
  private ruined(s: Sim, city: number, cause: string): void {
    if (cause !== 'fire' || city === 0) return;
    for (const d of this.list) {
      const raid = d.raids.at(-1);
      if (!raid || raid.city !== city || s.tick - raid.at > yearsToTicks(1)) continue;
      raid.houses++;
      d.houses++;
      const c = s.cities.get(city);
      if (c && isAlive(d)) d.anger.set(c.realm, (d.anger.get(c.realm) ?? 0) + DRAGON.anger.house);
      return;
    }
  }

  /** Erases dragons, bones and lairs whose middle lies here. Returns how many. */
  erase(s: Sim, inside: (x: number, y: number) => boolean): number {
    let n = 0;
    for (let k = this.list.length - 1; k >= 0; k--) {
      const d = this.list[k];
      if (!inside(d.x, d.y - (isFlying(d) ? d.z : 0.5))) continue;
      s.effects.burst('poof', d.x, d.y, 4, d.z + 0.6);
      this.list.splice(k, 1);
      mend(s, d);
      n++;
    }
    return n;
  }
}
