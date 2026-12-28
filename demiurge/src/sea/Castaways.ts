import { isPerson, NAVY, secondsToTicks } from '../engine/config';
import type { City } from '../civ/City';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { STATE } from '../sim/Creatures';
import { overThere } from '../war/Voyage';
import { atWar } from './Waters';

/** Ticks between two looks. */
const EVERY = 40;
const WAITS = secondsToTicks(NAVY.strands);

/**
 * People on a foreign shore without a boat: soldiers whose fleet was sunk, crews that swam to the
 * wrong side, and those who have been left behind. Nobody waits on a beach forever. They ask for
 * shelter in the nearest town, or they begin one of their own.
 */
export class Castaways implements System {
  readonly id = 'castaways';
  readonly every = EVERY;
  /** Since when somebody (by handle) has been away from their land. */
  private readonly since = new Map<number, number>();

  init(): void {
    this.since.clear();
  }

  /** Is somebody stranded? For whoever asks what is on their mind. */
  stranded(s: Sim, i: number): boolean {
    return this.since.has(s.animals.pool.handle(i));
  }

  tick(s: Sim): void {
    const { pool } = s.animals;
    // Without boats nobody gets to a foreign shore, and whoever is on one has been seen before.
    if (this.since.size === 0 && s.boats.fleet.living === 0) return;
    const ready: number[] = [];
    for (let i = 0; i < pool.count; i++) {
      if (pool.alive[i] === 0 || !isPerson(pool.species[i]) || pool.city[i] === 0) continue;
      const handle = pool.handle(i);
      const away = this.isAway(s, i);
      const at = this.since.get(handle);
      if (!away) {
        if (at !== undefined) this.since.delete(handle);
      } else if (at === undefined) this.since.set(handle, s.tick);
      else if (s.tick - at >= WAITS) ready.push(i);
    }
    if (this.since.size > 0) for (const handle of this.since.keys()) if (pool.resolve(handle) < 0) this.since.delete(handle);
    if (ready.length > 0) this.shelter(s, ready);
  }

  /** On dry land, but not on that of the own city, and nobody will come for them. */
  private isAway(s: Sim, i: number): boolean {
    const { pool } = s.animals;
    if (pool.boat[i] !== 0 || pool.trek[i] !== 0 || pool.raid[i] !== 0 || pool.errand[i] !== 0 || pool.state[i] === STATE.dead) return false;
    const army = pool.post[i] === 0 ? null : s.armies.get(pool.army[i]);
    if (army && army.voyage && overThere(army)) return false;
    const c = s.cities.get(pool.city[i]);
    const { landmass } = s.world;
    const here = landmass[s.world.at(pool.x[i], pool.y[i])];
    return c !== null && here > 0 && here !== landmass[s.world.at(c.x, c.y)] && landmass[s.world.at(c.x, c.y)] > 0;
  }

  /** Those who stand close together stay together. */
  private shelter(s: Sim, ready: number[]): void {
    const { pool } = s.animals;
    const first = ready[0];
    const [x, y, home] = [pool.x[first], pool.y[first], s.cities.get(pool.city[first])];
    if (!home) return;
    const land = s.world.landmass[s.world.at(x, y)];
    const party = ready.filter((i) => s.cities.get(pool.city[i])?.realm === home.realm && pool.species[i] === pool.species[first] && s.world.landmass[s.world.at(pool.x[i], pool.y[i])] === land && Math.hypot(pool.x[i] - x, pool.y[i] - y) < 24);
    const to = this.haven(s, x, y, home, party.length < NAVY.colony);
    if (to || party.length >= NAVY.colony) s.treks.strand(s, home, party, to, x, y);
    // One alone, and nobody for miles: they live as people did before there were cities.
    else for (const i of party) pool.city[i] = pool.home[i] = pool.group[i] = 0;
    for (const i of party) {
      if (pool.army[i] !== 0) s.armies.dismiss(s, i);
      this.since.delete(pool.handle(i));
    }
  }

  /** A town that takes them in: an own one first, then anybody they are not at war with, and in need even the enemy. */
  private haven(s: Sim, x: number, y: number, home: City, need: boolean): City | null {
    const { world } = s;
    const land = world.landmass[world.at(x, y)];
    // No way is shorter than the straight one: the nearest are asked first, and only a few of them.
    const near: { c: City; own: boolean; dear: number; least: number }[] = [];
    for (const c of s.cities.list) {
      if (c.members.length === 0 || world.landmass[world.at(c.x, c.y)] !== land) continue;
      const own = c.realm === home.realm;
      const foe = !own && atWar(s, c.realm, home.realm);
      if (foe && !need) continue;
      const dear = own ? 0.4 : foe ? 3 : c.race === home.race ? 1 : 1.5;
      near.push({ c, own, dear, least: Math.hypot(c.x - x, c.y - y) * dear });
    }
    near.sort((a, b) => a.least - b.least);
    let best: City | null = null;
    let least = Infinity;
    for (const { c, own, dear, least: atLeast } of near.slice(0, NAVY.asks)) {
      if (atLeast >= least) break;
      const cost = s.routes.walk(s, x, y, c) * dear;
      if (cost >= least || cost > NAVY.shelter * 3 || (!own && !need && cost > NAVY.shelter)) continue;
      [best, least] = [c, cost];
    }
    return best;
  }
}
