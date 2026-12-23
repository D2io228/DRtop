import { describe, expect, it } from 'vitest';
import { CITY, EXPAND, GOOD } from '../src/engine/config';
import type { Sim } from '../src/engine/Sim';
import type { City } from '../src/civ/City';
import { influenceOf } from '../src/civ/Territory';
import { newLand } from '../src/civ/Treks';
import { describeCity } from '../src/inspect/city';
import { traceLoops } from '../src/render/Outline';
import { FLAG } from '../src/sim/Creatures';
import { flat, run } from './worlds';

/** A city with `people` grown inhabitants and full stores. */
function city(s: Sim, x: number, y: number, people: number, race = 0): City {
  const { pool } = s.animals;
  const c = s.cities.found(s, race, x, y);
  for (let n = 0; n < people; n++) {
    const i = s.animals.spawn(s, 6 + race, x + (n % 7) - 3, y + 3 + Math.floor(n / 7), 0);
    pool.age[i] = 20;
    pool.flags[i] = n % 2 === 0 ? pool.flags[i] | FLAG.female : pool.flags[i] & ~FLAG.female;
    s.cities.join(s, i, c);
  }
  c.stock[GOOD.grain] = 200;
  c.stock[GOOD.wood] = 60;
  return c;
}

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
    for (let n = 0; n < 8; n++) s.cities.join(s, s.animals.spawn(s, 6, 100, 104, 0), c);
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
