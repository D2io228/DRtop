import { describe, expect, it } from 'vitest';
import { CLAIMS, GOOD, LOYALTY, RELATION, TICKS_PER_SEASON, TICKS_PER_YEAR, UNREST, yearsToTicks, type TraitKey } from '../src/engine/config';
import type { EventType } from '../src/engine/EventBus';
import type { Sim } from '../src/engine/Sim';
import type { City } from '../src/civ/City';
import type { Kingdom } from '../src/civ/Kingdoms';
import { describeCity } from '../src/inspect/city';
import { kingdomView } from '../src/inspect/kingdom';
import { stabilityOf, weighLoyalty, weighStability } from '../src/realm/Loyalty';
import { causesOf } from '../src/realm/Causes';
import { remember } from '../src/realm/Memory';
import { sumOf } from '../src/realm/Opinions';
import { rebel } from '../src/realm/Secession';
import { rulerOf } from '../src/realm/Rulers';
import { claimants } from '../src/realm/Succession';
import { weigh } from '../src/realm/Terms';
import { ACTION } from '../src/sim/Creatures';
import { courts, flat, realmOf, run, temper, town } from './worlds';

/** One kingdom with a capital and two more cities, and everything that happens in it. */
function realm(...traits: TraitKey[]): { s: Sim; k: Kingdom; seat: City; east: City; south: City; heard: string[] } {
  const s = flat();
  const seat = town(s, 26, 70, 80);
  const k = realmOf(s, seat);
  const [east, south] = [town(s, 20, 150, 80), town(s, 20, 70, 150)];
  for (const c of [east, south]) s.kingdoms.move(s, c, k);
  run(s, 60);
  temper(k, ...traits);
  const heard: string[] = [];
  for (const type of ['city.revolted', 'city.returned', 'ruler.deposed', 'kingdom.split', 'kingdom.united', 'war.declared'] as EventType[]) s.events.on(type, () => heard.push(type));
  return { s, k, seat, east, south, heard };
}

/** Time passes, and nobody goes hungry. */
function pass(s: Sim, years: number, until: () => boolean = () => false): void {
  for (let n = 0; n < years * 10 && !until(); n++) {
    for (const c of s.cities.list) c.stock[GOOD.grain] = 200;
    run(s, TICKS_PER_YEAR / 10);
  }
}

const points = (s: Sim, k: Kingdom, c: City, key: string): number => weighLoyalty(s, k, c).find((r) => r.key === key)?.points ?? 0;

describe('loyalty', () => {
  it('a badly ruled kingdom falls apart on its own, a well ruled one does not', () => {
    const bad = realm('cruel', 'greedy', 'lazy');
    pass(bad.s, 12, () => bad.heard.includes('city.revolted'));
    expect(bad.heard).toContain('city.revolted');
    // Settlers may have founded another one meanwhile: what counts is that one of the three has left.
    expect([bad.east, bad.south].some((c) => c.realm !== bad.k.id)).toBe(true);
    const broke = [bad.east, bad.south].find((c) => c.realm !== bad.k.id) as City;
    const o = realmOf(bad.s, broke);
    expect(rulerOf(bad.s, o)).toBeGreaterThanOrEqual(0);
    expect(CLAIMS[o.ruler?.claim ?? 0]).toBe('rebel');
    expect(o.era).toBe(bad.k.era);
    expect(broke.color).toBe(o.color);

    const good = realm('kind', 'clever', 'diligent');
    pass(good.s, 8);
    expect(good.heard).toEqual([]);
    expect(good.k.cities.length).toBeGreaterThanOrEqual(3);
    expect(stabilityOf(good.k)).toBeGreaterThan(70);
  });

  it('has reasons that add up, and moves slowly toward them', () => {
    const { s, k, seat, east } = realm();
    expect(points(s, k, seat, 'seat')).toBe(LOYALTY.seat);
    expect(points(s, k, east, 'distance')).toBeLessThan(-5);
    expect(points(s, k, east, 'foreign')).toBe(0);
    const aim = sumOf(weighLoyalty(s, k, east));
    east.famine = true;
    expect(sumOf(weighLoyalty(s, k, east))).toBeLessThan(aim - 25);
    east.famine = false;
    east.loyalty = 30;
    run(s, TICKS_PER_SEASON);
    expect(east.loyalty).toBeGreaterThan(32);
    expect(east.loyalty).toBeLessThan(30 + LOYALTY.pace / 2);
    const people = k.cities.reduce((n, c) => n + c.members.length, 0);
    expect(stabilityOf(k)).toBeCloseTo(k.cities.reduce((n, c) => n + c.loyalty * c.members.length, 0) / people, 3);
    expect(sumOf(weighStability(s, k))).toBeCloseTo(k.cities.reduce((n, c) => n + sumOf(weighLoyalty(s, k, c)) * c.members.length, 0) / people, -1);
  });

  it('a city that was taken remembers it for years', () => {
    const { s, a, b, to } = courts(0, 0);
    s.kingdoms.cede(s, to, a);
    expect(to.before).toBe(b.id);
    const fresh = points(s, a, to, 'conquered');
    expect(fresh).toBeLessThan(-20);
    s.tick += yearsToTicks(4);
    expect(points(s, a, to, 'conquered')).toBeCloseTo(fresh / 2, 0);
  });

  it('can be read in the panels, with everything behind it', () => {
    const { s, k, east } = realm('cruel');
    east.loyalty = 15;
    const view = kingdomView(s, k);
    expect(view.state.find(({ label }) => label === 'Stability')?.value).toMatch(/of 100/);
    expect(view.stability.items.length).toBeGreaterThan(2);
    const row = view.cities.find(({ id }) => id === east.id);
    expect(row?.loyalty).toBe('15');
    expect(row?.trouble).toBe('close to revolt');
    const rows = describeCity(s, east).sections[0].rows;
    expect(rows.find(({ label }) => label === 'Loyalty')?.why).toMatch(/Heading for \d+\. .*Old habit \+48/);
  });
});

