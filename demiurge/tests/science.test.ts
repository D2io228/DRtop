import { describe, expect, it } from 'vitest';
import { eraOf, findName, ponder, spread } from '../src/science/Fields';
import { lacking } from '../src/science/Needs';
import { BUILDING, BUILDING_DEFS, ERAS, FIRST_RACE, LESSON, LORE, LORES, LORE_DEFS, RELATION, SCIENCE, TICKS_PER_YEAR } from '../src/engine/config';
import type { GameEvent } from '../src/engine/EventBus';
import { t } from '../src/engine/strings';
import { knows } from '../src/civ/Supply';
import { moneyOf } from '../src/economy/Market';
import { countOf } from '../src/folk/Person';
import { pressRows, scienceRows } from '../src/inspect/science';
import { opens } from '../src/inspect/finds';
import { learn, meet, raise } from '../src/civ/Knowledge';
import { aged, build, courts, flat, realmOf, town } from './worlds';

const HUMAN = 0;
const all = LORES.length;

describe('fields of knowledge', () => {
  it('have a discovery with a name of its own for every age', () => {
    const names = LORES.flatMap((_, f) => ERAS.slice(1).map((_era, n) => findName(f, n + 1)));
    expect(names).toHaveLength(96);
    expect(new Set(names).size).toBe(96);
    for (const key of names) expect(t(`find.${key}` as 'find.sowing')).not.toMatch(/^find\./);
    // Everything that can be built hangs on one of them.
    const built = LORES.flatMap((_, f) => ERAS.flatMap((_era, n) => opens(HUMAN, f, n)));
    expect(new Set(built).size).toBe(built.length);
    expect(built.length).toBe(BUILDING_DEFS.filter(({ era }) => era > 0).length);
  });

  it('make an age only when enough of them are that far', () => {
    const ages = new Uint8Array(all);
    ages.fill(4, 0, SCIENCE.fields - 1);
    expect(eraOf(ages)).toBe(0);
    ages[SCIENCE.fields - 1] = 3;
    expect(eraOf(ages)).toBe(3);
    ages[SCIENCE.fields] = 7;
    expect(eraOf(ages)).toBe(4);
  });

  it('grow with what people do and need', () => {
    const s = flat();
    const c = town(s, 40, 100, 100, HUMAN, 3);
    const k = realmOf(s, c);
    c.jobs.fill(0);
    ponder(s, k);
    const [plain, sum] = [[...k.mindful], k.mindful.reduce((a, b) => a + b)];
    expect(sum).toBeCloseTo(all, 3);
    c.jobs[6] = 14;
    ponder(s, k);
    expect(k.mindful[LORE.seafaring]).toBeGreaterThan(plain[LORE.seafaring] * 2);
    c.famine = true;
    const calm = k.mindful[LORE.farming];
    ponder(s, k);
    expect(k.mindful[LORE.farming]).toBeGreaterThan(calm * 1.3);
    // A scholar thinks of other things than a merchant; what is learned altogether stays the same.
    const [one, two] = [k.fields.slice(), k.fields.slice()];
    spread(k, LESSON.scholars, 12);
    for (let f = 0; f < all; f++) one[f] = k.fields[f] - one[f];
    spread(k, LESSON.trade, 12);
    for (let f = 0; f < all; f++) two[f] = k.fields[f] - two[f] - one[f];
    expect(one[LORE.astronomy]).toBeGreaterThan(two[LORE.astronomy]);
    expect(two[LORE.economy]).toBeGreaterThan(one[LORE.economy]);
    expect(one.reduce((a, b) => a + b)).toBeCloseTo(12 * all, 2);
  });
});

