import { describe, expect, it, vi } from 'vitest';
import { courts, flat, live, run, town } from './worlds';
import { CHART, FIRST_RACE, SPLITS, TALLY, TICKS_PER_SEASON, TICKS_PER_YEAR } from '../src/engine/config';
import type { Game } from '../src/engine/Game';
import { Reader } from '../src/engine/Reader';
import { countOf, take, type WarRecord } from '../src/chronicle/Tally';
import { bandsOf, barsOf, curveOf, NONE, REST, shareOf, statsOf, stepOf, type Band } from '../src/inspect/stats';
import { storyOf } from '../src/inspect/story';
import type { City } from '../src/civ/City';
import type { Sim } from '../src/engine/Sim';
import { STATE } from '../src/sim/Creatures';
import { DEFS } from '../src/sim/Kinds';
import { bandAt, layersOf } from '../src/ui/strata';

vi.mock('../src/render/Cursors', () => ({ cursorStyle: (id: string) => id }));

const [HUMAN, ELF] = [0, 1];
const LAST = CHART.columns - 1;
const total = (list: readonly number[]): number => list.reduce((a, b) => a + b, 0);
/** Whoever has died stays on the list until the next look. */
const alive = (s: Sim, { members }: City): number => members.filter((i) => s.animals.pool.state[i] !== STATE.dead).length;
const inColumn = (bands: readonly Band[], x: number): number => total(bands.map(({ values }) => values[x]));

describe('the count of a season', () => {
  it('is the same as in the world, however the people are divided', () => {
    const s = live('tally');
    for (const [race, x, y] of [[HUMAN, 90, 90], [ELF, 140, 90]] as const) {
      const at = s.animals.place(s, FIRST_RACE + race, x, y, 90);
      if (at) for (let n = 0; n < 20; n++) s.animals.spawn(s, FIRST_RACE + race, at.x, at.y);
    }
    run(s, TICKS_PER_YEAR * 6);
    const count = take(s);
    expect(count.people).toBe(s.ecology.people);
    expect(count.people).toBeGreaterThan(10);
    for (const split of SPLITS) expect(total(count.parts[split].filter((_, k) => k % 2 === 1))).toBe(count.people);
    for (const k of s.kingdoms.list) expect(countOf(count.parts.realms, k.id)).toBe(total(k.cities.map((c) => alive(s, c))));
    for (const race of [HUMAN, ELF]) expect(countOf(count.parts.peoples, race + 1)).toBe(s.ecology.counts[FIRST_RACE + race]);
    expect(total(count.died)).toBe(total(DEFS.map((_, k) => (k >= FIRST_RACE && k < FIRST_RACE + 4 ? s.ecology.deathsOf(k) : 0))));
    // Everybody who was not born here has come from somewhere: the forty of the beginning, and strangers.
    const { tiles } = statsOf(s, 'realms', 0);
    const [people, born, came, died] = tiles.map(({ value }) => value);
    expect(born + came - died).toBe(people);
    expect(came).toBeGreaterThanOrEqual(40);
  });

  it('is taken once per season, and grows coarser the older it is', () => {
    const s = flat();
    town(s, 4, 90, 90);
    const { tally } = s.chronicle;
    run(s, TICKS_PER_SEASON * 3);
    const ticks = tally.counts.map(({ tick }) => tick);
    expect(ticks).toEqual([0, ...ticks.slice(1).map((_, k) => ticks[1] + k * TICKS_PER_SEASON)]);
    expect(ticks.length).toBe(4);
    for (let n = 0; n < TALLY.most * 3; n++) {
      s.tick += TICKS_PER_SEASON;
      tally.look(s);
    }
    const { counts } = tally;
    expect(counts.length).toBeLessThanOrEqual(TALLY.most);
    expect(counts[0].tick).toBe(0);
    const gaps = counts.slice(1).map(({ tick }, k) => tick - counts[k].tick);
    expect(gaps.at(-1)).toBe(TICKS_PER_SEASON);
    expect(gaps.every((gap, k) => k === 0 || gap <= gaps[k - 1] || k < 3)).toBe(true);
  });
});

