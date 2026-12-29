import { describe, expect, it } from 'vitest';
import { ADULT, CHILDREN, CITY, FIRST_RACE, RACES, STRANGERS, TICKS_PER_YEAR, TIE_ROOTS, TIES, WED, yearsToTicks } from '../src/engine/config';
import type { Sim } from '../src/engine/Sim';
import { t } from '../src/engine/strings';
import { en } from '../src/engine/strings/en';
import { court, follow, motherIn, wed, weighMatch } from '../src/folk/Couples';
import { related, siblingsOf, spouseOf } from '../src/folk/Kin';
import { lives, ORIGIN, slotOf, type Person } from '../src/folk/Person';
import { chemistry, isFriend, isRival, tieOf, warm } from '../src/folk/Ties';
import { fullName } from '../src/inspect/names';
import { describePerson } from '../src/inspect/person';
import { describeSoul } from '../src/inspect/soul';
import type { InspectorModel, PersonLink } from '../src/inspect/model';
import { rulerOf } from '../src/realm/Rulers';
import { claimants } from '../src/realm/Succession';
import { FLAG } from '../src/sim/Creatures';
import { god } from './god';
import { flat, realmOf, run, town } from './worlds';

const everybody = (s: Sim): Person[] => s.folk.all.filter((p): p is Person => p !== null);
const person = (s: Sim, i: number): Person => s.folk.of(s, i);
const must = (p: Person | null): Person => {
  if (!p) throw new Error('nobody');
  return p;
};
const linksOf = (model: InspectorModel, label: string): PersonLink[] => model.sections.flatMap(({ rows }) => rows).find((row) => row.label === label)?.links ?? [];
const words = ({ title, subtitle, sections }: InspectorModel): string =>
  [title, subtitle, ...sections.flatMap(({ label, rows }) => [label, ...rows.flatMap((r) => [r.label, r.value, r.why ?? '', ...(r.links ?? []).map(({ name }) => name)])])].join(' | ');

describe('couples', () => {
  const s = flat();
  const c = town(s, 24);
  run(s, yearsToTicks(4));

  it('find each other, know it both, and live under one roof', () => {
    const { pool } = s.animals;
    const wives = c.members.filter((i) => (pool.flags[i] & FLAG.female) !== 0 && pool.resolve(pool.mate[i]) >= 0);
    expect(wives.length).toBeGreaterThan(6);
    let together = 0;
    for (const i of wives) {
      const husband = pool.resolve(pool.mate[i]);
      expect(pool.mate[husband]).toBe(pool.handle(i));
      expect(spouseOf(s, person(s, i))).toBe(person(s, husband));
      expect(spouseOf(s, person(s, husband))).toBe(person(s, i));
      if (pool.home[i] !== 0 && pool.home[i] === pool.home[husband]) together++;
    }
    expect(together / wives.length).toBeGreaterThan(0.7);
  });

  it('are grown, and never of one family; only they have children', () => {
    run(s, yearsToTicks(30));
    const all = everybody(s);
    let weddings = 0;
    for (const p of all) {
      for (const { to, since } of p.marriages) {
        const other = must(s.folk.get(to));
        weddings++;
        expect(other.female).toBe(!p.female);
        expect((since - p.born) / TICKS_PER_YEAR).toBeGreaterThanOrEqual(ADULT[p.race] - 0.01);
        expect(related(s, p, other)).toBe(false);
      }
      if (p.mother === 0) continue;
      const [mother, father] = [must(s.folk.get(p.mother)), must(s.folk.get(p.father))];
      expect(mother.marriages.some(({ to, since, until }) => to === father.id && since <= p.born && (until < 0 || until >= p.born))).toBe(true);
    }
    expect(weddings).toBeGreaterThan(40);
    for (const p of all) if (p.female) expect(p.children.length).toBeLessThanOrEqual(CHILDREN[p.race]);
    // Second generations have weddings too: brothers and sisters live next door and are never chosen.
    expect(all.some((p) => p.mother !== 0 && p.marriages.length > 0 && siblingsOf(s, p).length > 0)).toBe(true);
  }, 90_000);

  it('are parted by death: the other one mourns, and may find somebody again', () => {
    const { pool } = s.animals;
    const i = c.members.find((k) => pool.resolve(pool.mate[k]) >= 0 && person(s, k).female) ?? -1;
    const husband = pool.resolve(pool.mate[i]);
    const [widow, dead] = [person(s, i), person(s, husband)];
    s.animals.kill(s, husband, 'slain');
    expect(spouseOf(s, widow)).toBeNull();
    expect(widow.marriages.at(-1)).toMatchObject({ to: dead.id, until: s.tick });
    expect(dead.marriages.at(-1)?.until).toBe(s.tick);
    expect(pool.lonely[i]).toBe(1);
    expect(motherIn(s, c, i)).toBe(false);
    expect(describePerson(s, i, false).sections.flatMap(({ rows }) => rows).find(({ label }) => label === 'Alone')?.why).toBe(`Still thinks of ${dead.name}.`);
    run(s, yearsToTicks(WED.mourning) - 40);
    expect(widow.marriages).toHaveLength(widow.marriages.filter(({ until }) => until >= 0).length);
  });

  it('weigh everything: friendship, manners, age, and how long they have been alone', () => {
    const w = flat();
    const d = town(w, 16);
    const { pool } = w.animals;
    const [a, b] = [d.members.find((i) => (pool.flags[i] & FLAG.female) !== 0) ?? 0, d.members.find((i) => (pool.flags[i] & FLAG.female) === 0) ?? 0];
    const points = (key: string): number => weighMatch(w, a, b).find((reason) => reason.key === key)?.points ?? 0;
    pool.age[a] = pool.age[b] = 20;
    expect(points('age')).toBe(0);
    expect(points('friend')).toBe(0);
    warm(w, person(w, a), person(w, b), 60, 'work');
    expect(points('friend')).toBeCloseTo(60 * WED.warmth);
    pool.age[b] = 50;
    expect(points('age')).toBeLessThan(-20);
    pool.age[a] = 34;
    expect(points('late')).toBeGreaterThan(10);
  });
});

