import { describe, expect, it, vi } from 'vitest';
import { ERA, AMENITY_OF, BUILDING, BUILDINGS, GOOD, isRampart, JOB, QUARTER, QUARTER_OF, RANKS, TOWN } from '../src/engine/config';
import type { Sim } from '../src/engine/Sim';
import { rankFor, type City } from '../src/civ/City';
import { findPlot } from '../src/civ/Layout';
import { buyerFor, costOfBuilding, manorFor } from '../src/economy/Ventures';
import { spend } from '../src/economy/Household';
import type { Family } from '../src/family/Families';
import { describeBuilding } from '../src/inspect/building';
import { describeCity } from '../src/inspect/city';
import type { InspectorModel } from '../src/inspect/model';
import { weighLoyalty } from '../src/realm/Loyalty';
import { publicWork, tend } from '../src/town/Amenities';
import { lookFor, quarterFor } from '../src/town/Quarters';
import { weighSite, worthOf } from '../src/town/Sites';
import { build, flat, hush, realmOf, run, town } from './worlds';

vi.mock('../src/render/Cursors', () => ({ cursorStyle: (id: string) => id }));

const text = ({ sections }: InspectorModel): string => sections.flatMap(({ label, rows }) => [label, ...rows.map(({ label: name, value, why }) => `${name}: ${value} ${why ?? ''}`)]).join('\n');
const settled = (s: Sim, people = 20, era: number = ERA.iron): City => {
  const c = town(s, people, 100, 100, 0, era);
  run(s, 320);
  return c;
};
const homes = (s: Sim, c: City): Family[] => [...s.families.living(c.id)];
const counted = (c: City): Uint16Array => {
  const counts = new Uint16Array(BUILDINGS.length);
  for (const b of c.buildings) counts[b.type]++;
  return counts;
};