describe('the chart', () => {
  it('shows in every column all people of that time, once', () => {
    const { s, from, to } = courts(HUMAN, ELF, 40, 20);
    run(s, TICKS_PER_YEAR);
    for (const split of SPLITS) {
      const { bands, moments, top } = statsOf(s, split, 0);
      for (let x = 0; x < CHART.columns; x += 7) expect(inColumn(bands, x)).toBe(moments[x].people);
      expect(inColumn(bands, LAST)).toBe(s.ecology.people);
      expect(top).toBeGreaterThan(Math.max(...moments.map(({ people }) => people)));
    }
    const { bands } = statsOf(s, 'realms', 0);
    for (const c of [from, to]) expect(bands.find(({ id }) => id === c.realm)?.values[LAST]).toBe(alive(s, c));
  });

  it('puts small groups together, and keeps the order in which they began', () => {
    const s = flat();
    const names = Array.from({ length: 12 }, (_, k) => town(s, 4 + k, 40 + (k % 4) * 45, 40 + Math.floor(k / 4) * 45).realm);
    for (const k of s.kingdoms.list) k.proclaimed = true;
    s.chronicle.annals.look(s);
    const now = take(s);
    const bands = bandsOf(s, 'realms', [now, now]);
    const shown = bands.filter(({ id }) => id > 0);
    expect(shown.length).toBe(CHART.bands);
    expect(shown.map(({ id }) => id)).toEqual(shown.map(({ id }) => id).sort((a, b) => a - b));
    expect(shown.every(({ id }) => names.includes(id))).toBe(true);
    const least = Math.min(...shown.map(({ values }) => values[0]));
    for (const k of s.kingdoms.list) if (!shown.some(({ id }) => id === k.id)) expect(countOf(now.parts.realms, k.id)).toBeLessThanOrEqual(least);
    expect(bands.filter(({ id }) => id <= 0).map(({ id }) => id)).toEqual([REST, NONE].slice(0, bands.length - shown.length));
    expect(inColumn(bands, 0)).toBe(now.people);
  });

  it('is drawn without holes and overlaps, and knows what lies under the pointer', () => {
    const band = (id: number, name: string, n: number): Band => ({ id, name, color: id, to: null, gone: false, values: new Array<number>(CHART.columns).fill(n) });
    const view = { top: 100, bands: [band(1, 'Realm of Kingford', 50), band(2, 'Oak', 25), band(3, 'Elm', 1), band(4, 'Ash', 0)] };
    const layers = layersOf(view);
    expect(layers.map(({ path }) => path)).toEqual([`M0 ${CHART.rows / 2 + 1}H${CHART.columns}V${CHART.rows}H0Z`, `M0 ${CHART.rows / 4 + 1}H${CHART.columns}V${CHART.rows / 2}H0Z`, `M0 ${CHART.rows / 4 - 1}H${CHART.columns}V${CHART.rows / 4}H0Z`, '']);
    expect(layers.map(({ label }) => label?.text)).toEqual(['Realm of Kingford', 'Oak', undefined, undefined]);
    expect([CHART.rows - 1, CHART.rows / 2 - 1, CHART.rows / 4 - 1, 0].map((row) => bandAt(view, 5, row)?.id)).toEqual([1, 2, 3, undefined]);
  });

  it('has round numbers and years at its sides', () => {
    expect([[1511, 4], [60, 4], [7, 4], [100, 5], [0.4, 5]].map(([range, most]) => stepOf(range, most))).toEqual([500, 20, 2, 20, 1]);
    expect([[0, 100], [3, 1000], [250, 1000], [5, 0]].map(([n, all]) => shareOf(n, all))).toEqual(['0 %', '< 1 %', '25 %', '0 %']);
    const { s } = courts(HUMAN, ELF);
    s.tick = TICKS_PER_YEAR * 40;
    s.chronicle.tally.look(s);
    const { years, lines } = statsOf(s, 'realms', 0);
    expect(years.map(({ label }) => label)).toEqual(['10', '20', '30', '40']);
    for (const { at, label } of years) expect(at).toBeCloseTo((Number(label) - 1) / 40, 1);
    expect(lines[0]).toEqual({ at: 0, label: '0' });
    expect(lines.at(-1)?.at).toBeLessThanOrEqual(1);
  });

  it('can look back over the last years only', () => {
    const { s } = courts(HUMAN, ELF);
    for (let year = 2; year <= 60; year++) {
      s.tick = TICKS_PER_YEAR * year;
      s.chronicle.tally.look(s);
    }
    const [all, late] = [statsOf(s, 'realms', 0), statsOf(s, 'realms', 25)];
    expect([all.moments[0].when, late.moments[0].when]).toEqual(['Spring 1', 'Spring 36']);
    expect(late.moments.at(-1)).toEqual(all.moments.at(-1));
    expect(late.tiles[1].value).toBe(0);
  });
});

