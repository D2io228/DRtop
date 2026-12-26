import { describe, expect, it } from 'vitest';
import { RELATION } from '../src/engine/config';
import { breakdown, type Breakdown } from '../src/inspect/breakdown';
import { kingdomRows, kingdomView } from '../src/inspect/kingdom';
import { stanceTo } from '../src/inspect/relations';
import { remember } from '../src/realm/Memory';
import { mightOf, mightReasons } from '../src/realm/Might';
import { opinionOf, sumOf } from '../src/realm/Opinions';
import { rulerOf } from '../src/realm/Rulers';
import { courts, realmOf, run, town } from './worlds';

const [HUMAN, ELF, DWARF] = [0, 1, 2];

const worth = (text: string): number => Number(text.replace('−', '-'));
/** A number on screen has to be the sum of the lines below it. */
function addsUp({ sum, items }: Breakdown): void {
  if (sum === 'Never') return expect(items.map(({ points }) => points)).toContain('Never');
  expect(items.reduce((n, { points }) => n + worth(points), 0)).toBe(worth(sum));
}

describe('the Kingdoms panel', () => {
  it('lists every proclaimed kingdom, the largest first', () => {
    const { s, a, b } = courts(HUMAN, DWARF, 70, 24);
    const rows = kingdomRows(s);
    expect(rows.map(({ id }) => id).sort()).toEqual([a.id, b.id].sort());
    expect(rows[0].people).toBeGreaterThanOrEqual(rows[1].people);
    expect(rows.every(({ ruler }) => ruler !== '')).toBe(true);
    s.animals.kill(s, rulerOf(s, a), 'age');
    a.ruler = null;
    expect(kingdomRows(s).find(({ id }) => id === a.id)?.ruler).toBe('The throne is empty');
  });

  it('names the reasons behind every number in it', () => {
    const { s, a, b, from } = courts(ELF, DWARF);
    remember(a, b, 'insult', 0.7);
    remember(b, a, 'gift', 0.4);
    run(s, 200);
    const view = kingdomView(s, a);
    expect(mightOf(a)).toBeCloseTo(Math.max(0.5, sumOf(mightReasons(a))), 5);
    addsUp(view.might);
    expect(view.cities.map(({ name }) => name)).toEqual([from.name]);
    expect(view.relations.map(({ id }) => id)).toEqual([b.id]);
    const [relation] = view.relations;
    for (const part of [...relation.opinions, ...relation.next]) addsUp(part);
    expect(worth(relation.opinions[0].sum)).toBe(Math.round(opinionOf(s, a, b)));
    expect(relation.opinions[0].items.map(({ label }) => label)).toContain('Their insults');
    expect(relation.next).toHaveLength(3);
  });

  it('puts friends first and calls every bond by its name', () => {
    const { s, a, b } = courts(HUMAN, DWARF);
    const c = realmOf(s, town(s, 14, 80, 150, ELF));
    c.proclaimed = true;
    for (const [k, o] of [[a, c], [c, a]] as const) k.met.add(o.id);
    b.met.delete(c.id);
    s.diplomacy.bind(s, a, b, RELATION.war);
    expect(kingdomView(s, a).relations.map(({ id, state }) => [id, state])).toEqual([[c.id, 'peace'], [b.id, 'war']]);
    expect(kingdomRows(s).find(({ id }) => id === a.id)?.wars).toBe(1);
    s.diplomacy.bind(s, a, c, RELATION.vassal, { lord: c.id });
    expect(stanceTo(s, a, c)).toBe('lord');
    expect(stanceTo(s, c, a)).toBe('vassal');
    expect(stanceTo(s, a, a)).toBe('own');
    expect(stanceTo(s, b, c)).toBe('unknown');
  });

  it('shows whole numbers that still add up', () => {
    const parts = [1.4, 1.4, 1.4, -0.3, -7.6].map((points, n) => ({ key: n === 0 ? 'soldiers' : n === 1 ? 'weapons' : n === 2 ? 'training' : 'people', points }) as const);
    addsUp(breakdown('', parts, (key) => `might.${key}`));
  });
});