describe('strangers', () => {
  it('come from afar when only brothers and sisters are left, a few of them, and stay', () => {
    const s = flat();
    const c = town(s, 16);
    const { pool } = s.animals;
    // All of them are children of the same two.
    const [mother, father] = [person(s, c.members[0]), person(s, c.members[1])];
    for (const i of c.members.slice(2)) Object.assign(person(s, i), { mother: mother.id, father: father.id, marriages: [] });
    for (const i of c.members) {
      pool.mate[i] = 0xffffffff | 0;
      person(s, i).marriages.length = 0;
    }
    wed(s, c.members[0], c.members[1], 'only');
    run(s, yearsToTicks(8));
    const strangers = everybody(s).filter((p) => p.origin === ORIGIN.afar);
    expect(strangers.length).toBeGreaterThan(2);
    expect(strangers.length).toBeLessThanOrEqual(STRANGERS.most);
    expect(strangers.filter((p) => p.marriages.length > 0).length).toBeGreaterThan(1);
    const one = must(strangers.find(lives) ?? null);
    expect(words(describePerson(s, slotOf(s, one), false))).toContain('Came here as a stranger');
  }, 20_000);
});

describe('families', () => {
  it('stay together when somebody moves, and couples from two cities find one home', () => {
    const s = flat();
    const [a, b] = [town(s, 20, 80, 100), town(s, 20, 120, 100)];
    s.kingdoms.move(s, b, realmOf(s, a));
    run(s, yearsToTicks(6));
    const { pool } = s.animals;
    const mother = a.members.find((i) => person(s, i).female && person(s, i).children.some((id) => slotOf(s, s.folk.get(id)) >= 0)) ?? -1;
    const small = person(s, mother).children.map((id) => slotOf(s, s.folk.get(id))).filter((i) => i >= 0);
    follow(s, mother, b);
    for (const i of [mother, ...small]) expect(pool.city[i]).toBe(b.id);
    for (const i of [mother, ...small]) expect(a.members).not.toContain(i);
    const husband = pool.resolve(pool.mate[mother]);
    run(s, CITY.decide * 40);
    if (husband >= 0 && pool.alive[husband] === 1) expect(pool.city[husband]).toBe(pool.city[mother]);
  }, 20_000);

  it('are what the crown listens to: friends speak for somebody, and the proud do not forgive', () => {
    const s = flat();
    const c = town(s, 24);
    run(s, CITY.census * 4);
    const k = realmOf(s, c);
    const others = c.members.filter((i) => i !== rulerOf(s, k));
    const before = claimants(s, k).find(({ i }) => i === others[0])?.points ?? 0;
    person(s, others[0]).ties.length = 0;
    const alone = claimants(s, k).find(({ i }) => i === others[0])?.points ?? 0;
    for (const i of others.slice(1, 5)) warm(s, person(s, others[0]), person(s, i), 80, 'plaza');
    expect(claimants(s, k).find(({ i }) => i === others[0])?.points).toBeCloseTo(alone + 10);
    expect(before).toBeGreaterThanOrEqual(alone);
  });
});

