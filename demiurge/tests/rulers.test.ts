import { describe, expect, it } from 'vitest';
import type { Kingdom } from '../src/civ/Kingdoms';
import { fromPeople } from '../src/civ/Knowledge';
import { FIRST_RACE, CITY, JOB, PERSON, RACES, RULER, TICKS_PER_YEAR, TRAITS, yearsToTicks } from '../src/engine/config';
import type { Sim } from '../src/engine/Sim';
import { t } from '../src/engine/strings';
import { describeCity } from '../src/inspect/city';
import { describePerson } from '../src/inspect/person';
import { leaning, traitsOf } from '../src/realm/Character';
import { mourn, rulerOf } from '../src/realm/Rulers';
import { claimants } from '../src/realm/Succession';
import { STATE } from '../src/sim/Creatures';
import { adopt, city, flat, law, run, town } from './worlds';

const MOURNING = yearsToTicks(RULER.mourning) + CITY.census * 2;

function realmOf(s: Sim, c: { realm: number }): Kingdom {
  const k = s.kingdoms.get(c.realm);
  if (!k) throw new Error('no kingdom');
  return k;
}

describe('character', () => {
  it('is always the same for the same person, and never holds both sides of a trait', () => {
    const s = flat();
    for (let race = 0; race < RACES.length; race++) {
      for (let n = 0; n < 60; n++) {
        const i = s.animals.spawn(s, FIRST_RACE + race, 60 + n, 60 + race, 0);
        const traits = traitsOf(s, i);
        expect(traitsOf(s, i)).toEqual(traits);
        expect(traits.length).toBeGreaterThanOrEqual(PERSON.traits);
        expect(new Set(traits.map((trait) => trait >> 1)).size).toBe(traits.length);
      }
    }
  });

  it('leans the way of a people: more brave orcs than elves, more clever elves than orcs', () => {
    const s = flat();
    const count = (race: number, key: string): number => {
      let n = 0;
      for (let k = 0; k < 300; k++) {
        const i = s.animals.spawn(s, FIRST_RACE + race, 40 + (k % 100), 40 + race * 4, 0);
        if (traitsOf(s, i).some((trait) => TRAITS[trait].key === key)) n++;
      }
      return n;
    };
    expect(count(3, 'brave')).toBeGreaterThan(count(1, 'brave') * 1.3);
    expect(count(1, 'clever')).toBeGreaterThan(count(3, 'clever') * 1.3);
  });
});

