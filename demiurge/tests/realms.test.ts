import { describe, expect, it } from 'vitest';
import { CivTest, describeCiv, judgeCiv, raceOf } from '../src/engine/CivTest';
import { FIRST_RACE, CITY, EXPAND, GOOD, RACES, WAR_TEST } from '../src/engine/config';
import type { Sim } from '../src/engine/Sim';
import { describeWar, judgeWar, WarTest } from '../src/engine/WarTest';
import { influenceOf } from '../src/civ/Territory';
import { newLand } from '../src/civ/Treks';
import { describeCity } from '../src/inspect/city';
import { traceLoops } from '../src/render/Outline';
import { city, flat, run } from './worlds';

/** Lets only the survey run. */
function survey(s: Sim): void {
  s.territory.refresh();
  for (let n = 0; n < 200; n++) s.territory.tick(s);
}

describe('territory', () => {
  it('reaches as far as the influence of a city, and grows with its people', () => {
    const s = flat();
    const c = city(s, 100, 100, 4);
    survey(s);
    const small = s.kingdoms.get(c.realm)?.tiles ?? 0;
    const reach = influenceOf(c);
    expect(small).toBeGreaterThan(reach * reach);
    expect(s.world.owner[100 * s.world.w + 100]).toBe(c.id);
    expect(s.world.owner[100 * s.world.w + 100 + Math.ceil(reach) + 1]).toBe(0);
    for (let n = 0; n < 60; n++) c.members.push(c.members[0]);
    survey(s);
    expect(s.kingdoms.get(c.realm)?.tiles).toBeGreaterThan(small * 1.5);
  });

  it('is shared between neighbors without gaps or overlaps', () => {
    const s = flat();
    const a = city(s, 100, 100, 30);
    const b = city(s, 124, 100, 30, 1);
    survey(s);
    const { owner, w } = s.world;
    const line = Array.from({ length: 25 }, (_, n) => owner[100 * w + 100 + n]);
    expect(new Set(line)).toEqual(new Set([a.id, b.id]));
    expect(line.filter((id, n) => n > 0 && id !== line[n - 1])).toHaveLength(1);
    expect(a.color).not.toBe(b.color);
  });

  it('moves its borders only when something has changed', () => {
    const s = flat();
    city(s, 100, 100, 10);
    survey(s);
    const { version } = s.territory;
    survey(s);
    expect(s.territory.version).toBe(version);
  });
});

describe('kingdoms', () => {
  it('are founded with the first city and proclaimed once it is a village', () => {
    const s = flat();
    const seen: string[] = [];
    s.events.on('kingdom.founded', ({ data }) => seen.push(String(data?.name)));
    const c = city(s, 100, 100, 4);
    run(s, CITY.census);
    expect(s.kingdoms.isCapital(c)).toBe(true);
    expect(seen).toEqual([]);
    for (let n = 0; n < 8; n++) s.cities.join(s, s.animals.spawn(s, FIRST_RACE, 100, 104, 0), c);
    run(s, CITY.census * 2);
    expect(seen).toEqual([s.kingdoms.get(c.realm)?.name]);
    expect(seen[0]).toContain(c.name);
  });

  it('take in who settles on their land, and choose a new capital when the old one is lost', () => {
    const s = flat();
    const a = city(s, 100, 100, 30);
    survey(s);
    const b = s.cities.found(s, 0, 112, 100);
    const stranger = s.cities.found(s, 3, 100, 112);
    expect(b.realm).toBe(a.realm);
    expect(b.color).toBe(a.color);
    expect(stranger.realm).not.toBe(a.realm);
    const k = s.kingdoms.get(a.realm);
    s.cities.list.splice(s.cities.list.indexOf(a), 1);
    s.kingdoms.tick(s);
    expect(k?.capital).toBe(b.id);
  });
});

describe('settlers', () => {
  it('leave a crowded city with bread and wood, and found a loyal one on good land', () => {
    const s = flat();
    const c = city(s, 100, 100, EXPAND.crowd.human + 4);
    expect(newLand(s, c)).not.toBeNull();
    s.treks.consider(s, c);
    const [trek] = s.treks.list;
    expect(trek.people).toBeGreaterThanOrEqual(4);
    expect(trek.food).toBe(EXPAND.food);
    expect(c.stock[GOOD.wood]).toBe(60 - EXPAND.wood);
    expect(Math.hypot(trek.x - c.x, trek.y - c.y)).toBeGreaterThanOrEqual(EXPAND.from - 1);
    for (let n = 0; n < 1500 && s.cities.list.length < 2; n++) run(s, 1);
    expect(s.cities.list).toHaveLength(2);
    expect(s.cities.list[1].realm).toBe(c.realm);
    expect(s.cities.list[1].stock[GOOD.wood]).toBeGreaterThan(0);
    run(s, 300);
    expect(s.cities.list[1].members.length).toBeGreaterThanOrEqual(4);
    // The next group has to wait.
    s.treks.consider(s, c);
    expect(s.tick).toBeLessThan(c.nextTrek);
    const rows = describeCity(s, c).sections[0].rows;
    expect(rows[0].why).toContain('capital');
  }, 30_000);
});

