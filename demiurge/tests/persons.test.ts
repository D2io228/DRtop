import { describe, expect, it } from 'vitest';
import { bladeOf, softness } from '../src/civ/Combat';
import { BUILDING, FIRST_RACE, INBORN, JOB, PERSON, RACES, SPECIE, TICKS_PER_YEAR, TRAITS, TRAIT_GIFTS, type TraitKey } from '../src/engine/config';
import type { Sim } from '../src/engine/Sim';
import { bestow, edgeOf, natureOf } from '../src/folk/Nature';
import { ageOf, lives, ROOT, slotOf, type Person } from '../src/folk/Person';
import { describePerson } from '../src/inspect/person';
import { ACTION } from '../src/sim/Creatures';
import { build, city, flat, run, town } from './worlds';

const trait = (key: TraitKey): number => TRAITS.findIndex((one) => one.key === key);
const spawn = (s: Sim, x: number, race = 0): number => s.animals.spawn(s, FIRST_RACE + race, x, 100, 0);
/** A nature of our own choosing. */
function make(s: Sim, i: number, ...keys: TraitKey[]): void {
  s.folk.of(s, i);
  s.animals.pool.life[i] = 60;
  Object.assign(s.folk.of(s, i), { traits: keys.map(trait) });
  s.folk.of(s, i).temper.fill(0.5);
  bestow(s, i, s.folk.of(s, i));
  s.animals.pool.life[i] *= 1 + edgeOf(s.folk.of(s, i).race, keys.map(trait), 'life');
}

describe('a person', () => {
  it('has a record from the first moment on, and it outlives the body', () => {
    const s = flat();
    const c = city(s, 100, 100, 8);
    const { pool } = s.animals;
    const i = c.members[3];
    const person = s.folk.of(s, i);
    expect(person).toMatchObject({ race: 0, mother: 0, father: 0, died: -1, birthplace: '' });
    expect(s.folk.get(pool.who[i])).toBe(person);
    expect(Math.abs(ageOf(s, person) - pool.age[i])).toBeLessThan(0.5);
    expect(slotOf(s, person)).toBe(i);
    run(s, 40);
    s.animals.kill(s, i, 'slain');
    expect(lives(person)).toBe(false);
    expect(person).toMatchObject({ died: s.tick, cause: 'slain', home: c.name });
    run(s, TICKS_PER_YEAR);
    // Somebody else may have the body by now, but not the record.
    expect(slotOf(s, person)).toBe(-1);
    expect(s.folk.get(person.id)?.name).toBe(person.name);
  });

  it('of a town knows both parents, and they know the child', () => {
    const s = flat();
    const c = town(s, 24);
    const before = s.folk.all.length;
    run(s, TICKS_PER_YEAR * 6);
    const born = s.folk.all.slice(before).filter((p): p is Person => p !== null);
    expect(born.length).toBeGreaterThan(3);
    for (const child of born) {
      const [mother, father] = [s.folk.get(child.mother), s.folk.get(child.father)];
      expect(mother?.female).toBe(true);
      expect(father?.female).toBe(false);
      expect(mother?.children).toContain(child.id);
      expect(father?.children).toContain(child.id);
      expect(child.birthplace).toBe(c.name);
      expect(child.born).toBeGreaterThan(0);
    }
    const child = born.find(lives);
    const row = child && describePerson(s, slotOf(s, child), false).sections.flatMap(({ rows }) => rows).find(({ label }) => label === 'Born');
    expect(row?.why).toBe(`In ${c.name}.`);
  });

  it('is forgotten at last, the oldest first, and nothing breaks', () => {
    const s = flat();
    const { all } = s.folk;
    for (let n = 0; n < PERSON.remember + 40; n++) {
      const i = spawn(s, 60 + (n % 90));
      s.folk.of(s, i);
      s.animals.kill(s, i, 'age');
      s.animals.pool.release(i);
      s.folk.tick(s);
    }
    expect(all.filter((p) => p !== null)).toHaveLength(PERSON.remember);
    expect(all[1]).toBeNull();
    expect(all.at(-1)).not.toBeNull();
  }, 20_000);
});

