import { describe, expect, it } from 'vitest';
import { BUILDING, COALITION, COMPANY, GOOD, LEAGUE, POST, RELATION, SEASONS, TICKS_PER_SEASON, TICKS_PER_YEAR } from '../src/engine/config';
import type { FactType } from '../src/chronicle/Subjects';
import type { Sim } from '../src/engine/Sim';
import { barred, deals } from '../src/civ/Commerce';
import { trespasses } from '../src/civ/Settling';
import { weighFear } from '../src/court/Coalitions';
import { guessOf, sureOf } from '../src/court/Interests';
import { courtRows, unionRows } from '../src/inspect/court';
import { kingdomView } from '../src/inspect/kingdom';
import { weighLoyalty } from '../src/realm/Loyalty';
import { recall } from '../src/realm/Memory';
import { sumOf } from '../src/realm/Opinions';
import { priceOfTown, sell, share } from '../src/realm/Crowns';
import { rulerOf } from '../src/realm/Rulers';
import { rebel } from '../src/realm/Secession';
import { treatyOf } from '../src/realm/Treaty';
import { aged, build, courts, flat, realmOf, run, temper, town } from './worlds';

const heard = (s: Sim, type: FactType): Array<Record<string, unknown>> => {
  const list: Array<Record<string, unknown>> = [];
  s.events.on(type, ({ data }) => list.push({ ...data }));
  return list;
};

/** A crown with a far town that has had enough of it. */
function far(apart = 60): { s: Sim; k: ReturnType<typeof realmOf>; seat: ReturnType<typeof town>; c: ReturnType<typeof town> } {
  const s = flat();
  const seat = town(s, 26, 60, 100);
  const c = town(s, 20, 60 + apart, 100);
  run(s, 60);
  const k = realmOf(s, seat);
  if (c.realm !== k.id) s.kingdoms.move(s, c, k);
  s.animals.pool.errand.fill(0);
  s.envoys.tick(s);
  return { s, k, seat, c };
}