describe('borders', () => {
  it('trace the edge of every region once', () => {
    const rows = ['........', '.11..2..', '.111.22.', '..1..22.', '........', '...1....', '...11...', '........'];
    const at = (x: number, y: number): number => Number(rows[y]?.[x]?.replace('.', '0') ?? 0);
    const seen = new Uint8Array(64);
    const loops: Array<[number, number]> = [];
    for (let y = 0; y < 8; y++) traceLoops(8, 8, at, (realm, loop) => loops.push([realm, loop.length / 2]), seen, y);
    // Edges of the tiles around each region.
    expect(loops).toEqual([[1, 12], [2, 10], [1, 8]]);
  });
});

describe('civtest', () => {
  it('wants a kingdom of several cities, and ways between them', () => {
    const good = { proclaimed: 14, spread: 33, people: 400, paths: 90, roads: 30 };
    expect(judgeCiv(good)).toEqual({ kingdom: true, roads: true, pass: true });
    expect(judgeCiv({ ...good, spread: 0 })).toMatchObject({ kingdom: false, pass: false });
    expect(judgeCiv({ ...good, paths: 20 })).toMatchObject({ roads: false, pass: false });
    expect(judgeCiv({ ...good, people: 0, paths: 0, roads: 0 }).pass).toBe(false);
    expect(raceOf('Dwarf')).toBe(2);
    expect(raceOf('gnome')).toBe(-1);
  });

  it('sets two people down on every world and tells what became of them', () => {
    const never = (_: unknown, error: unknown): never => {
      throw error;
    };
    const lines: string[] = [];
    // The most beautiful spot of the second world is a lake.
    const test = new CivTest(['eden 1', 'eden 2'], 2, 0, { onFault: never, onEventError: never }, (r) => lines.push(...describeCiv(r)), () => {});
    for (let n = 0; n < 100_000 && !test.step(); n++);
    expect(test.progress).toBe(1);
    expect(test.results.map((r) => r.settled)).toEqual([1, 1]);
    for (const r of test.results) {
      expect(r.people).toBeGreaterThanOrEqual(2);
      expect(r.verdict.pass).toBe(false);
    }
    // People, realms, trade, and the verdict, for each of them.
    expect(lines).toHaveLength(8);
    expect(lines.filter((line) => /trade/i.test(line))).toHaveLength(2);
    expect(lines.join()).not.toContain('{');
  }, 120_000);
});

describe('wartest', () => {
  const history = {
    people: 900, kingdoms: 9, first: 11, wars: 3, causes: { hatred: 1, border: 2 }, marches: 6, battles: 2, sieges: 2, taken: 2, razed: 0, revolts: 1, ended: 2, treaties: 1,
    dragon: { name: 'X', alive: true, raids: 3, people: 12, houses: 9, waste: 800 },
  };

  it('wants wars for a reason, sieges, treaties that move borders, and a dragon that leaves its mark', () => {
    expect(judgeWar(history)).toEqual({ reasons: true, armies: true, treaties: true, dragon: true, pass: true });
    expect(judgeWar({ ...history, wars: 0, causes: {} })).toMatchObject({ reasons: false, pass: false });
    expect(judgeWar({ ...history, sieges: 0 })).toMatchObject({ armies: false, pass: false });
    expect(judgeWar({ ...history, treaties: 0 })).toMatchObject({ treaties: false, pass: false });
    expect(judgeWar({ ...history, dragon: null })).toMatchObject({ dragon: false, pass: false });
    expect(judgeWar({ ...history, dragon: { ...history.dragon, waste: 60 } })).toMatchObject({ dragon: false });
    expect(judgeWar({ ...history, dragon: { ...history.dragon, waste: 107, houses: 14 } })).toMatchObject({ dragon: true });
  });

  it('sets four peoples down, calls a dragon late, and tells the history', () => {
    const never = (_: unknown, error: unknown): never => {
      throw error;
    };
    const lines: string[] = [];
    const test = new WarTest(['eden 1'], 4, { onFault: never, onEventError: never }, (r) => lines.push(...describeWar(r)), () => {});
    for (let n = 0; n < 100_000 && !test.step(); n++);
    const [r] = test.results;
    expect(r.people).toBeGreaterThan(WAR_TEST.bands * WAR_TEST.heads * RACES.length * 0.6);
    expect(r.kingdoms).toBeGreaterThan(2);
    expect(r.dragon?.name).toBeTruthy();
    expect(r.verdict.pass).toBe(false);
    lines.push(...describeWar({ seed: 'X', ...history, verdict: judgeWar(history) }));
    expect(lines).toHaveLength(10);
    expect(lines.join()).not.toMatch(/[{}]|undefined/);
  }, 120_000);
});