describe('traits', () => {
  const of = (...keys: TraitKey[]): Person => ({ traits: keys.map(trait) }) as unknown as Person;
  const share = (count: number, test: (seed: number) => boolean): number => {
    let n = 0;
    for (let seed = 1; seed <= count; seed++) if (test(seed * 7919)) n++;
    return n / count;
  };

  it('run in the family, now and then turned into their opposite', () => {
    const [strong, weak] = [trait('strong'), trait('weak')];
    const has = (seed: number, mother: Person | null, father: Person | null, which: number): boolean => natureOf(seed, 0, mother, father).traits.includes(which);
    const alone = share(6000, (seed) => has(seed, null, null, strong));
    const one = share(6000, (seed) => has(seed, of('strong'), of('calm'), strong));
    const both = share(6000, (seed) => has(seed, of('strong'), of('strong'), strong));
    expect(alone).toBeLessThan(0.15);
    expect(one).toBeGreaterThan(alone * 3);
    expect(both).toBeGreaterThan(one * 1.3);
    const turned = share(6000, (seed) => {
      const { traits, roots } = natureOf(seed, 0, of('strong'), of('strong'));
      const n = traits.indexOf(weak);
      return n >= 0 && (roots[n] === ROOT.notMother || roots[n] === ROOT.notFather);
    });
    expect(turned).toBeGreaterThan(0.01);
    expect(turned).toBeLessThan(0.12);
  });

  it('are never too many, never both sides of one, and all of them do something', () => {
    const [mother, father] = [of('strong', 'brave', 'kind', 'lucky'), of('clever', 'pious', 'lazy', 'grim')];
    for (let seed = 1; seed < 3000; seed++) {
      const { traits, roots } = natureOf(seed, seed % RACES.length, mother, father);
      expect(traits.length).toBeGreaterThanOrEqual(PERSON.traits);
      expect(traits.length).toBeLessThanOrEqual(PERSON.most);
      expect(roots).toHaveLength(traits.length);
      expect(new Set(traits.map((n) => n >> 1)).size).toBe(traits.length);
      expect(Math.max(...traits)).toBeLessThan(INBORN);
    }
    for (let n = 0; n < INBORN; n++) expect(Object.values(TRAIT_GIFTS[n]).some((gift) => gift !== 0)).toBe(true);
  });

  it('leave the average person of a people where they were', () => {
    for (let race = 0; race < RACES.length; race++) {
      for (const gift of ['force', 'toil', 'frail', 'heart', 'life', 'wits', 'social'] as const) {
        let sum = 0;
        for (let seed = 1; seed <= 4000; seed++) sum += edgeOf(race, natureOf(seed * 31, race, null, null).traits, gift);
        expect(Math.abs(sum / 4000)).toBeLessThan(0.02);
      }
    }
  });

  it('decide how hard somebody hits, how much it hurts, how long they live and whether they stand', () => {
    const s = flat();
    const [a, b] = [spawn(s, 100), spawn(s, 101)];
    make(s, a, 'strong', 'hardy', 'brave');
    make(s, b, 'weak', 'sickly', 'craven');
    const { pool } = s.animals;
    expect(bladeOf(s, a) / bladeOf(s, b)).toBeCloseTo(1.25 / 0.8, 1);
    expect(softness(s, a)).toBe(softness(s, b));
    pool.health[a] = pool.health[b] = 1;
    s.animals.hurt(s, a, 0.4, 'slain');
    s.animals.hurt(s, b, 0.4, 'slain');
    expect(pool.health[a]).toBeGreaterThan(pool.health[b] + 0.15);
    expect(pool.life[a]).toBeGreaterThan(pool.life[b] * 1.3);
    // The same wolf, the same wounds: one stands, the other runs.
    const wolf = s.animals.spawn(s, SPECIE.wolf, 104, 100, 0);
    pool.hunger[wolf] = 0.95;
    pool.action[wolf] = ACTION.hunt;
    pool.health[a] = pool.health[b] = 0.8;
    const choices = [a, b].map((i) => {
      pool.x[a] = pool.x[b] = 60;
      pool.x[i] = 101;
      pool.target[wolf] = pool.handle(i);
      s.animals.hash.rebuild(pool);
      s.people.mind.consider(s, i);
      return s.people.mind.scores[ACTION.fight] - s.people.mind.scores[ACTION.flee];
    });
    expect(choices[0]).toBeGreaterThan(choices[1]);
  });

  it('show in the stores of a town: the diligent bring home more than the lazy', () => {
    // One town alone has its luck with fires and sites: three of each.
    const [much, little] = (['diligent', 'lazy'] as const).map((key) => {
      let won = 0;
      for (const seed of ['a', 'b', 'c']) {
        const s = flat(seed);
        const c = town(s, 24);
        build(s, c, BUILDING.store, 110, 92);
        for (const i of c.members) make(s, i, key);
        for (let year = 0; year < 3; year++) {
          run(s, TICKS_PER_YEAR);
          won += c.won.reduce((sum, n) => sum + n, 0);
        }
      }
      return won;
    });
    expect([much, little, much > little * 1.1]).toEqual([much, little, true]);
  }, 90_000);

  it('let the lucky get away from what kills others', () => {
    const s = flat();
    const survivors = (key: TraitKey): number => {
      let n = 0;
      for (let k = 0; k < 200; k++) {
        const i = spawn(s, 60 + (k % 80));
        make(s, i, key);
        s.animals.hurt(s, i, 9, 'fall');
        if (s.animals.pool.health[i] > 0) n++;
      }
      return n;
    };
    expect(survivors('hapless')).toBe(0);
    const lucky = survivors('lucky');
    expect(lucky).toBeGreaterThan(50);
    expect(lucky).toBeLessThan(90);
  });

  it('are read in the Inspector: what they do, and from whom they are', () => {
    const s = flat();
    const c = town(s, 24);
    run(s, TICKS_PER_YEAR * 8);
    let inherited = 0;
    for (const i of c.members) {
      const nature = describePerson(s, i, false).sections.find(({ label }) => label === 'Character');
      const { traits, roots, mother } = s.folk.of(s, i);
      expect(nature?.rows).toHaveLength(traits.length);
      nature?.rows.forEach(({ why }, n) => {
        expect(why).not.toMatch(/[{}]|undefined|NaN/);
        if (roots[n] !== ROOT.own) inherited++;
        const from = ['Not from the parents', 'From the mother.', 'From the father.', 'opposite of the mother', 'opposite of the father'];
        const known = roots[n] !== ROOT.own || mother !== 0;
        for (const [k, text] of from.entries()) expect(why?.includes(text)).toBe(known && roots[n] === k);
      });
    }
    expect(inherited).toBeGreaterThan(0);
    expect(c.jobs[JOB.ruler]).toBe(1);
  }, 20_000);
});