describe('friends and rivals', () => {
  it('get along equally well from both sides', () => {
    const s = flat();
    const c = town(s, 24);
    const people = c.members.map((i) => person(s, i));
    let sum = 0;
    for (const a of people) for (const b of people) {
      expect(chemistry(a, b)).toBeCloseTo(chemistry(b, a), 10);
      expect(Math.abs(chemistry(a, b))).toBeLessThanOrEqual(1);
      sum += chemistry(a, b);
    }
    // Most people are easy to get along with.
    expect(sum).toBeGreaterThan(0);
  });

  it('come with the years, a few for everybody, and both know it', () => {
    const s = flat();
    town(s, 30);
    run(s, yearsToTicks(16));
    const all = everybody(s).filter(lives);
    const friends = all.map((p) => p.ties.filter(isFriend).length);
    const rivals = all.map((p) => p.ties.filter(isRival).length);
    expect(friends.reduce((a, b) => a + b, 0) / all.length).toBeGreaterThan(0.5);
    expect(rivals.reduce((a, b) => a + b, 0)).toBeGreaterThan(0);
    for (const p of all) {
      expect(p.ties.length).toBeLessThanOrEqual(TIES.most);
      for (const tie of p.ties) {
        expect([p.mother, p.father, spouseOf(s, p)?.id]).not.toContain(tie.with);
        if (isFriend(tie) || isRival(tie)) expect(tie.since).toBeGreaterThan(0);
      }
    }
  }, 20_000);

  it('are missed when they die', () => {
    const s = flat();
    const c = town(s, 20);
    const { pool } = s.animals;
    const [i, j] = c.members;
    warm(s, person(s, i), person(s, j), 70, 'home');
    pool.lonely[i] = 0;
    s.animals.kill(s, j, 'fall');
    expect(pool.lonely[i]).toBeCloseTo(TIES.grief);
    expect(tieOf(person(s, i), person(s, j).id)?.warmth).toBeGreaterThanOrEqual(70);
  });

  it('include whoever took the heart one wanted', () => {
    const s = flat();
    const c = town(s, 30);
    run(s, yearsToTicks(3));
    for (let n = 0; n < 300; n++) court(s, c);
    const jealous = everybody(s).flatMap((p) => p.ties).filter((tie) => TIE_ROOTS[tie.root] === 'love');
    expect(jealous.length).toBeGreaterThan(0);
    for (const tie of jealous) expect(isRival(tie)).toBe(true);
  });
});

describe('relatives in the Inspector', () => {
  const s = flat();
  const g = god(s);
  const c = town(s, 24, 100, 100);
  run(s, yearsToTicks(26));

  it('are links to their own records, from anybody to anybody, and every word is there', () => {
    const texts = c.members.map((i) => words(describePerson(s, i, false)));
    for (const text of texts) expect(text).not.toMatch(/[{}]|undefined|NaN/);
    const child = c.members.find((i) => person(s, i).mother !== 0) ?? -1;
    const p = person(s, child);
    const model = describePerson(s, child, false);
    expect(linksOf(model, 'Mother')).toEqual([{ id: p.mother, name: must(s.folk.get(p.mother)).name, gone: !lives(must(s.folk.get(p.mother))) }]);
    const back = must(s.folk.get(p.mother));
    const theirs = lives(back) ? describePerson(s, slotOf(s, back), false) : describeSoul(s, back);
    expect([...linksOf(theirs, 'Children'), ...linksOf(theirs, 'Child')].map(({ id }) => id)).toContain(p.id);
  });

  it('can be visited: the living where they are, the dead in memory', () => {
    const { selection } = g;
    const living = must(everybody(s).find((p) => lives(p) && p.marriages.length > 0) ?? null);
    selection.know(living.id);
    expect(selection.slot(s)).toBe(slotOf(s, living));
    expect(selection.model(s)?.title).toContain(living.name);
    s.animals.kill(s, slotOf(s, living), 'hunger');
    expect(selection.model(s)?.subtitle).toMatch(/dead/);
    run(s, yearsToTicks(1.5));
    // The body is gone by now; whoever was looking keeps the memory.
    const model = selection.model(s);
    expect(model?.title).toBe(fullName(living));
    expect(model?.sections[0].rows.find(({ label }) => label === 'Died')?.why).toMatch(/^Died (from|of|by) .*, aged \d+\.$/);
    // Nobody can fly to the dead, but their story stays.
    expect(model?.actions.map(({ id }) => id)).toEqual(['story']);
    selection.clear();
    expect(selection.empty).toBe(true);
    selection.know(living.id);
    expect(selection.model(s)?.title).toBe(fullName(living));
    expect(selection.empty).toBe(false);
  });

  it('have a word for every way to become friends, rivals or a couple', () => {
    for (const root of TIE_ROOTS) for (const kind of ['friend', 'rival'] as const) expect(t(`tie.${kind}.${root}`, { name: 'Alanne' })).toContain('Alanne');
    for (const why of ['only', 'spark', 'friend', 'alike', 'charm', 'fame', 'late', 'wealth', 'class', 'feud']) expect(en).toHaveProperty([`match.${why}`]);
    expect(ADULT).toHaveLength(RACES.length);
    expect(FIRST_RACE).toBe(7);
  });
});
