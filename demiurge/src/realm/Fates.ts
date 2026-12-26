import { FATES, isPerson, JOB, secondsToTicks, TICKS_PER_YEAR, yearsToTicks } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import type { Kingdom } from '../civ/Kingdoms';
import { NONE, STATE } from '../sim/Creatures';
import { MATURITY } from '../sim/Kinds';
import { leave } from '../sim/Shelter';
import { divineAim } from './Causes';
import { traitsOf } from './Character';
import { remember } from './Memory';
import { rulerOf } from './Rulers';
import type { War } from './Wars';

const { madness, discord, inspire } = FATES;
const RAVES = yearsToTicks(madness.lasts);
const REIGNS = yearsToTicks(madness.reign);

/** What a god has done to minds and kingdoms, for as long as it lasts. */
export class Fates implements System {
  readonly id = 'fates';
  readonly every = 10;
  /** Handles of everybody who is out of their mind, and of all living heroes. */
  readonly mad: number[] = [];
  readonly heroes: number[] = [];
  /** Does anybody rave at the moment? */
  frenzy = false;

  init(): void {
    this.mad.length = this.heroes.length = 0;
    this.frenzy = false;
  }

  tick(s: Sim): void {
    const { pool } = s.animals;
    const gone = (handle: number): boolean => {
      const i = pool.resolve(handle);
      return i < 0 || pool.state[i] === STATE.dead;
    };
    this.frenzy = false;
    for (let n = this.mad.length - 1; n >= 0; n--) {
      const i = gone(this.mad[n]) ? NONE : pool.resolve(this.mad[n]);
      if (i >= 0 && pool.mad[i] > s.tick) this.frenzy ||= pool.job[i] !== JOB.ruler;
      else if (i >= 0) this.heal(s, i);
      else this.mad.splice(n, 1);
    }
    for (let n = this.heroes.length - 1; n >= 0; n--) if (gone(this.heroes[n])) this.heroes.splice(n, 1);
    const sign = Math.floor(s.tick / this.every) % Math.round(secondsToTicks(FATES.sign) / this.every) === 0;
    for (const k of s.kingdoms.list) {
      if (k.inspired === 0 && k.discord === 0) continue;
      k.inspired = Math.max(0, k.inspired - this.every / TICKS_PER_YEAR);
      k.discord = Math.max(0, k.discord - this.every / TICKS_PER_YEAR);
      if (sign) for (const c of k.cities) s.effects.burst(k.inspired > 0 ? 'insight' : 'gloom', c.x, c.y, k.inspired > 0 ? 0.5 : 0.8, 1);
    }
  }

  /** Can this one lose their mind? Children are spared. */
  private frail(s: Sim, i: number): boolean {
    const { pool } = s.animals;
    return pool.alive[i] === 1 && isPerson(pool.species[i]) && pool.state[i] !== STATE.dead && pool.state[i] !== STATE.held && pool.age[i] >= MATURITY[pool.species[i]];
  }

  /** Is there anybody in a circle who could lose their mind? */
  reaches(s: Sim, x: number, y: number, radius: number): boolean {
    const { pool } = s.animals;
    for (let i = 0; i < pool.count; i++) if (Math.hypot(pool.x[i] - x, pool.y[i] - y) <= radius && this.frail(s, i)) return true;
    return false;
  }

  /** Everybody in a circle goes mad. Returns how many, and the kingdoms whose rulers were among them. */
  madden(s: Sim, x: number, y: number, radius: number): { people: number; thrones: Kingdom[] } {
    const { pool } = s.animals;
    const thrones: Kingdom[] = [];
    let people = 0;
    for (let i = 0; i < pool.count; i++) {
      if (Math.hypot(pool.x[i] - x, pool.y[i] - y) > radius || !this.frail(s, i)) continue;
      const rules = pool.job[i] === JOB.ruler;
      const handle = pool.handle(i);
      if (!this.mad.includes(handle)) this.mad.push(handle);
      pool.mad[i] = s.tick + (rules ? REIGNS : Math.round(RAVES * s.rng.range(0.8, 1.2)));
      people++;
      s.effects.burst('gloom', pool.x[i], pool.y[i], 0.5, 1);
      if (!rules) {
        leave(s, i);
        if (pool.army[i] !== 0) s.armies.dismiss(s, i);
        pool.raid[i] = 0;
        this.frenzy = true;
        continue;
      }
      const k = this.temper(s, i);
      if (!k?.ruler) continue;
      thrones.push(k);
      s.events.emit('ruler.maddened', 2, { person: k.ruler.person, kingdom: k.id, realm: k.name, race: k.race, name: k.ruler.name, female: k.ruler.female ? 1 : 0, house: s.houses.on(k)?.id ?? 0 }, pool.x[i], pool.y[i]);
    }
    return { people, thrones };
  }

  /** Somebody comes to their senses again. */
  heal(s: Sim, i: number): void {
    const { pool } = s.animals;
    if (pool.mad[i] === 0) return;
    pool.mad[i] = 0;
    const at = this.mad.indexOf(pool.handle(i));
    if (at >= 0) this.mad.splice(at, 1);
    s.effects.burst('insight', pool.x[i], pool.y[i], 0.5, 1);
    this.temper(s, i);
  }

  /** If this one wears a crown, their kingdom will feel what has become of them. */
  private temper(s: Sim, i: number): Kingdom | null {
    const { pool } = s.animals;
    if (pool.job[i] !== JOB.ruler) return null;
    const k = s.kingdoms.get(s.cities.get(pool.city[i])?.realm ?? 0);
    if (!k?.ruler || rulerOf(s, k) !== i) return null;
    k.ruler.traits = traitsOf(s, i);
    return k;
  }

  /** A kingdom falls out with everybody it knows, and with itself. */
  sow(s: Sim, k: Kingdom): void {
    k.discord = discord.lasts;
    k.inspired = 0;
    for (const c of k.cities) {
      c.loyalty = Math.max(0, c.loyalty + discord.shock);
      s.effects.burst('gloom', c.x, c.y, 2, 1);
    }
    for (const id of k.met) {
      const o = s.kingdoms.get(id);
      const seat = o && s.cities.get(o.capital);
      if (!o || !seat) continue;
      remember(k, o, 'discord');
      remember(o, k, 'discord');
      s.effects.burst('gloom', seat.x, seat.y, 1.2, 1);
    }
  }

  /** A fire in all hearts: quarrels are forgotten, work is light, and nobody is afraid. */
  inspire(s: Sim, k: Kingdom): void {
    k.inspired = inspire.lasts;
    k.discord = 0;
    for (const c of k.cities) {
      c.loyalty = Math.min(100, c.loyalty + inspire.lift);
      s.effects.burst('insight', c.x, c.y, 2, 1);
    }
  }

  /** Two kingdoms have to fight, whether they want to or not. */
  incite(s: Sim, k: Kingdom, o: Kingdom): War {
    return s.wars.declare(s, k, o, divineAim(s, k, o));
  }
}