describe('rulers', () => {
  it('are crowned with the kingdom, live in the capital and do nothing but rule', () => {
    const s = flat();
    const seen: string[] = [];
    s.events.on('ruler.crowned', ({ data }) => seen.push(String(data?.claim)));
    const c = city(s, 100, 100, 6);
    run(s, CITY.census * 2);
    expect(realmOf(s, c).ruler).toBeNull();
    for (let n = 0; n < 6; n++) s.cities.join(s, s.animals.spawn(s, FIRST_RACE, 100, 104, 0), c);
    run(s, CITY.census * 3);
    const i = rulerOf(s, realmOf(s, c));
    expect(i).toBeGreaterThanOrEqual(0);
    expect(seen).toEqual(['founder']);
    run(s, TICKS_PER_YEAR / 4);
    expect(s.animals.pool.job[i]).toBe(JOB.ruler);
    expect(s.animals.pool.city[i]).toBe(c.id);
    expect(c.jobs[JOB.ruler]).toBe(1);
  });

  it('hand the crown on to their oldest child after a time of mourning', () => {
    const s = flat();
    const c = town(s, 20);
    const k = realmOf(s, c);
    const first = rulerOf(s, k);
    const others = c.members.filter((i) => i !== first);
    const [older, younger] = others;
    law(s, c, 'eldest');
    adopt(s, first, older, 24);
    adopt(s, first, younger, 19);
    const names: string[] = [];
    s.events.on('ruler.died', ({ data }) => names.push(String(data?.cause)));
    s.animals.kill(s, first, 'slain');
    expect(rulerOf(s, k)).toBe(-1);
    run(s, CITY.census);
    expect(names).toEqual(['slain']);
    expect(rulerOf(s, k)).toBe(-1);
    expect(claimants(s, k)[0].i).toBe(older);
    run(s, MOURNING);
    expect(rulerOf(s, k)).toBe(older);
    expect(k.ruler?.number).toBe(2);
  });

  it('are chosen by the people when there is no heir, and old people are not', () => {
    const s = flat();
    const c = town(s, 20);
    const k = realmOf(s, c);
    const { pool } = s.animals;
    const first = rulerOf(s, k);
    const elder = c.members.find((i) => i !== first) ?? -1;
    pool.age[elder] = pool.life[elder] * 0.9;
    s.animals.kill(s, first, 'age');
    expect(claimants(s, k).some(({ i }) => i === elder)).toBe(false);
    run(s, MOURNING);
    expect(rulerOf(s, k)).toBeGreaterThanOrEqual(0);
    expect(rulerOf(s, k)).not.toBe(elder);
  });

  it('vanish without a trace and are still replaced', () => {
    const s = flat();
    const c = town(s, 20);
    const k = realmOf(s, c);
    s.animals.pool.release(rulerOf(s, k));
    run(s, MOURNING + CITY.census * 2);
    expect(rulerOf(s, k)).toBeGreaterThanOrEqual(0);
    expect(k.ruler?.number).toBe(2);
  });

  it('move to a new capital by themselves', () => {
    const s = flat();
    const a = town(s, 20);
    const k = realmOf(s, a);
    const b = town(s, 14, 140, 100);
    s.kingdoms.join(s, b, k);
    run(s, CITY.census * 2);
    const i = rulerOf(s, k);
    k.capital = b.id;
    run(s, TICKS_PER_YEAR);
    const { pool } = s.animals;
    expect(rulerOf(s, k)).toBe(i);
    expect(pool.city[i]).toBe(b.id);
    expect(Math.hypot(pool.x[i] - b.x, pool.y[i] - b.y)).toBeLessThan(20);
    expect(pool.state[i]).not.toBe(STATE.dead);
  });

  it('change how fast a kingdom learns', () => {
    const s = flat();
    const k = realmOf(s, town(s, 20));
    if (!k.ruler) throw new Error('no ruler');
    const at = (key: string): number => {
      if (k.ruler) k.ruler.traits = [TRAITS.findIndex((trait) => trait.key === key)];
      return fromPeople(k);
    };
    expect(at('clever') / at('brave')).toBeCloseTo(1.25);
    expect(at('simple')).toBeLessThan(at('brave'));
    expect(leaning([0, 0], 'war')).toBeCloseTo(0.5);
  });

  it('explain themselves in the Inspector', () => {
    const s = flat();
    const c = town(s, 20);
    const k = realmOf(s, c);
    const i = rulerOf(s, k);
    const row = describeCity(s, c).sections[0].rows.find(({ label }) => label === 'Ruler');
    expect(row?.value).toContain(k.ruler?.name);
    expect(describeCity(s, c).actions.map(({ id }) => id)).toContain('ruler');
    const model = describePerson(s, i, false);
    expect(model.title).toMatch(/^(King|Queen) /);
    expect(model.sections.find(({ label }) => label === 'Crown')?.rows).toHaveLength(2);
    const nature = model.sections.find(({ label }) => label === 'Character')?.rows ?? [];
    expect(nature.map(({ label }) => label)).toEqual(traitsOf(s, i).map((n) => t(`trait.${TRAITS[n].key}`)));
    for (const { why } of nature) expect(why).toMatch(/On the throne: /);
    mourn(s, i, 'age');
    expect(describeCity(s, c).sections[0].rows.find(({ label }) => label === 'Ruler')?.value).toBe('The throne is empty');
  });
});