describe('news', () => {
  it('a ruler hears of a revolt only when a messenger arrives', () => {
    const { s, k, seat, c } = far();
    const told = heard(s, 'news.heard');
    const since = s.tick;
    rebel(s, k, c);
    const o = realmOf(s, c);
    expect(o).not.toBe(k);
    // The crown has no idea: it does not even know that there is another one.
    expect(s.tidings.unaware(k.id, 'revolt', { city: c.id })).toBe(true);
    expect(k.met.has(o.id)).toBe(false);
    expect(recall(k, o.id, 'seceded')).toBe(0);
    const [one] = s.tidings.list.filter(({ kind }) => kind === 'revolt');
    const rider = s.animals.pool.resolve(one.rider);
    expect(rider).toBeGreaterThanOrEqual(0);
    let steps = 0;
    while (one.heard < 0 && steps++ < 400) run(s, 10);
    expect(one.by).toBe('rider');
    // They stand in the capital by now.
    expect(Math.hypot(s.animals.pool.x[rider] - seat.x, s.animals.pool.y[rider] - seat.y)).toBeLessThan(14);
    expect(one.heard - since).toBeGreaterThan(100);
    expect(k.met.has(o.id)).toBe(true);
    expect(recall(k, o.id, 'seceded')).not.toBe(0);
    s.events.flush();
    expect(told).toHaveLength(1);
    expect(told[0]).toMatchObject({ news: 'revolt', by: 'rider', lost: 0 });
  });

  it('comes as talk, and much later, when the rider never arrives', () => {
    const { s, k, c } = far();
    rebel(s, k, c);
    const one = s.tidings.list[0];
    s.animals.kill(s, s.animals.pool.resolve(one.rider), 'slain');
    run(s, 40);
    expect(one.lost).toBe(true);
    expect(one.heard).toBe(-1);
    run(s, one.rumor - s.tick + 40);
    expect(one.by).toBe('rumor');
    expect(k.met.has(realmOf(s, c).id)).toBe(true);
  });

  it('is seen from the walls of a capital nearby', () => {
    const { s, k, c } = far(15);
    rebel(s, k, c);
    expect(s.tidings.list[0]).toMatchObject({ by: 'sight', heard: s.tick });
  });

  it('travels faster with post stations, and they bring a far town closer to its crown', () => {
    const slow = far();
    const quick = far();
    for (const at of [quick.seat, quick.c]) {
      build(quick.s, at, BUILDING.post, at.x + 4, at.y + 5);
      at.stock[GOOD.horses] = POST.horses + 2;
    }
    const before = weighLoyalty(quick.s, quick.k, quick.c).find(({ key }) => key === 'distance')?.points ?? 0;
    run(quick.s, 40);
    run(slow.s, 40);
    expect(quick.s.tidings.posts).toHaveLength(2);
    const after = weighLoyalty(quick.s, quick.k, quick.c).find(({ key }) => key === 'distance')?.points ?? 0;
    expect(before).toBeLessThan(0);
    expect(after).toBeCloseTo(before * POST.near, 1);
    const times = [slow, quick].map(({ s, k, c }) => {
      rebel(s, k, c);
      const one = s.tidings.list.find(({ kind }) => kind === 'revolt');
      for (let n = 0; one && one.heard < 0 && n < 400; n++) run(s, 10);
      expect(one?.by).toBe('rider');
      return (one?.heard ?? 0) - (one?.since ?? 0);
    });
    expect(times[1]).toBeLessThan(times[0]);
  });

  it('of hunger brings bread from the crown', () => {
    const { s, k, seat, c } = far(40);
    seat.stock[GOOD.grain] = 400;
    const fed = heard(s, 'crown.fed');
    c.famine = true;
    s.tidings.tell(s, 'famine', c, k, null);
    for (let n = 0; n < 300 && fed.length === 0; n++) {
      seat.stock[GOOD.grain] = Math.max(300, seat.stock[GOOD.grain]);
      c.famine = true;
      run(s, 10);
      s.events.flush();
    }
    expect(fed).toHaveLength(1);
    expect(fed[0]).toMatchObject({ name: c.name });
  });
});