describe('towns', () => {
  it('grow through seven ranks, from a camp to a metropolis', () => {
    expect(RANKS.length).toBe(7);
    let rank = 0;
    for (const [n, { people }] of RANKS.entries()) expect((rank = rankFor(people, rank))).toBe(n);
    // A few deaths do not make a village of a town.
    expect(rankFor(RANKS[4].people - 5, 4)).toBe(4);
  });

  it('every building belongs somewhere, and the public ones do something', () => {
    for (const [type, { key }] of BUILDINGS.entries()) {
      if (isRampart(type)) continue;
      expect(QUARTER_OF[type], key).toBeGreaterThanOrEqual(0);
    }
    for (const key of ['well', 'bath', 'sewer', 'aqueduct', 'hospital', 'tavern', 'theatre', 'palace'] as const) expect(AMENITY_OF[BUILDING[key]], key).not.toBeNull();
  });

  it('wells keep it clean, hospitals care, taverns and theatres are worth loyalty', () => {
    const s = hush(flat('life'));
    const c = settled(s, 60);
    tend(s, c);
    const [clean, joy] = [c.clean, c.joy];
    expect(clean).toBeLessThan(0.75);
    build(s, c, BUILDING.well, 104, 95);
    build(s, c, BUILDING.sewer, 108, 95);
    build(s, c, BUILDING.tavern, 112, 95);
    build(s, c, BUILDING.theatre, 116, 95);
    build(s, c, BUILDING.hospital, 122, 95);
    tend(s, c);
    expect(c.clean).toBeGreaterThan(clean + 0.2);
    expect(c.joy).toBeGreaterThan(joy + 0.5);
    expect([c.care, c.pride].every((n) => n > 0.3)).toBe(true);
    const reasons = weighLoyalty(s, realmOf(s, c), c);
    expect(reasons.find(({ key }) => key === 'joy')?.points).toBeCloseTo(c.joy * TOWN.joy);
    const card = text(describeCity(s, c));
    expect(card).toContain('Life in town');
    expect(card).toContain('Why people live here');
  });

  it('are missed one after the other as a town grows', () => {
    const s = hush(flat('public'));
    const c = settled(s, 40);
    const order: string[] = [];
    for (let n = 0; n < 8; n++) {
      const type = publicWork(s, c, counted(c));
      if (type < 0) break;
      order.push(BUILDINGS[type].key);
      build(s, c, type, 60 + n * 5, 70);
    }
    expect(order[0]).toBe('well');
    expect(order).toEqual(expect.arrayContaining(['tavern', 'granary', 'shop']));
    expect(order).not.toContain('theatre');
    expect(order).not.toContain('palace');
    const k = realmOf(s, c);
    k.proclaimed = true;
    k.people = TOWN.palace;
    // First the houses from which a realm is ruled, then the one it is proud of.
    for (const type of [BUILDING.treasury, BUILDING.court]) {
      expect(publicWork(s, c, counted(c))).toBe(type);
      build(s, c, type, 60 + type, 80);
    }
    expect(publicWork(s, c, counted(c))).toBe(BUILDING.palace);
  });

  it('the rich build near the plaza, the poor at the edge, and it shows', () => {
    const s = hush(flat('quarters'));
    const c = settled(s, 30);
    const [rich, poor, trader] = homes(s, c);
    for (const f of homes(s, c)) f.purse = 10 * f.members.length;
    c.wealth = c.members.length * 10;
    rich.purse = 60 * rich.members.length;
    poor.purse = 1;
    trader.trade = JOB.trader;
    expect([rich, poor, trader, null].map((f) => quarterFor(c, BUILDING.house, f))).toEqual([QUARTER.noble, QUARTER.poor, QUARTER.merchant, QUARTER.poor]);
    expect([QUARTER.noble, QUARTER.craft, QUARTER.poor].map((q) => lookFor(q, BUILDING.house, 1))).toEqual([2, 1, 0]);
    const away: Record<number, number> = { [QUARTER.noble]: 0, [QUARTER.poor]: 0 };
    build(s, c, BUILDING.tannery, 112, 104);
    for (let n = 0; n < 12; n++) {
      const quarter = n % 2 === 0 ? QUARTER.noble : QUARTER.poor;
      const plot = findPlot(s, c, BUILDING.house, quarter);
      if (!plot) throw new Error('no room');
      build(s, c, BUILDING.house, plot.x, plot.y).quarter = quarter;
      away[quarter] += Math.hypot(plot.x + 1 - c.x, plot.y + 1 - c.y) / 6;
    }
    expect(away[QUARTER.noble]).toBeLessThan(away[QUARTER.poor] - 1);
    const house = c.buildings[c.buildings.length - 2];
    expect(text(describeBuilding(s, house))).toContain('Noble quarter');
  });

  it('a family that has everything wants a manor', () => {
    const s = hush(flat('manor'));
    const c = settled(s, 24);
    for (const f of homes(s, c)) f.purse = 5;
    expect(manorFor(s, c)).toBeNull();
    const [f] = homes(s, c);
    f.purse = costOfBuilding(c, BUILDING.manor) * 2;
    expect(manorFor(s, c)?.family).toBe(f);
  });

  it('shops sell more, and their owners live on it', () => {
    const s = hush(flat('shop'));
    const c = settled(s, 30);
    const [owner, guest] = homes(s, c);
    const shop = build(s, c, BUILDING.shop, 108, 95);
    s.families.own(owner, shop.id, s);
    c.stock[GOOD.cloth] = c.stock[GOOD.pottery] = 30;
    guest.purse = 200;
    const had = owner.purse;
    spend(s, guest, 0.5);
    expect(owner.purse).toBeGreaterThan(had);
    expect(buyerFor(s, c, BUILDING.hall)).toBeNull();
  });

  it('places are weighed for eleven reasons', () => {
    const s = flat('sites');
    const { world } = s;
    const at = world.at(100, 100);
    const dry = weighSite(world, 0, 100, 100);
    if (!dry) throw new Error('nobody can live there');
    expect(dry.map(({ key }) => key)).toEqual(expect.arrayContaining(['soil', 'relief']));
    const before = worthOf(world, 0, 100, 100);
    // A stream nearby, on ground that is high enough.
    world.riverDistance[at] = 2;
    expect(worthOf(world, 0, 100, 100)).toBeGreaterThan(before);
    const c = town(s, 12, 130, 100);
    expect(weighSite(world, c.race, 100, 100, s)?.some(({ key }) => key === 'kin')).toBe(true);
    expect(c.site.length).toBeGreaterThan(2);
  });
});
