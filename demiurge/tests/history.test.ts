import { describe, expect, it, vi } from 'vitest';
import { courts, run } from './worlds';
import { HIST_TEST, TICKS_PER_YEAR } from '../src/engine/config';
import { describeHistory, HistTest, judgeHistory, type HistResult } from '../src/engine/HistTest';
import type { Sim } from '../src/engine/Sim';
import { storyLines } from '../src/inspect/story';
import { plain } from '../src/inspect/tales';
import { depose } from '../src/realm/Secession';
import { proofread, type FlawKey, type Proof } from '../src/inspect/proof';

vi.mock('../src/render/Cursors', () => ({ cursorStyle: (id: string) => id }));

/** Two kingdoms at war, and everything that has been written about them. */
function chapter(): ReturnType<typeof courts> {
  const all = courts(0, 2);
  all.s.wars.declare(all.s, all.a, all.b);
  run(all.s, 2);
  return all;
}

const flaws = (s: Sim): FlawKey[] => [...new Set(proofread(s).flaws.map(({ key }) => key))];

describe('the proofreader', () => {
  it('reads every page, follows every link, and finds nothing wrong with an honest world', () => {
    const { s, a, b } = chapter();
    run(s, TICKS_PER_YEAR);
    const proof = proofread(s);
    expect(proof.flaws).toEqual([]);
    expect(proof.lines).toBeGreaterThan(s.chronicle.entries.length);
    expect(proof.pages).toBeGreaterThanOrEqual(4);
    expect(proof.links).toBeGreaterThan(4);
    expect(proof.whys).toBeGreaterThan(0);
    expect(proof.rulers).toBe(a.reigns.length + b.reigns.length);
  });

  it('can follow a ruling house from its first crown to the day it lost it', () => {
    const { s, a } = chapter();
    const house = s.houses.on(a);
    const [first] = a.reigns;
    const seat = s.cities.get(a.capital);
    if (!house || !seat) throw new Error('nobody rules');
    depose(s, a, seat);
    run(s, 1);
    const lines = storyLines(s, { to: 'house', id: house.id });
    expect(lines.map(({ icon }) => icon)).toEqual(['crown', 'crown']);
    for (const { spans } of lines) expect(plain(spans)).toContain(first.name);
    expect(s.houses.on(a)).not.toBe(house);
    expect(proofread(s).flaws).toEqual([]);
  });

  it('notices what does not fit together', () => {
    const { s, a, b } = chapter();
    const { entries } = s.chronicle;
    const war = entries.findIndex(({ type }) => type === 'war.declared');
    const { [war]: declared } = entries;
    // Nobody has ever heard of this kingdom.
    entries[war] = { ...declared, data: { ...declared.data, from: '', fromId: 0 } };
    expect(flaws(s)).toContain('text');
    entries[war] = { ...declared, data: { ...declared.data, toId: 999 } };
    expect(flaws(s)).toEqual(['link']);
    entries[war] = { ...declared, data: { ...declared.data, war: 999 } };
    expect(flaws(s)).toEqual(['war']);
    entries[war] = declared;
    entries.push({ ...declared, tick: declared.tick - 1 });
    expect(flaws(s)).toContain('order');
    entries.pop();
    entries.push(declared);
    expect(flaws(s)).toEqual(['echo']);
    entries.pop();
    expect(flaws(s)).toEqual([]);
    // Somebody marches for a kingdom that is no more.
    const annal = s.chronicle.annals.realms.get(b.id);
    if (annal) annal.gone = declared.tick - 1;
    expect(flaws(s)).toEqual(['after', 'lost']);
    if (annal) annal.gone = -1;
    // But an age may be named after one that has fallen.
    s.events.emit('age.begun', 3, { age: 2, name: `The Fall of ${b.name}`, of: b.name, realmId: b.id, who: '', person: 0 });
    s.events.flush();
    expect(entries.at(-1)?.type).toBe('age.begun');
    if (annal) annal.gone = s.tick - 1;
    expect(declared.tick).toBeLessThan(s.tick);
    expect(flaws(s)).not.toContain('after');
    if (annal) annal.gone = -1;
    s.folk.all[a.reigns[0].person] = null;
    expect(flaws(s)).toContain('lost');
  });
});

describe('histtest', () => {
  const proof: Proof = { events: 400, live: 398, lines: 900, pages: 60, links: 1900, whys: 80, rulers: 21, legends: 30, flaws: [] };
  const history: Omit<HistResult, 'verdict'> = { seed: 'X', people: 700, ages: ['A', 'B', 'C', 'D'], realms: 9, wars: 12, faiths: 5, cultures: 8, plagues: 3, proof };
  const judge = (change: Partial<Proof>, ages = history.ages): ReturnType<typeof judgeHistory> => judgeHistory({ ...history, ages, proof: { ...proof, ...change } });
  const flawed = (key: FlawKey): Partial<Proof> => ({ flaws: [{ key, text: '…' }] });

  it('wants sound sentences, a story that hangs together, links that lead somewhere, and lives one can follow', () => {
    expect(judge({})).toEqual({ readable: true, coherent: true, clickable: true, traced: true, pass: true });
    expect(judge(flawed('text'))).toMatchObject({ readable: false, coherent: true, pass: false });
    expect(judge(flawed('after'))).toMatchObject({ coherent: false, traced: true, pass: false });
    expect(judge({}, ['A'])).toMatchObject({ coherent: false, pass: false });
    expect(judge(flawed('link'))).toMatchObject({ clickable: false, pass: false });
    expect(judge({ live: 300 })).toMatchObject({ clickable: false, pass: false });
    expect(judge(flawed('lost'))).toMatchObject({ traced: false, pass: false });
    expect(judge({ rulers: 0 })).toMatchObject({ traced: false, pass: false });
  });

  it('lets a world live, reads it, and says what it has found', () => {
    const never = (_: unknown, error: unknown): never => {
      throw error;
    };
    const lines: string[] = [];
    const test = new HistTest(['eden 1'], 5, { onFault: never, onEventError: never }, (r) => lines.push(...describeHistory(r)), () => {});
    for (let n = 0; n < 100_000 && !test.step(); n++);
    const [r] = test.results;
    expect(r.proof.flaws).toEqual([]);
    expect(r.realms).toBeGreaterThan(1);
    expect(r.proof.pages).toBeGreaterThan(8);
    expect(r.verdict).toMatchObject({ readable: true, traced: true, coherent: false, pass: false });
    expect(lines).toHaveLength(4);
    const many = Array.from({ length: HIST_TEST.flaws + 3 }, () => ({ key: 'echo' as const, text: 'Said twice: X' }));
    lines.push(...describeHistory({ ...history, proof: { ...proof, flaws: many }, verdict: judge({ flaws: many }) }));
    expect(lines).toHaveLength(4 + 4 + HIST_TEST.flaws + 1);
    expect(lines.join()).toContain('and 3 more mistakes');
    expect(lines.join()).not.toMatch(/[{}]|undefined/);
  }, 120_000);
});