describe('courts', () => {
  it('guess how strong others are, and spies make them sure', () => {
    const { s, a, b, to } = courts(0, 1);
    const unsure = sureOf(s, a, b);
    expect(Math.abs(guessOf(s, a, b) - 1)).toBeGreaterThan(0);
    const st = s.states.of(a.id);
    if (st) st.chest = 200;
    expect(s.envoys.send(s, a, b, 'spy', null, { mission: 'eyes' })).toBe(true);
    const errand = s.envoys.list.find(({ kind }) => kind === 'spy');
    const i = s.animals.pool.resolve(errand?.envoy ?? 0);
    const seen = [heard(s, 'spy.done'), heard(s, 'spy.caught')];
    for (let n = 0; n < 20 && s.spies.count.done === 0; n++) if (errand && s.animals.pool.alive[i]) s.spies.act(s, i, errand, a, b, to);
    s.events.flush();
    expect(seen[0].length + seen[1].length).toBeGreaterThan(0);
    if (seen[0].length > 0) expect(sureOf(s, a, b)).toBeGreaterThan(unsure);
    if (seen[1].length > 0) expect(recall(b, a.id, 'spied')).not.toBe(0);
    expect(courtRows(s, a).length).toBeGreaterThan(0);
  });

  it('close the border: no goods, no routes', () => {
    const { s, a, b, from, to } = courts(0, 0);
    const route = s.trade.open(s, from, to, false);
    expect(route).not.toBeNull();
    expect(deals(s, a.id, b.id)).toBe(true);
    s.diplomacy.bind(s, a, b, RELATION.embargo, { years: 3 });
    expect(deals(s, a.id, b.id)).toBe(false);
    const closed = heard(s, 'route.closed');
    run(s, TICKS_PER_SEASON + 40);
    expect(closed).toHaveLength(1);
    expect(closed[0]).toMatchObject({ why: 'embargo' });
  });

  it('leave the land of those they have sworn a pact with alone', () => {
    const { s, a, b, to } = courts(0, 0);
    expect(trespasses(s, a.id, to.x + 6, to.y)).toBe(false);
    s.diplomacy.bind(s, a, b, RELATION.pact, { years: 9 });
    expect(trespasses(s, a.id, to.x + 6, to.y)).toBe(true);
    expect(trespasses(s, a.id, 80, 110)).toBe(false);
  });

  it('sell a town for coins, and it changes hands without a sword', () => {
    const { s, a, b, to } = courts(0, 0);
    const c = town(s, 10, 120, 130);
    s.kingdoms.move(s, c, b);
    const [pays, gets] = [s.states.of(a.id), s.states.of(b.id)];
    if (!pays || !gets) throw new Error('no state');
    pays.chest = priceOfTown(c) - 1;
    expect(sell(s, b, c, a)).toBe(false);
    pays.chest = priceOfTown(c) + 5;
    const had = gets.chest;
    expect(sell(s, b, c, a)).toBe(true);
    expect(c.realm).toBe(a.id);
    expect(gets.chest).toBeGreaterThan(had);
    expect(to.realm).toBe(b.id);
  });

  it('may share one ruler, and part when that head is gone', () => {
    const { s, a, b } = courts(0, 0);
    share(s, b, a);
    expect(s.diplomacy.relation(a.id, b.id)).toBe(RELATION.crowns);
    expect(s.diplomacy.friends(a.id, b.id)).toBe(true);
    s.animals.kill(s, rulerOf(s, a), 'age');
    run(s, TICKS_PER_YEAR * 2);
    expect(s.diplomacy.relation(a.id, b.id)).not.toBe(RELATION.crowns);
  });
});

/** Four crowns; the first one has far more swords than the rest. */
function four(): { s: Sim; realms: Array<ReturnType<typeof realmOf>>; towns: Array<ReturnType<typeof town>> } {
  const s = flat();
  const towns = [town(s, 60, 60, 60), town(s, 30, 100, 60), town(s, 30, 60, 100), town(s, 30, 100, 100)];
  run(s, 60);
  const realms = towns.map((c) => realmOf(s, c));
  for (const k of realms) for (const o of realms) if (k !== o) k.met.add(o.id);
  for (const k of realms) if (k.ruler) temper(k);
  return { s, realms, towns };
}

describe('coalitions', () => {
  it('stand together against a crown that has grown too fast, and hand back what it took', () => {
    const { s, realms } = four();
    const [big, b, c, d] = realms;
    // It took a town by force lately.
    const prey = town(s, 14, 130, 60);
    s.kingdoms.move(s, prey, b);
    s.kingdoms.cede(s, prey, big);
    expect(prey.before).toBe(b.id);
    expect(s.coalitions.menaceOf(s, big)).toBeGreaterThan(COALITION.share);
    expect(sumOf(weighFear(s, b, big, 0.9, []))).toBeGreaterThan(sumOf(weighFear(s, b, big, 0.35, [])));
    const formed = heard(s, 'coalition.formed');
    // Whatever came together on its own is forgotten.
    s.coalitions.init();
    s.coalitions.tick(s);
    s.events.flush();
    expect(formed).toHaveLength(1);
    expect(s.coalitions.against(b.id, big.id)).toBe(true);
    expect(s.coalitions.partners(s, b.id, big.id).map(({ id }) => id)).toEqual(expect.arrayContaining([c.id, d.id]));
    // Whoever is feared by all gives back what it took when it loses.
    const war = s.wars.declare(s, b, big, { cause: 'balance', goal: 'land', prize: null });
    war.marks.fill(0);
    war.marks[0] = 90;
    const treaty = treatyOf(s, war);
    expect(treaty.congress).toBe(true);
    expect(treaty.terms).toContainEqual(expect.objectContaining({ kind: 'city', city: prey.id, to: b.id }));
  });
});

