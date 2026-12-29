import { describe, expect, it, vi } from 'vitest';
import { AIM, BUILDING, GOOD, JOB, MEMORY, NEED, TEMPER, TICKS_PER_YEAR, type TemperKey } from '../src/engine/config';
import type { Sim } from '../src/engine/Sim';
import { choose as pick } from '../src/civ/Vocation';
import { felled } from '../src/folk/Deeds';
import type { Person } from '../src/folk/Person';
import { describePerson } from '../src/inspect/person';
import { choose, feel } from '../src/mind/Needs';
import { weighMove } from '../src/mind/Moves';
import { fade, fearOf, recall, recallAll } from '../src/mind/Recall';
import { temperOf } from '../src/mind/Temper';
import { weighLoyalty } from '../src/realm/Loyalty';
import { sumOf } from '../src/realm/Opinions';
import { adopt, build, city, courts, flat, run, town } from './worlds';

vi.mock('../src/render/Cursors', () => ({ cursorStyle: (id: string) => id }));

const make = (p: Person, bent: Partial<Record<TemperKey, number>>): void => {
  p.temper.fill(0.5);
  for (const [key, value] of Object.entries(bent)) p.temper[TEMPER[key as TemperKey]] = value;
};
const text = (s: Sim, i: number): string => describePerson(s, i, false).sections.flatMap(({ rows }) => rows.map(({ label, value, why }) => `${label}: ${value} ${why ?? ''}`)).join('\n');

describe('what people are like', () => {
  it('comes from both parents, and from chance', () => {
    const parent = (fill: number): Person => ({ temper: new Float32Array(11).fill(fill) }) as Person;
    const mean = (mother: Person, father: Person): number => {
      let sum = 0;
      for (let seed = 1; seed <= 300; seed++) sum += temperOf(seed * 77, [], null, mother, father)[TEMPER.courage];
      return sum / 300;
    };
    expect(mean(parent(0.9), parent(0.9))).toBeGreaterThan(mean(parent(0.1), parent(0.1)) + 0.3);
    const one = Array.from({ length: 40 }, (_, seed) => temperOf(seed * 131 + 7, [], null, null, null)[TEMPER.greed]);
    expect(Math.max(...one) - Math.min(...one)).toBeGreaterThan(0.3);
  });

  it('two people in one place with the same skills choose differently, and the Inspector says why', () => {
    const s = flat();
    const c = town(s, 24);
    build(s, c, BUILDING.barracks, 88, 100);
    build(s, c, BUILDING.temple, 88, 116);
    run(s, 40);
    const [i, j] = c.members.filter((k) => s.animals.pool.age[k] > 20);
    const [a, b] = [s.folk.of(s, i), s.folk.of(s, j)];
    a.skills.fill(0.3);
    b.skills.set(a.skills);
    make(a, { courage: 0.95, aggression: 0.95, piety: 0.1 });
    make(b, { intellect: 0.95, piety: 0.8, courage: 0.1 });
    a.aim = b.aim = AIM.content;
    const left = new Int16Array(32);
    left[JOB.soldier] = left[JOB.scholar] = 1;
    s.animals.pool.job[i] = s.animals.pool.job[j] = JOB.none;
    for (const kind of ['wits', 'toil', 'social', 'heart', 'force'] as const) s.animals.pool[kind][i] = s.animals.pool[kind][j] = 0;
    for (const one of c.buildings) one.people = 0;
    expect(pick(s, c, i, left)).toBe(JOB.soldier);
    expect(pick(s, c, j, left)).toBe(JOB.scholar);
    // Both lack respect: one looks for it with a sword, the other with a book.
    for (const p of [a, b]) p.needs.fill(1);
    a.needs[NEED.esteem] = b.needs[NEED.esteem] = 0;
    choose(s, i, a);
    choose(s, j, b);
    expect([a.aim, b.aim]).toEqual([AIM.glory, AIM.fame]);
    expect(text(s, i)).toContain('Wants most: Glory Deserves more respect, and wants to win it with a weapon.');
    expect(text(s, i)).toContain('Courage: 95');
  });
});

