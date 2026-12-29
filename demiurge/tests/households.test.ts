import { describe, expect, it, vi } from 'vitest';
import { AIM, BUILDING, FAMILY, JOB, MEMORIES, NEED, TEMPER, TICKS_PER_YEAR, TIE_ROOTS, WEDLOCK } from '../src/engine/config';
import type { Sim } from '../src/engine/Sim';
import { discover, live as together } from '../src/family/Bonds';
import { heirsOf } from '../src/family/Estate';
import { wed } from '../src/folk/Couples';
import type { Person } from '../src/folk/Person';
import { tieOf, warm } from '../src/folk/Ties';
import { describeLine } from '../src/inspect/line';
import { describePerson } from '../src/inspect/person';
import type { InspectorModel } from '../src/inspect/model';
import { adopt, build, city, flat, law, run, town } from './worlds';

vi.mock('../src/render/Cursors', () => ({ cursorStyle: (id: string) => id }));

const text = ({ sections }: InspectorModel): string => sections.flatMap(({ rows }) => rows.map(({ label, value, why, links }) => `${label}: ${value}${(links ?? []).map(({ name }) => name).join(', ')} ${why ?? ''}`)).join('\n');
const remembers = (p: Person): string[] => p.memories.map(({ key }) => MEMORIES[key].key);

/** A couple and children of these ages in one household; and everybody else of the town. */
function household(s: Sim, ages: readonly number[], people = 16) {
  const c = town(s, people);
  const { pool } = s.animals;
  const [mother, father] = [c.members.find((i) => s.folk.of(s, i).female) ?? 0, c.members.find((i) => !s.folk.of(s, i).female) ?? 0];
  pool.age[mother] = pool.age[father] = 40;
  wed(s, mother, father, 'only');
  const rest = c.members.filter((i) => i !== mother && i !== father);
  const children = ages.map((age, n) => {
    adopt(s, mother, rest[n], age);
    const p = adopt(s, father, rest[n], age);
    const family = s.families.of(s.folk.of(s, mother));
    if (family) s.families.enter(family, p);
    return rest[n];
  });
  const [m, f] = [s.folk.of(s, mother), s.folk.of(s, father)];
  return { c, mother, father, children, m, f, others: rest.slice(ages.length) };
}

describe('a household', () => {
  it('begins with a wedding: one purse, one name for the children, and a dowry from the parents', () => {
    const s = flat();
    const { mother, m, f, children, others } = household(s, [20]);
    const home = s.families.of(m);
    if (!home) throw new Error('no household');
    expect(home).toBe(s.families.of(f));
    expect(m.surname).not.toBe('');
    home.purse = 400;
    const child = s.folk.of(s, children[0]);
    const suitor = others.find((i) => s.folk.of(s, i).female !== child.female) ?? 0;
    const own = s.families.of(s.folk.of(s, suitor))?.purse ?? 0;
    wed(s, children[0], suitor, 'only', undefined, true);
    const next = s.families.of(child);
    expect(next).not.toBe(home);
    expect(next?.members).toEqual(expect.arrayContaining([child.id, s.folk.of(s, suitor).id]));
    expect(next?.purse).toBeCloseTo(own + 400 * FAMILY.dowry[1], 3);
    expect(home.purse).toBeCloseTo(400 * (1 - FAMILY.dowry[1]), 3);
    expect(child.marriages.at(-1)).toMatchObject({ arranged: true, warmth: WEDLOCK.start[1] });
    expect(text(describePerson(s, children[0], false))).toContain('The parents arranged it.');
    s.animals.kill(s, mother, 'age');
    expect(s.families.of(f)).toBe(home);
    expect(home.head).toBe(f.id);
  });

  it('is divided when both parents are dead, by the custom of the people', () => {
    for (const [key, one] of [['elder', false], ['sons', true]] as const) {
      const s = flat();
      const { c, mother, father, m, f, children } = household(s, [30, 26, 22]);
      const heirs = children.map((i) => s.folk.of(s, i));
      const home = s.families.of(m);
      if (!home) throw new Error('no household');
      const house = build(s, c, BUILDING.house, 88, 118);
      s.families.own(home, house.id, s);
      home.purse = 300;
      for (const p of heirs) {
        s.families.begin(s, p, null, 0);
        p.temper[TEMPER.greed] = p.temper[TEMPER.ambition] = 0.9;
      }
      law(s, c, key);
      s.animals.kill(s, mother, 'age');
      expect(home.purse).toBe(300);
      const order = heirsOf(s, f);
      s.animals.kill(s, father, 'age');
      const purses = order.map((p) => s.families.of(p)?.purse ?? 0);
      expect(purses.reduce((a, b) => a + b, 0)).toBeCloseTo(300, 3);
      expect(house.owner).toBe(order[0].family);
      expect(home.ended).toBeGreaterThan(0);
      if (one) {
        expect(purses[0]).toBeCloseTo(300 * FAMILY.sole, 3);
        // Whoever got next to nothing does not forget it.
        expect(TIE_ROOTS[tieOf(order[1], order[0].id)?.root ?? 0]).toBe('estate');
      } else expect(Math.max(...purses) - Math.min(...purses)).toBeLessThan(0.01);
    }
  });

  it('teaches its trade to the children', () => {
    const s = flat();
    const { mother, m, f, children } = household(s, [13]);
    const child = s.folk.of(s, children[0]);
    for (const p of [m, f, child]) p.skills.fill(0);
    m.skills[JOB.smith] = f.skills[JOB.smith] = 0.9;
    s.animals.pool.age[children[0]] = 13;
    run(s, TICKS_PER_YEAR);
    expect(s.families.of(m)?.trade).toBe(JOB.smith);
    expect(child.skills[JOB.smith]).toBeGreaterThan(0.04);
    expect(text(describePerson(s, mother, false))).toContain('known for this trade: Smith');
  });
});