describe('a discovery', () => {
  it('is made by somebody who is remembered for it, and opens what hangs on it', () => {
    const s = flat();
    const c = town(s, 40, 100, 100, HUMAN, 3);
    const k = realmOf(s, c);
    const news: GameEvent[] = [];
    s.events.on('discovery.made', (e) => news.push(e));
    expect(knows(c, BUILDING.barracks)).toBe(false);
    s.animals.pool.job[c.members[0]] = 11;
    k.fields[LORE.war] = 1e5;
    s.science.reveal(s, k);
    s.events.flush();
    const mine = news.find(({ data }) => data?.field === LORE.war);
    expect(mine?.data).toMatchObject({ find: 'cavalry', first: 1, level: 4 });
    expect(k.ages[LORE.war]).toBe(4);
    expect(c.ages).toBe(k.ages);
    expect(knows(c, BUILDING.barracks)).toBe(true);
    // One field alone does not make an age, and does not teach how to strike coins.
    expect(k.era).toBe(3);
    expect(moneyOf(c)).toBe(1);
    expect(mine?.data?.who).not.toBe('');
    const p = s.folk.get(Number(mine?.data?.person));
    expect(p && countOf(p, 'discovery')).toBe(1);
    expect(s.science.firsts.size).toBeGreaterThan(0);
    // Nobody runs too far ahead of everybody else.
    for (let n = 0; n < 9; n++) s.science.reveal(s, k);
    expect(k.ages[LORE.war]).toBe(3 + SCIENCE.ahead);
  });

  it('takes longer where something is missing', () => {
    const s = flat();
    const c = town(s, 30, 100, 100, HUMAN, 3);
    const k = realmOf(s, c);
    expect(lacking(s, k, LORE.philosophy)).toBeNull();
    k.ages[LORE.philosophy] = 4;
    expect(lacking(s, k, LORE.philosophy)).toBe('school');
    build(s, c, BUILDING.school, 92, 92);
    expect(lacking(s, k, LORE.philosophy)).toBeNull();
    k.ages[LORE.seafaring] = 0;
    expect(lacking(s, k, LORE.seafaring)).toBe('shore');
  });

  it('is learned sooner from those who know it, and nobody is honored for that', () => {
    const { s, a, b } = courts(HUMAN, HUMAN);
    const news: GameEvent[] = [];
    s.events.on('discovery.made', (e) => news.push(e));
    aged(a, 3);
    aged(b, 3);
    a.fields.fill(0);
    b.fields.fill(0);
    b.ages[LORE.medicine] = 4;
    a.fields[LORE.medicine] = ERAS[4].knowledge * SCIENCE.cost * (1 - SCIENCE.borrow.each) + 1;
    a.met.delete(b.id);
    s.science.reveal(s, a);
    expect(a.ages[LORE.medicine]).toBe(3);
    meet(a, b);
    a.met.add(b.id);
    // Strangers see little of each other; partners show how it is done.
    s.science.reveal(s, a);
    expect(a.ages[LORE.medicine]).toBe(3);
    s.diplomacy.bind(s, a, b, RELATION.trade);
    s.science.reveal(s, a);
    expect(a.ages[LORE.medicine]).toBe(4);
    expect(a.finds.at(-1)).toMatchObject({ from: b.name, name: '' });
    s.events.flush();
    expect(news).toHaveLength(0);
  });
});

describe('what a people knows', () => {
  it('is forgotten when too few are left, unless it is written down', () => {
    const lost = (library: boolean): number => {
      let sum = 0;
      for (let seed = 1; seed < 9; seed++) {
        const s = flat(`lore ${seed}`);
        const c = town(s, 14, 100, 100, HUMAN, 4);
        const k = realmOf(s, c);
        k.lapse = -TICKS_PER_YEAR * 99;
        k.crest = 4000;
        if (library) for (const [type, x] of [[BUILDING.library, 90], [BUILDING.press, 108]]) build(s, c, type, x, 88);
        for (let n = 0; n < 60; n++) s.science.tick(s);
        sum += s.science.count.lost;
      }
      return sum;
    };
    const [bare, books] = [lost(false), lost(true)];
    expect(bare).toBeGreaterThan(4);
    expect(books).toBeLessThan(bare);
  });

  it('leaves the world with the last who knew it', () => {
    const { s, a, b } = courts(HUMAN, HUMAN);
    const news: GameEvent[] = [];
    s.events.on('knowledge.lost', (e) => news.push(e));
    raise(s, a, 3);
    raise(s, b, 3);
    a.ages[LORE.building] = 5;
    for (let n = 0; n < SCIENCE.turns; n++) s.science.tick(s);
    expect(s.science.peak[LORE.building]).toBe(5);
    s.science.forget(a, LORE.building, s.tick);
    for (let n = 0; n < SCIENCE.turns; n++) s.science.tick(s);
    s.events.flush();
    expect(news.map(({ data }) => [data?.find, data?.world])).toEqual([[LORE_DEFS.building.finds[4], 1]]);
  });

  it('comes around faster in print', () => {
    const { s, a, from } = courts(HUMAN, HUMAN);
    for (let n = 0; n < SCIENCE.turns; n++) s.science.tick(s);
    expect(s.science.printing.has(a.id)).toBe(false);
    build(s, from, BUILDING.press, 70, 88);
    for (let n = 0; n < SCIENCE.turns; n++) s.science.tick(s);
    expect(s.science.printing.has(a.id)).toBe(true);
  });

  it('can be read field by field, and in the paper', () => {
    const s = flat();
    const c = town(s, 40, 100, 100, HUMAN, 7);
    const k = realmOf(s, c);
    const rows = scienceRows(s, k);
    expect(rows).toHaveLength(all + 1);
    for (const row of rows) expect(`${row.label} ${row.value} ${row.why ?? ''}`).not.toMatch(/undefined|NaN|[{}]/);
    learn(s, k, LESSON.scholars, 5);
    build(s, c, BUILDING.press, 90, 88);
    expect(pressRows(s, c)[0].value).toMatch(new RegExp(`^The ${c.name} [A-Z]`));
    expect(FIRST_RACE).toBe(7);
  });
});
