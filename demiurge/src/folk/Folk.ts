import { FIRST_RACE, JOBS, LEGENDS, NEED_KEYS, PERSON, TICKS_PER_YEAR } from '../engine/config';
import { hash2 } from '../engine/Rng';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { givenName } from '../civ/Naming';
import { FLAG, type Cause } from '../sim/Creatures';
import { lose, recall } from '../mind/Recall';
import { temperOf } from '../mind/Temper';
import { guiseOf } from './Guise';
import { bestow, edgeOf, natureOf } from './Nature';
import { HEALTHY, ORIGIN, type Person } from './Person';
import { pastOf } from './Skill';
import { part } from './Couples';
import { grieve } from './Ties';

/** Everybody who lives and has lived. Bodies come and go in the creature pool; `pool.who` leads to these records. */
export class Folk implements System {
  readonly id = 'folk';
  readonly every = 1;
  /** By number; 0 is never used, null = forgotten. */
  readonly all: Array<Person | null> = [null];
  /** Bodies without a record: whoever makes one still has to say who they are. */
  private readonly fresh: number[] = [];
  /** Numbers of the dead in the order in which they died. */
  private readonly dead: number[] = [];

  init(): void {
    this.all.length = 1;
    this.fresh.length = this.dead.length = 0;
  }

  tick(s: Sim): void {
    if (this.fresh.length > 0) this.greet(s);
    if (this.dead.length > PERSON.remember) this.forget();
  }

  /** A new body has appeared. */
  expect(handle: number): void {
    this.fresh.push(handle);
  }

  get(id: number): Person | null {
    return this.all[id] ?? null;
  }

  /** The record of a body. */
  of(s: Sim, i: number): Person {
    const { who } = s.animals.pool;
    if (who[i] === 0) this.greet(s);
    const person = this.all[who[i]];
    if (!person) throw new Error(`nobody knows who ${i} is`);
    return person;
  }

  /** The end of a life, not of the record. */
  close(s: Sim, i: number, cause: Cause): void {
    const person = this.of(s, i);
    const home = s.cities.get(s.animals.pool.city[i]);
    person.died = s.tick;
    person.cause = cause;
    person.guise = guiseOf(s, i);
    if (home) person.home = home.name;
    part(s, person);
    grieve(s, person);
    lose(s, person);
    s.families.bury(s, person);
    this.dead.push(person.id);
  }

  /** Gives a name, a nature and a place in their family to everybody who is new, in the order in which they came. */
  private greet(s: Sim): void {
    const { pool } = s.animals;
    for (const handle of this.fresh) {
      const i = pool.resolve(handle);
      if (i < 0) continue;
      const id = this.all.length;
      const seed = hash2(id, 0, s.world.params.seed.value ^ 0x2c9b);
      const race = pool.species[i] - FIRST_RACE;
      const female = (pool.flags[i] & FLAG.female) !== 0;
      const [mother, father] = [this.whose(s, pool.mother[i]), this.whose(s, pool.father[i])];
      const { traits, roots } = natureOf(seed, race, mother, father);
      const home = s.cities.get(pool.city[i])?.name ?? '';
      const culture = s.cultures.raise(s, race, pool.x[i], pool.y[i], mother, father, seed);
      const skills = new Float32Array(JOBS.length);
      if (!mother) pastOf(skills, seed, race, pool.age[i]);
      const person: Person = {
        id, body: handle, name: givenName(culture, female, seed), race, female, culture: culture.id, looks: pool.variant[i], born: s.tick - Math.round(pool.age[i] * TICKS_PER_YEAR),
        birthplace: mother ? home : '', mother: mother?.id ?? 0, father: father?.id ?? 0, children: [], foster: 0, fosters: [], family: 0, line: 0, surname: '', affair: null, house: 0, branch: 0, faith: 0, belief: null, letters: false, origin: mother ? ORIGIN.born : ORIGIN.first, marriages: [], ties: [], mourns: 0, traits, roots, skills, temper: temperOf(seed, traits, culture, mother, father), needs: new Float32Array(NEED_KEYS.length).fill(0.6), aim: 0, aimSince: s.tick, memories: [], deeds: [], renown: 0, title: -1, ills: HEALTHY, guise: null, after: null, died: -1, cause: null, home,
      };
      this.all.push(person);
      mother?.children.push(id);
      father?.children.push(id);
      s.families.greet(s, person, mother, father, seed);
      const faith = s.faiths.get(s.faiths.taught(mother, father, seed));
      if (faith && faith.lost < 0) s.faiths.convert(s, person, faith, 'born', (mother?.faith === faith.id ? mother : father)?.id ?? 0);
      s.houses.born(s, person, mother, father, seed);
      pool.who[i] = id;
      bestow(s, i, person);
      pool.life[i] *= 1 + edgeOf(race, traits, 'life');
      for (const parent of [mother, father]) if (parent) recall(s, parent, 'child', person.name, id);
    }
    this.fresh.length = 0;
  }

  private whose(s: Sim, handle: number): Person | null {
    const { pool } = s.animals;
    const i = pool.resolve(handle);
    return i < 0 ? null : this.get(pool.who[i]);
  }

  /** The one who has been dead for longest makes room. The dead of ruling houses and those who made a name for themselves are never forgotten. */
  private forget(): void {
    const id = this.dead.shift();
    const person = this.get(id ?? 0);
    if (person && person.house === 0 && person.renown < LEGENDS.from) this.all[person.id] = null;
  }
}