describe('wars and deaths', () => {
  it('are remembered with everybody who fell, also when a kingdom is gone', () => {
    const { s, a, b, from, to } = courts(HUMAN, ELF, 40, 20);
    const war = s.wars.declare(s, a, b);
    s.events.flush();
    const { tally } = s.chronicle;
    expect(tally.wars).toMatchObject([{ id: war.id, until: -1, sides: [{ id: a.id, name: a.name, color: a.color }, { id: b.id, name: b.name, color: b.color }], fallen: 0 }]);
    const before = statsOf(s, 'realms', 0);
    for (let n = 0; n < 3; n++) {
      s.wars.slain(s, from.members[n], to.members[n + 3]);
      s.animals.kill(s, to.members[n + 3], 'slain');
    }
    const during = statsOf(s, 'realms', 0);
    expect(during.deadliest).toMatchObject([{ id: war.id, note: expect.stringMatching(/^Since .*\. 3 slain\.$/) }]);
    expect(during.tiles.find(({ key }) => key === 'fallen')?.value).toBe(3);
    const slain = (view: typeof during): number => view.deaths.find(({ key }) => key === 'slain')?.n ?? 0;
    expect(slain(during) - slain(before)).toBe(3);
    s.wars.still(s, a);
    s.events.flush();
    expect(tally.wars[0]).toMatchObject({ until: s.tick, fallen: 3 });
    // Even if nobody is left to tell how it ended.
    const last = s.wars.declare(s, a, b);
    s.events.flush();
    last.parties.length = 0;
    s.wars.list.length = 0;
    tally.refresh(s);
    expect(tally.wars[1].until).toBe(s.tick);
  });

  it('stand in as few lines as possible, and never on top of each other', () => {
    const side = { id: 1, name: 'Oakford', color: 1 };
    const war = (id: number, since: number, until: number): WarRecord => ({ id, since, until, sides: [side, side], fallen: id });
    const bars = barsOf([war(1, 0, 400), war(2, 200, 600), war(3, 500, 700), war(4, 990, -1), war(5, 998, 998)], 0, 1000);
    expect(bars.map(({ lane }) => lane)).toEqual([0, 1, 0, 0, 1]);
    for (const one of bars) {
      expect(one.to - one.from).toBeGreaterThanOrEqual(CHART.brief - 1);
      expect(one.from).toBeGreaterThanOrEqual(0);
      expect(one.to).toBeLessThanOrEqual(LAST);
      for (const other of bars) if (other.id > one.id && other.lane === one.lane) expect(other.from).toBeGreaterThan(one.to + 1);
    }
    expect(bars[3].to).toBe(LAST);
  });

  it('count every dead person exactly once', () => {
    const s = flat();
    const c = town(s, 12, 90, 90);
    const before = total(take(s).died);
    for (const [n, i] of c.members.slice(2, 6).entries()) s.animals.kill(s, i, (['fire', 'plague', 'plague', 'erased'] as const)[n]);
    const { deaths, tiles } = statsOf(s, 'realms', 0);
    expect(total(deaths.map(({ n }) => n))).toBe(before + 4);
    expect(tiles.find(({ key }) => key === 'died')?.value).toBe(before + 4);
    expect(deaths[0]).toMatchObject({ key: 'plague', n: 2, part: 1 });
  });
});

describe('the page of numbers', () => {
  it('follows the living world, and what the player wants to see', () => {
    const { s, from } = courts(HUMAN, ELF, 40, 12);
    const r = new Reader({ sim: s, store: { get: () => ({ shell: { chronicleOpen: true } }), patch: () => undefined }, publishSoon: () => undefined } as unknown as Game);
    r.setTab('stats');
    expect(r.slice(s).stats).toMatchObject({ split: 'realms', span: 0 });
    r.setSplit('peoples');
    r.setSpan(25);
    const { stats } = r.slice(s);
    expect(stats).toMatchObject({ split: 'peoples', span: 25 });
    expect(stats?.bands.map(({ name }) => name)).toEqual(['Humans', 'Elves']);
    s.animals.kill(s, from.members[from.members.length - 1], 'age');
    expect(r.slice(s).stats?.tiles[0].value).toBe((stats?.tiles[0].value ?? 0) - 1);
    r.setTab('world');
    expect(r.slice(s).stats).toBeNull();
  });

  it('gives the story of a kingdom its curve', () => {
    const { s, a, from } = courts(HUMAN, ELF, 40, 12);
    run(s, TICKS_PER_SEASON * 2);
    const { curve } = storyOf(s, { to: 'realm', id: a.id });
    expect(curve).toEqual(curveOf(s, 'realms', a.id));
    expect(curve.at(-1)).toBe(alive(s, from));
    expect(storyOf(s, { to: 'city', id: from.id }).curve).toEqual([]);
  });
});