describe('the memory of a life', () => {
  it('keeps who killed one of the family, and wants vengeance until that one is dead', () => {
    const s = flat();
    const c = town(s, 20);
    const { pool } = s.animals;
    const [child, victim, killer] = c.members.filter((k) => pool.age[k] > 18);
    adopt(s, victim, child, 25);
    const p = s.folk.of(s, child);
    make(p, { aggression: 0.95, courage: 0.8 });
    s.animals.kill(s, victim, 'slain');
    felled(s, killer, victim);
    expect(p.memories).toEqual([expect.objectContaining({ key: MEMORY.slain, who: pool.who[killer], about: s.folk.get(pool.who[victim])?.name })]);
    p.needs.fill(1);
    choose(s, child, p);
    expect(p.aim).toBe(AIM.vengeance);
    expect(text(s, child)).toContain(`${s.folk.of(s, killer).name} did it.`);
    s.animals.kill(s, killer, 'age');
    run(s, 140);
    expect(p.memories.map(({ key }) => key)).toContain(MEMORY.avenged);
    expect(p.aim).not.toBe(AIM.vengeance);
  });

  it('frightens for some years, shapes people, and fades', () => {
    const s = flat();
    const c = town(s, 12);
    const p = s.folk.of(s, c.members[0]);
    const before = p.temper[TEMPER.piety];
    recallAll(s, c, 'quake');
    expect(p.temper[TEMPER.piety]).toBeGreaterThan(before);
    expect(fearOf(s, p, c.name)).toBeCloseTo(0.7, 1);
    expect(fearOf(s, p, 'Elsewhere')).toBeLessThan(0.4);
    s.tick += TICKS_PER_YEAR * 3;
    expect(fearOf(s, p, c.name)).toBeLessThan(0.45);
    fade(p, 60);
    expect(p.memories).toEqual([]);
  });

  it('of a famine turns a town against the one who sat on the throne', () => {
    const { s, a, from } = courts(0, 1);
    run(s, 60);
    const who = a.ruler?.person ?? 0;
    expect(who).toBeGreaterThan(0);
    const before = sumOf(weighLoyalty(s, a, from).filter(({ key }) => key === 'memory'));
    s.events.emit('city.famine', 2, { city: from.id, name: from.name, why: 'drought' }, from.x, from.y);
    run(s, 60);
    expect(from.remembers).toBeLessThan(before - 20);
    expect(weighLoyalty(s, a, from).find(({ key }) => key === 'memory')?.points).toBeLessThan(-5);
  });
});

describe('wishes', () => {
  it('lead a hungry family to a town with bread', () => {
    const s = flat();
    const [poor, rich] = [city(s, 80, 100, 14), city(s, 120, 100, 14)];
    for (const c of [poor, rich]) for (let k = 0; k < 5; k++) build(s, c, BUILDING.house, c.x - 8 + k * 4, 90);
    build(s, rich, BUILDING.store, 118, 108);
    run(s, 40);
    rich.stock[GOOD.grain] = 200;
    poor.stock.fill(0);
    poor.famine = true;
    const i = poor.members[0];
    const p = s.folk.of(s, i);
    make(p, { tradition: 0.2 });
    p.aim = AIM.food;
    const points = sumOf(weighMove(s, p, poor, rich));
    expect(points).toBeGreaterThan(sumOf(weighMove(s, p, rich, poor)) + 40);
    expect(points).toBeGreaterThan(8);
    feel(s, i, p, poor);
    expect(p.needs[NEED.body]).toBeLessThan(0.75);
  });

  it('are not forgotten when somebody was dug out', () => {
    const s = flat();
    const c = town(s, 12);
    const [i, j] = c.members;
    recall(s, s.folk.of(s, i), 'saved', s.folk.of(s, j).name, s.folk.of(s, j).id);
    expect(text(s, i)).toContain(`Was saved by ${s.folk.of(s, j).name}`);
  });
});