describe('unrest', () => {
  it('an angry city gathers on its plaza once a season', () => {
    const { s, east } = realm();
    const { pool } = s.animals;
    let most = 0;
    for (let n = 0; n < TICKS_PER_SEASON; n += 10) {
      east.loyalty = 2;
      run(s, 10);
      const crowd = east.members.filter((i) => pool.action[i] === ACTION.protest && Math.hypot(pool.x[i] - east.x, pool.y[i] - east.y) < 7);
      most = Math.max(most, crowd.length);
    }
    expect(most).toBeGreaterThan(5);
    east.loyalty = 90;
    run(s, 40);
    expect(east.members.some((i) => pool.action[i] === ACTION.protest)).toBe(false);
  });

  it('a capital throws its ruler out', () => {
    const { s, k, seat, heard } = realm('cruel');
    const last = rulerOf(s, k);
    for (let n = 0; n < 50 && !heard.includes('ruler.deposed'); n++) {
      seat.loyalty = 5;
      run(s, TICKS_PER_SEASON / 2);
    }
    expect(heard).toContain('ruler.deposed');
    expect(rulerOf(s, k)).not.toBe(last);
    expect(CLAIMS[k.ruler?.claim ?? 0]).toBe('revolt');
    expect(seat.loyalty).toBeGreaterThan(UNREST.relief);
  });

  it('a city taken by treaty goes back to its old kingdom', () => {
    const { s, a, b, to } = courts(0, 0);
    const other = town(s, 16, 120, 150);
    s.kingdoms.move(s, other, b);
    s.kingdoms.cede(s, to, a);
    run(s, 20);
    const heard: unknown[] = [];
    s.events.on('city.returned', ({ data }) => heard.push(data?.to));
    rebel(s, a, to);
    run(s, 1);
    expect(heard).toEqual([b.name]);
    expect(to.realm).toBe(b.id);
    expect(to.before).toBe(0);
  });

  it('who tore a kingdom apart is not forgiven soon', () => {
    const { s, a, b } = courts(0, 0);
    remember(a, b, 'seceded');
    expect(causesOf(s, a, b)[0].key).toBe('revolt');
  });
});

describe('thrones', () => {
  it('two who want the same crown go to war for it, and the winner unites the kingdom', () => {
    const { s, k, seat, east, heard } = realm();
    const { pool } = s.animals;
    for (const c of k.cities) c.loyalty = 25;
    // Somebody in the east has made a name for themselves, but the council sits in the capital.
    pool.kills[east.members[0]] = 6;
    pool.kills[seat.members[4]] = 7;
    expect(claimants(s, k).length).toBeGreaterThan(8);
    const last = rulerOf(s, k);
    s.animals.kill(s, last, 'hunted');
    for (let n = 0; n < 40 && !heard.includes('kingdom.split'); n++) {
      for (const c of k.cities) c.loyalty = 25;
      run(s, 20);
    }
    expect(heard).toEqual(expect.arrayContaining(['kingdom.split', 'war.declared']));
    const o = realmOf(s, east);
    expect(o).not.toBe(k);
    expect(CLAIMS[o.ruler?.claim ?? 0]).toBe('rival');
    const [war] = s.wars.of(k.id);
    expect([war.cause, war.goal]).toEqual(['throne', 'throne']);
    // The rival's city falls.
    s.wars.hold(s, east, k.id);
    war.marks.fill(20);
    s.wars.end(s, war);
    expect(s.kingdoms.get(o.id)).toBeNull();
    expect(east.realm).toBe(k.id);
    expect(east.held).toBe(0);
    run(s, 60);
    expect(heard).toContain('kingdom.united');
    expect(k.cities).toContain(east);
  });

  it('old friends of the same blood become one', () => {
    const { s, a, b, to } = courts(0, 0);
    s.diplomacy.bind(s, a, b, RELATION.alliance);
    for (let n = 0; n < 3; n++) for (const [one, other] of [[a, b], [b, a]]) remember(one, other, 'gift');
    for (const [one, other] of [[a, b], [b, a]]) remember(one, other, 'rescued');
    b.people = 4;
    expect(sumOf(weigh(s, 'union', b, a, false))).toBeLessThan(-900);
    s.tick += yearsToTicks(9);
    to.loyalty = 40;
    b.people = 4;
    for (const i of to.members.slice(8)) s.animals.kill(s, i, 'age');
    run(s, 40);
    expect(sumOf(weigh(s, 'union', a, b, true))).toBeGreaterThanOrEqual(0);
    expect(sumOf(weigh(s, 'union', b, a, false))).toBeGreaterThanOrEqual(0);
    expect(s.diplomacy.hear(s, a, b, 'union', 0)).toBe(true);
    expect(to.realm).toBe(a.id);
    expect(s.kingdoms.get(b.id)).toBeNull();
    // Strangers are never asked.
    const two = courts(0, 2);
    two.s.diplomacy.bind(two.s, two.a, two.b, RELATION.alliance);
    expect(weigh(two.s, 'union', two.a, two.b, true).some(({ key }) => key === 'blood')).toBe(true);
  });
});
