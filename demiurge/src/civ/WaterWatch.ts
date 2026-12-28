import { BUILDING, isPerson, SEA, TICKS_PER_YEAR, WATCH, WATER } from '../engine/config';
import type { System } from '../engine/Scheduler';
import { yearOf } from '../engine/Calendar';
import type { Sim } from '../engine/Sim';
import { bankOf } from '../physics/Banks';
import type { WaterSource } from '../physics/Origin';
import type { Cause } from '../sim/Creatures';
import { passable } from '../sim/Ground';
import { DREAD, type Heat } from '../sim/Heat';
import { RUN, WALK } from '../sim/Kinds';
import { STAND } from '../world/Building';
import type { City } from './City';
import { planDike, type Dike } from './Dikes';
import { stay } from '../sim/Travel';
import { WAY, walkTo } from './Walk';

/** What a town remembers of the floods it has seen. */
export interface HighWater {
  /** Tick and origin of the last flood, and how many there have been. */
  last: number;
  source: WaterSource;
  times: number;
  /** Height of the surface at its highest, in height units. */
  mark: number;
  /** Members it has taken the last time, and the time before; -1 = there was none. */
  lost: number;
  before: number;
  /** Dry ground everybody runs to. */
  safeX: number;
  safeY: number;
  /** The bells ring from one tick to another, and have rung in time so often. */
  since: number;
  until: number;
  fled: number;
  /** Alarms in a row after which no water came. */
  vain: number;
  /** Tick from which on it is told again that they knew the signs. */
  told: number;
  /** Tiles of the river above the town at which somebody looks. */
  posts: number[];
  dike: Dike | null;
}

/**
 * The water watch. A town whose houses have stood under water, or that has lost somebody to a flood, remembers how high it was:
 * it builds higher up, heaps up dikes, and when it sees the signs again everybody runs to safe ground before the water is there.
 */
export class WaterWatch implements System {
  readonly id = 'waterWatch';
  readonly every = WATCH.every;

  init(): void {
    // All that is known stands with the towns themselves.
  }

  tick(s: Sim): void {
    const wild = s.floods.list.length > 0 || s.greatWaves.list.length > 0;
    for (const c of s.cities.list) {
      if (wild) this.measure(s, c);
      const { high } = c;
      if (!high) continue;
      this.listen(s, c, high);
      if ((s.tick + c.id * this.every) % TICKS_PER_YEAR >= this.every) continue;
      if (s.tick - high.last > WATCH.forgets * TICKS_PER_YEAR) c.high = null;
      else if (s.tick - high.last > WATCH.apart) planDike(s, c, high);
    }
  }

  /** Do houses stand under water, and how high? */
  private measure(s: Sim, c: City): void {
    const { world, waters, floods } = s;
    let deepest = -1;
    let mark = -Infinity;
    for (const b of c.buildings) {
      if (b.stand !== STAND.whole || b.type === BUILDING.dock || b.type === BUILDING.farm) continue;
      const i = b.y * world.w + b.x;
      if (world.flood[i] < WATCH.deep || world.isDeep(i)) continue;
      const surface = world.height[i] + waters.depthAt(i);
      if (surface <= mark) continue;
      mark = surface;
      deepest = i;
    }
    if (deepest >= 0) this.remember(s, c, floods.at(world, deepest)?.source ?? waters.sourceOf(s, deepest), mark);
  }

  /** Writes down how high it was. A flood long after the last one counts as another one. */
  remember(s: Sim, c: City, source: WaterSource, mark: number): HighWater {
    let { high } = c;
    if (!high) {
      high = { last: s.tick, source, times: 1, mark, lost: 0, before: -1, safeX: c.x, safeY: c.y, since: -Infinity, until: 0, fled: 0, vain: 0, told: 0, posts: [], dike: null };
      c.high = high;
      this.explore(s, c, high);
      return high;
    }
    if (s.tick - high.last > WATCH.apart) {
      high.times++;
      high.before = high.lost;
      high.lost = 0;
      high.source = source;
    }
    high.last = s.tick;
    if (mark > high.mark + 0.0003) {
      high.mark = mark;
      this.explore(s, c, high);
    }
    return high;
  }

  /** The flood has taken one of a town. */
  mourn(s: Sim, city: number, x: number, y: number, cause: Cause): void {
    const c = cause === 'drowned' || cause === 'fall' ? s.cities.get(city) : null;
    if (!c) return;
    const i = s.world.at(x, y);
    const flood = i < 0 ? null : s.floods.at(s.world, i);
    if (!flood && s.greatWaves.list.length === 0) return;
    const ground = s.world.isDeep(i) ? SEA : s.world.height[i] + s.waters.depthAt(i);
    this.remember(s, c, flood?.source ?? 'wave', Math.max(ground, SEA + 0.002)).lost++;
  }

  /** The sea has risen, and all land lies lower by so much: the marks on it and the dikes went along. A mark of the sea stays where the sea has been. */
  shifted(s: Sim, by: number): void {
    for (const { high } of s.cities.list) {
      if (!high) continue;
      const ofSea = high.source === 'sea' || high.source === 'wave';
      if (!ofSea) high.mark -= by;
      if (!high.dike) continue;
      const { dike } = high;
      if (!ofSea) dike.crown -= by;
      for (let k = 0; k < dike.ground.length; k++) dike.ground[k] -= by;
    }
  }