describe('children without parents', () => {
  it('are taken in by relatives, or by a couple with an empty cradle, and remember it', () => {
    const s = flat();
    const { mother, father, children, others } = household(s, [12, 10]);
    const [aunt, stranger, granny] = others;
    const [m, a] = [s.folk.of(s, mother), s.folk.of(s, aunt)];
    // The aunt: a sister of the mother.
    adopt(s, granny, mother, 40);
    adopt(s, granny, aunt, 36);
    s.animals.kill(s, granny, 'age');
    s.folk.of(s, stranger).temper[TEMPER.empathy] = 1;
    const home = s.families.of(m);
    if (home) home.purse = 50;
    const before = s.families.of(a)?.purse ?? 0;
    s.animals.kill(s, mother, 'hunger');
    s.animals.kill(s, father, 'hunger');
    for (const i of children) {
      const child = s.folk.of(s, i);
      expect(child.family).toBe(a.family);
      expect(child.foster).toBe(a.id);
      expect(remembers(child)).toContain('adopted');
    }
    expect(s.families.of(a)?.purse).toBeCloseTo(before + 50, 3);
    expect(text(describePerson(s, aunt, false))).toContain('Took in');
  });
});

describe('two who are married', () => {
  it('grow close or cold, and part when it is over', () => {
    const s = flat();
    const { mother, m, f, others } = household(s, []);
    const home = s.families.of(m);
    if (!home) throw new Error('no household');
    m.temper[TEMPER.tradition] = f.temper[TEMPER.tradition] = m.temper[TEMPER.loyalty] = f.temper[TEMPER.loyalty] = 0.2;
    home.purse = 80;
    const other = s.folk.of(s, others.find((i) => s.folk.of(s, i).female) ?? 0);
    warm(s, f, other, 50, 'love');
    f.affair = { with: other.id, since: s.tick };
    discover(s, f, m, other);
    expect(remembers(m)).toContain('betrayed');
    expect(m.marriages.at(-1)?.warmth).toBeLessThan(0);
    m.needs[NEED.body] = f.needs[NEED.body] = 0;
    for (let n = 0; n < 60 && m.marriages.at(-1)?.until === -1; n++) together(s, home, 0.5);
    expect(m.marriages.at(-1)).toMatchObject({ end: 'divorce', until: s.tick });
    expect(s.families.of(m)).not.toBe(s.families.of(f));
    expect((s.families.of(m)?.purse ?? 0) + (s.families.of(f)?.purse ?? 0)).toBeCloseTo(80, 3);
    expect(s.families.of(f)?.purse).toBeCloseTo(40, 3);
    expect(remembers(f)).toContain('divorced');
    expect(text(describePerson(s, mother, false))).toContain('went different ways');
  });
});

describe('a line', () => {
  it('bears one name nobody else bears, and is told as a whole', () => {
    const s = flat();
    const { m, f, children } = household(s, [20, 12]);
    const other = city(s, 140, 100, 12);
    const names = s.families.lines.filter((line) => line !== null).map(({ name }) => name);
    expect(new Set(names).size).toBe(names.length);
    expect(other.members.length).toBe(12);
    const line = s.families.line(f.line);
    if (!line) throw new Error('no line');
    const model = describeLine(s, line);
    expect(model.title).toBe(`The ${f.surname}`);
    expect(text(model)).toContain('First of the name');
    expect(m.surname).not.toBe(f.surname);
    expect(s.families.of(f)?.members).toHaveLength(2 + children.length);
    expect(AIM.content).toBe(0);
  });
});