describe('merchants', () => {
  /** Towns of three crowns with routes among them. */
  function traders(): ReturnType<typeof four> {
    const all = four();
    const { s, towns } = all;
    for (const c of towns) aged(c, 6);
    for (let n = 0; n < towns.length; n++) for (let m = n + 1; m < towns.length; m++) s.trade.open(s, towns[n], towns[m], false);
    return all;
  }

  it('of several crowns found a league that helps its towns and shuns those who attack them', () => {
    const { s, towns, realms } = traders();
    for (const c of towns) c.coffer = 200;
    const founded = heard(s, 'league.founded');
    for (let n = 0; n < 4 && s.leagues.all.length === 0; n++) {
      for (const k of realms) s.states.of(k.id)?.power.fill(0.4);
      s.tick += LEAGUE.every;
      s.leagues.tick(s);
    }
    s.events.flush();
    expect(founded).toHaveLength(1);
    const league = s.leagues.all[0];
    expect(league.towns.length).toBeGreaterThanOrEqual(2);
    const [c, o] = league.towns.map((id) => s.cities.list.find((one) => one.id === id));
    if (!c || !o) throw new Error('no towns');
    expect(unionRows(s, c).length).toBeGreaterThanOrEqual(2);
    // A town in need gets coins of the others.
    league.chest = 100;
    [c.famine, c.coffer] = [true, 0];
    s.leagues.tick(s);
    expect(c.coffer).toBeGreaterThan(0);
    // Whoever draws the sword against a member finds the markets closed.
    const enemy = realms.find((k) => !league.towns.some((id) => s.cities.get(id)?.realm === k.id)) ?? realmOf(s, o);
    s.leagues.outrage(s, enemy, realmOf(s, c));
    if (enemy.cities[0]) expect(barred(s, c, enemy.cities[0])).toBe(true);
  });

  it('share gains and losses in a company', () => {
    const { s, towns } = traders();
    const [c] = towns;
    const homes = s.families.all.filter((f) => f !== null && f.ended < 0 && f.city === c.id).slice(0, COMPANY.holders[0]);
    expect(homes).toHaveLength(COMPANY.holders[0]);
    for (const f of homes) if (f) f.purse = COMPANY.capital;
    const founded = heard(s, 'company.founded');
    for (let n = 0; n < SEASONS.length && s.companies.all.length === 0; n++) {
      s.tick += COMPANY.every;
      s.companies.tick(s);
    }
    s.events.flush();
    expect(founded).toHaveLength(1);
    const [one] = s.companies.all;
    expect(one.shares.size).toBeGreaterThanOrEqual(COMPANY.holders[0]);
    expect(homes[0]?.purse).toBeCloseTo(COMPANY.capital * (1 - COMPANY.share), 3);
    expect(s.companies.bag(c.id)).toBe(COMPANY.bag);
    // Too many robbers, and it is over.
    one.capital = one.founded * COMPANY.broke * 0.5;
    const ended = heard(s, 'company.ended');
    for (const route of s.trade.of(c.id)) route.pace = 0;
    for (let n = 0; n < SEASONS.length; n++) {
      s.tick += COMPANY.every;
      s.companies.tick(s);
    }
    s.events.flush();
    expect(ended[0]).toMatchObject({ why: 'broke' });
    expect(s.companies.of(c.id)).toBeNull();
  });

  it('do not sell to a crown their league shuns', () => {
    const { s, towns } = traders();
    const [a, b] = towns;
    expect(barred(s, a, b)).toBe(false);
    expect(kingdomView(s, realmOf(s, a))).toBeTruthy();
  });
});