  /** Where it is safe, and from where the water comes. */
  private explore(s: Sim, c: City, high: HighWater): void {
    const { world, waters } = s;
    const land = world.landmass[world.at(c.x, c.y)];
    const safe = high.mark + WATCH.margin;
    let least = Infinity;
    for (let dy = -WATCH.climb; dy <= WATCH.climb; dy += 2) {
      for (let dx = -WATCH.climb; dx <= WATCH.climb; dx += 2) {
        const far = Math.hypot(dx, dy);
        const i = world.at(c.x + dx, c.y + dy);
        if (i < 0 || far > WATCH.climb || world.landmass[i] !== land || world.building[i] !== 0 || !passable(world, i, false) || world.water[i] !== WATER.none) continue;
        // If nothing is high enough, the highest there is has to do.
        const lacks = Math.max(0, safe - world.height[i]);
        const cost = far + lacks * 20000;
        if (cost >= least) continue;
        least = cost;
        high.safeX = Math.floor(c.x + dx) + 0.5;
        high.safeY = Math.floor(c.y + dy) + 0.5;
      }
    }
    high.posts.length = 0;
    let at = -1;
    let near: number = WATCH.river;
    for (let dy = -WATCH.river; dy <= WATCH.river; dy++) {
      for (let dx = -WATCH.river; dx <= WATCH.river; dx++) {
        const i = world.at(c.x + dx, c.y + dy);
        if (i < 0 || world.water[i] !== WATER.river || Math.hypot(dx, dy) - Math.min(4, world.flow[i] / 200) >= near) continue;
        near = Math.hypot(dx, dy) - Math.min(4, world.flow[i] / 200);
        at = i;
      }
    }
    for (let k = 0; k < WATCH.upstream && at >= 0; k++) {
      if (k % WATCH.marks === 0) high.posts.push(at);
      at = waters.beds.above(at);
    }
  }

  /** Is there a sign of water that this town knows? */
  private signs(s: Sim, c: City, high: HighWater): boolean {
    const { world, waters } = s;
    // Rivers wander, and what was one may be a pond now: then others are watched.
    if (high.posts.some((i) => world.water[i] !== WATER.river)) this.explore(s, c, high);
    if (s.tick - high.last < this.every * 2 && high.lost + Math.max(0, high.before) > 0 && s.floods.list.some(({ crested }) => !crested)) return true;
    // Nobody leaves the harvest for wet feet.
    const spill = WATCH.spill[high.lost + Math.max(0, high.before) > 0 ? 0 : 1] * (1 + WATCH.tires * Math.min(WATCH.vain, high.vain));
    for (const i of high.posts) if (waters.depthAt(i) > bankOf(world, i) + spill && waters.trendAt(i) > 0) return true;
    if (high.source !== 'wave' && high.source !== 'sea') return false;
    return s.greatWaves.list.some((wave) => Math.hypot(wave.x - c.x, wave.y - c.y) < WATCH.wave && s.tick - wave.born < WATCH.longest);
  }

  private listen(s: Sim, c: City, high: HighWater): void {
    const ringing = s.tick < high.until;
    if (!ringing && s.tick - high.until < WATCH.rest && high.until > 0) return;
    if (ringing && s.tick - high.since > WATCH.longest) return;
    // The first time nobody knows what it means.
    if (high.times === 1 && s.tick - high.last < WATCH.apart) return;
    if (!this.signs(s, c, high)) return;
    high.until = s.tick + WATCH.rings;
    if (ringing) {
      if (s.rng.chance(0.2)) s.effects.sound('bells', c.x, c.y, 0.8, 1.15);
      return;
    }
    // Who has climbed the hill for nothing waits longer the next time.
    high.vain = high.fled === 0 || high.last >= high.since ? 0 : high.vain + 1;
    high.since = s.tick;
    s.effects.sound('bells', c.x, c.y, 1, 1.15);
    high.fled++;
    // The first time it is worth a story, and then only when children have grown up since.
    if (s.tick < high.told) return;
    high.told = s.tick + WATCH.tells * TICKS_PER_YEAR;
    s.events.emit('water.watch', 1, { city: c.id, name: c.name, year: yearOf(high.last), source: high.source, n: c.members.length }, c.x, c.y);
  }

  /** Do the bells call this one? */
  private calls(s: Sim, i: number): HighWater | null {
    const { pool } = s.animals;
    const c = s.cities.get(pool.city[i]);
    if (!c?.high || s.tick >= c.high.until || pool.army[i] !== 0 || pool.boat[i] !== 0) return null;
    return Math.hypot(pool.x[i] - c.x, pool.y[i] - c.y) < WATCH.heard ? c.high : null;
  }

  /** People of a warned town fear water they do not see yet. */
  warn(s: Sim, i: number, out: Heat): void {
    const high = this.calls(s, i);
    if (!high || out.fireAt < 1) return;
    const { pool } = s.animals;
    const [dx, dy] = [high.safeX - pool.x[i], high.safeY - pool.y[i]];
    const far = Math.max(0.1, Math.hypot(dx, dy));
    out.fireAt = 1;
    out.fireX = pool.x[i] - dx / far;
    out.fireY = pool.y[i] - dy / far;
    out.dragon = DREAD.water;
  }

  /** On the way to safe ground, or waiting there. False if this one has to look out for itself. */
  climb(s: Sim, i: number): boolean {
    const high = this.calls(s, i);
    if (!high) return false;
    const { pool } = s.animals;
    const turn = i * 2.4;
    const spread = WATCH.stand * Math.sqrt((i % 11) / 11);
    const kind = pool.species[i];
    if (!isPerson(kind)) return false;
    // Whoever was on the way to somewhere else drops everything.
    if (Math.hypot(pool.goalX[i] - high.safeX, pool.goalY[i] - high.safeY) > WATCH.stand + 1) stay(s, i);
    return walkTo(s, i, high.safeX + Math.cos(turn) * spread, high.safeY + Math.sin(turn) * spread, 1.2, RUN[kind] / WALK[kind]) !== WAY.blocked;
  }
}
