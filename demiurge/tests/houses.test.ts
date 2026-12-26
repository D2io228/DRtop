import { describe, expect, it } from 'vitest';
import type { City } from '../src/civ/City';
import type { Kingdom } from '../src/civ/Kingdoms';
import { CITY, CLAIMS, HOUSE, LAW, LAWS, RACES, RULER, TICKS_PER_YEAR, VALUES, yearsToTicks, type LawKey } from '../src/engine/config';
import type { Sim } from '../src/engine/Sim';
import { t } from '../src/engine/strings';
import { lawFor } from '../src/culture/Culture';
import { weighMatch, wed } from '../src/folk/Couples';
import { slotOf, type Person } from '../src/folk/Person';
import { describeHouse, familyTree, reignRows, throneRows } from '../src/inspect/house';
import { describePerson } from '../src/inspect/person';
import { bondOf, heldFor, type House } from '../src/realm/Houses';
import { weighLoyalty } from '../src/realm/Loyalty';
import { opinions } from '../src/realm/Opinions';
import { crown, rulerOf } from '../src/realm/Rulers';
import { dispute, weighRival } from '../src/realm/Secession';
import { claimants, claimBy, lawOf } from '../src/realm/Succession';
import { ARMS_SIZE, drawArms } from '../src/render/Arms';
import { FLAG } from '../src/sim/Creatures';
import { adopt, courts, flat, law, realmOf, run, temper, town } from './worlds';

const points = (list: ReadonlyArray<{ key: string; points: number }>, key: string): number => list.find((r) => r.key === key)?.points ?? 0;
const houseOf = (s: Sim, p: Person): House => {
  const house = s.houses.get(p.house);
  if (!house) throw new Error('no house');
  return house;
};
const MOURNING = yearsToTicks(RULER.mourning);

/** Grown people of no house, whom nobody knows yet. */
function strangers(s: Sim, c: City): number[] {
  const list = c.members.filter((i) => s.folk.of(s, i).house === 0 && s.animals.pool.age[i] >= 18);
  for (const i of list) Object.assign(s.folk.of(s, i), { ties: [], traits: [] });
  return list;
}

/** A ruler with four grown children: Ada (30), Ben (28), Cora (24), Dan (20), a grandchild, and an older sister of the ruler. */
function family(): { s: Sim; c: City; k: Kingdom; ruler: number; ada: number; ben: number; cora: number; dan: number; aunt: number; grandson: number } {
  const s = flat();
  const c = town(s, 30);
  const k = realmOf(s, c);
  const { pool } = s.animals;
  const ruler = rulerOf(s, k);
  pool.age[ruler] = 45;
  const others = c.members.filter((i) => i !== ruler);
  const women = others.filter((i) => (pool.flags[i] & FLAG.female) !== 0);
  const men = others.filter((i) => (pool.flags[i] & FLAG.female) === 0);
  const [ada, cora, aunt] = women;
  const [ben, dan, grandson] = men;
  adopt(s, ruler, ada, 30);
  adopt(s, ruler, ben, 28);
  adopt(s, ruler, cora, 24);
  adopt(s, ruler, dan, 20);
  adopt(s, ada, grandson, 15);
  const [r, a] = [s.folk.of(s, ruler), s.folk.of(s, aunt)];
  Object.assign(r, { mother: 9999 });
  Object.assign(a, { mother: 9999, born: s.tick - 50 * TICKS_PER_YEAR });
  pool.age[aunt] = 40;
  a.house = r.house;
  s.folk.all[9999] = { ...a, id: 9999, children: [r.id, a.id], house: 0, died: 0 };
  return { s, c, k, ruler, ada, ben, cora, dan, aunt, grandson };
}

describe('laws of succession', () => {
  it('give the same family different heirs', () => {
    const { s, c, k, ruler, ada, ben, cora, dan, aunt, grandson } = family();
    const next = (key: LawKey): number => {
      law(s, c, key);
      expect(lawOf(s, k)).toBe(key);
      return claimants(s, k).filter(({ i }) => i !== ruler)[0].i;
    };
    expect(next('eldest')).toBe(ada);
    expect(next('sons')).toBe(ben);
    expect(next('daughters')).toBe(ada);
    expect(next('youngest')).toBe(dan);
    expect(next('elder')).toBe(aunt);
    // The whole line under one law: children, grandchildren, then the ruler's sister.
    law(s, c, 'eldest');
    expect(claimants(s, k).filter(({ i }) => i !== ruler).slice(0, 6).map(({ i }) => i)).toEqual([ada, ben, cora, dan, grandson, aunt]);
    law(s, c, 'sons');
    expect(claimants(s, k).filter(({ i }) => i !== ruler).slice(0, 4).map(({ i }) => i)).toEqual([ben, dan, ada, cora]);
  });
  it('ask for merit where blood is not enough', () => {
    const { s, c, k, ruler, cora } = family();
    const { pool } = s.animals;
    law(s, c, 'worthy');
    s.folk.of(s, cora).renown = 200;
    expect(claimants(s, k).filter(({ i }) => i !== ruler)[0].i).toBe(cora);
    // Somebody from the street, with more friends and fame than anybody else.
    const [stranger, fighter] = strangers(s, c);
    s.folk.of(s, stranger).renown = 400;
    pool.hero[stranger] = 1;
    expect(claimants(s, k).filter(({ i }) => i !== ruler)[0].i).toBe(cora);
    s.folk.of(s, cora).renown = 0;
    law(s, c, 'council');
    expect(claimants(s, k).filter(({ i }) => i !== ruler)[0].i).toBe(stranger);
    law(s, c, 'might');
    s.folk.of(s, stranger).renown = pool.hero[stranger] = 0;
    pool.force[fighter] = 3;
    expect(claimants(s, k).filter(({ i }) => i !== ruler)[0].i).toBe(fighter);
  });
  it('tell every point of a claim, and by which right somebody came to the throne', () => {
    const { s, c, k } = family();
    for (const key of LAWS) {
      law(s, c, key);
      for (const one of claimants(s, k)) expect(one.reasons.reduce((sum, r) => sum + r.points, 0)).toBeCloseTo(one.points, 5);
    }
    const [heir] = claimants(s, k, 'eldest');
    const child = { ...heir, blood: 'child' as const };
    expect(claimBy('eldest', child)).toBe('child');
    expect(claimBy('elder', { ...heir, blood: 'sibling' })).toBe('house');
    expect(claimBy('worthy', child)).toBe('worthiest');
    expect(claimBy('council', child)).toBe('elected');
    expect(claimBy('might', child)).toBe('strongest');
    expect(claimBy('sons', { ...heir, blood: null })).toBe('council');
    for (const claim of CLAIMS) expect(t(`claim.${claim}`, { name: 'X' })).not.toBe(`claim.${claim}`);
  });
  it('fit the people and what they care about', () => {
    const count = (race: number, change: (values: Float32Array) => void, key: LawKey): number => {
      const values = new Float32Array(VALUES.length).fill(50);
      change(values);
      let n = 0;
      for (let seed = 0; seed < 600; seed++) if (LAWS[lawFor(race, values, seed)] === key) n++;
      return n;
    };
    const plain = (): void => undefined;
    expect(count(3, plain, 'might')).toBeGreaterThan(count(0, plain, 'might') * 3);
    expect(count(1, plain, 'might')).toBe(0);
    expect(count(0, (v) => { v[VALUES.indexOf('scholarly')] = 95; }, 'council')).toBeGreaterThan(count(0, plain, 'council') * 1.5);
    for (const key of LAWS) expect(LAW[key]).toBeDefined();
  });
});

describe('ruling houses', () => {
  it('begin with a founder and carry the crown on', () => {
    const { s, c, k, ruler, ada } = family();
    law(s, c, 'eldest');
    const founder = s.folk.of(s, ruler);
    const house = houseOf(s, founder);
    expect([house.founder, house.name, house.place]).toEqual([founder.id, founder.name, c.name]);
    s.animals.kill(s, ruler, 'slain');
    expect(k.reigns.at(-1)?.until).toBe(s.tick);
    run(s, MOURNING + CITY.census * 2);
    expect(rulerOf(s, k)).toBe(ada);
    expect(k.reigns).toHaveLength(2);
    expect(k.reigns[1]).toMatchObject({ house: house.id, person: s.folk.of(s, ada).id, until: -1, claim: CLAIMS.indexOf('child'), after: founder.name });
    expect(house.reigns).toHaveLength(2);
    expect(s.folk.of(s, ada).branch).toBe(0);
    expect(heldFor(s, k)).toBeGreaterThanOrEqual(s.tick - house.since - 1);
    s.tick += TICKS_PER_YEAR * 20;
    expect(points(weighLoyalty(s, k, c), 'house')).toBeCloseTo(20 * HOUSE.honor[0], 0);
    // A house that takes the throne from another one starts far below that.
    const [usurper] = strangers(s, c);
    crown(s, k, usurper, 'revolt');
    expect(points(weighLoyalty(s, k, c), 'house')).toBeCloseTo(HOUSE.strange, 1);
  });
  it('take in children and grandchildren of a crown, and nobody further away', () => {
    const { s, c, ruler, ada, grandson } = family();
    const parent = s.folk.of(s, ruler);
    const own = (p: Person): number => {
      const q = { ...p, id: 5000, house: 0, branch: 0, children: [] };
      s.houses.born(s, q, p.female ? p : null, p.female ? null : p, 1);
      return q.house === 0 ? -1 : q.branch;
    };
    expect(own(parent)).toBe(1);
    expect(own(s.folk.of(s, ada))).toBe(2);
    expect(own(s.folk.of(s, grandson))).toBe(-1);
    // Whoever is crowned brings their children along.
    const [father, son] = strangers(s, c);
    adopt(s, father, son, 12);
    expect(s.folk.of(s, son).house).toBe(0);
    crown(s, realmOf(s, c), father, 'revolt');
    expect(s.folk.of(s, son)).toMatchObject({ house: s.folk.of(s, father).house, branch: 1 });
    expect(houseOf(s, s.folk.of(s, father)).id).not.toBe(parent.house);
  });
  it('die out with their last member, and the records stay', () => {
    const { s, k, ruler, aunt } = family();
    const house = houseOf(s, s.folk.of(s, ruler));
    const heard: number[] = [];
    s.events.on('house.ended', ({ data }) => heard.push(Number(data?.house)));
    for (const id of [...house.members, s.folk.of(s, aunt).id]) {
      const i = slotOf(s, s.folk.get(id));
      if (i >= 0) s.animals.kill(s, i, 'age');
    }
    run(s, HOUSE.every + 2);
    expect(heard).toEqual([house.id]);
    expect(house.ended).toBeGreaterThan(0);
    run(s, MOURNING + CITY.census * 2);
    expect(s.houses.on(k)).not.toBe(house);
    expect(k.reigns[1].claim).toBe(CLAIMS.indexOf(lawOf(s, k) === 'council' ? 'elected' : lawOf(s, k) === 'might' ? 'strongest' : 'council'));
    const model = describeHouse(s, house);
    expect(JSON.stringify(model)).toContain(t('house.living.none'));
    expect(familyTree(s, house)[0].person.id).toBe(house.founder);
  });
  it('are bound by marriage, and their kingdoms think better of each other', () => {
    const { s, a, b, from, to } = courts(0, 0);
    const { pool } = s.animals;
    const [one, two] = [rulerOf(s, a), rulerOf(s, b)];
    // A daughter here and a son there.
    const bride = from.members.find((i) => i !== one && (pool.flags[i] & FLAG.female) !== 0) ?? -1;
    const groom = to.members.find((i) => i !== two && (pool.flags[i] & FLAG.female) === 0) ?? -1;
    for (const i of [bride, groom]) pool.mate[i] = 0;
    adopt(s, one, bride, 20);
    adopt(s, two, groom, 21);
    expect(points(weighMatch(s, bride, groom), 'house')).toBe(HOUSE.match);
    expect(points(opinions(s, a, b), 'wed')).toBe(0);
    const heard: string[] = [];
    s.events.on('house.wed', ({ data }) => heard.push(`${String(data?.from)} ${String(data?.to)}`));
    wed(s, bride, groom, 'house');
    run(s, 1);
    const [h, g] = [houseOf(s, s.folk.of(s, bride)), houseOf(s, s.folk.of(s, groom))];
    expect(heard).toEqual([`${h.name} ${g.name}`]);
    expect(points(opinions(s, a, b), 'wed')).toBe(HOUSE.wed);
    expect(bondOf(s, h, g)?.map(({ id }) => id)).toEqual([s.folk.of(s, bride).id, s.folk.of(s, groom).id]);
    s.houses.tick(s);
    expect(s.houses.bound(h.id, g.id)).toBe(true);
    s.animals.kill(s, bride, 'age');
    run(s, HOUSE.every + 1);
    expect(points(opinions(s, a, b), 'wed')).toBe(0);
  });
});

describe('disputes', () => {
  /** A kingdom with a second city; two children of the late ruler, the younger one in line. */
  function heirs(): { s: Sim; k: Kingdom; seat: City; east: City; older: number; younger: number } {
    const s = flat();
    const seat = town(s, 30, 80, 100);
    const k = realmOf(s, seat);
    const east = town(s, 24, 120, 100);
    s.kingdoms.move(s, east, k);
    run(s, CITY.census * 2);
    temper(k);
    const ruler = rulerOf(s, k);
    const [older, younger] = seat.members.filter((i) => i !== ruler);
    adopt(s, ruler, older, 30);
    adopt(s, ruler, younger, 22);
    law(s, seat, 'youngest');
    return { s, k, seat, east, older, younger };
  }
  it('are about blood, age and whose law counts', () => {
    const { s, k, east, older, younger } = heirs();
    const list = claimants(s, k);
    const [first, second] = [list.find(({ i }) => i === younger), list.find(({ i }) => i === older)];
    if (!first || !second) throw new Error('no heirs');
    expect(first.points).toBeGreaterThan(second.points);
    expect(points(weighRival(s, k, first, second), 'older')).toBe(HOUSE.rival.older);
    expect(points(weighRival(s, k, first, second), 'custom')).toBe(0);
    expect(points(weighRival(s, k, { ...first, blood: null }, second), 'blood')).toBe(HOUSE.rival.blood);
    // In the east they hold with the oldest child.
    s.cultures.adopt(s, east, s.cultures.at(s, 0, 220, 220));
    law(s, east, 'eldest');
    s.cities.move(s, older, east);
    expect(points(weighRival(s, k, first, second), 'custom')).toBe(HOUSE.rival.custom);
  });
  it('take somebody of the blood to the city that is most discontent', () => {
    const { s, k, east, older, younger } = heirs();
    for (const c of k.cities) c.loyalty = 22;
    const list = claimants(s, k);
    const own = [younger, older].map((i) => list.find((one) => one.i === i)).filter((one) => one !== undefined);
    dispute(s, k, own);
    const o = realmOf(s, east);
    expect(o).not.toBe(k);
    expect(rulerOf(s, o)).toBe(older);
    expect(s.animals.pool.city[older]).toBe(east.id);
    // One house, two thrones, and a war for them.
    expect(s.houses.on(o)?.id).toBe(s.folk.of(s, older).house);
    expect(s.wars.between(k.id, o.id)).toBeTruthy();
  });
});

describe('houses on screen', () => {
  it('have a page with rulers and a tree that leads back to the founder', () => {
    const { s, c, k, ruler, ada, grandson, ben } = family();
    law(s, c, 'eldest');
    s.animals.kill(s, ruler, 'slain');
    run(s, MOURNING + CITY.census * 2);
    const house = houseOf(s, s.folk.of(s, ada));
    const tree = familyTree(s, house);
    expect(tree[0]).toMatchObject({ depth: 0, crowned: true, person: { id: house.founder, gone: true } });
    const at = (i: number): number => tree.findIndex(({ person }) => person.id === s.folk.of(s, i).id);
    expect(tree[at(ada)]).toMatchObject({ depth: 1, crowned: true });
    expect(tree[at(grandson)].depth).toBe(2);
    expect(at(grandson)).toBe(at(ada) + 1);
    expect(tree[at(ben)]).toMatchObject({ depth: 1, crowned: false });
    const model = describeHouse(s, house);
    expect(model.arms).toEqual({ seed: house.arms, race: 0 });
    expect(model.sections[0].rows[0].links?.[0].id).toBe(house.founder);
    expect(model.sections[1].rows).toHaveLength(2);
    expect(JSON.stringify(model)).not.toMatch(/undefined|NaN|\{[a-z]+\}/);
    expect(reignRows(s, k)).toHaveLength(2);
    const rows = throneRows(s, k);
    expect(rows.map(({ label }) => label)).toEqual([t('inspect.house'), t('law'), t('heir')]);
    expect(rows[2].links?.[0].id).toBe(s.folk.of(s, grandson).id);
    // The one who is next knows it.
    const heir = describePerson(s, grandson, false);
    expect(JSON.stringify(heir.sections)).toContain(t('inspect.claim.first'));
    expect(JSON.stringify(heir.sections)).toContain(t('house.name', { name: house.name }));
  });
  it('stay readable when a family is large', () => {
    const { s, ruler, ada } = family();
    const house = houseOf(s, s.folk.of(s, ruler));
    const root = s.folk.of(s, ada);
    for (let n = 0; n < 200; n++) {
      const id = 20000 + n;
      s.folk.all[id] = { ...root, id, name: `Kid${n}`, mother: root.id, father: 0, children: [], marriages: [], branch: 2, born: n, died: n % 2 === 0 ? 50 : -1 };
      house.members.push(id);
    }
    const tree = familyTree(s, house);
    expect(tree.length).toBeLessThanOrEqual(90);
    expect(tree.find(({ person }) => person.id === root.id)?.more).toBeGreaterThan(100);
  });
  it('carry coats of arms that differ', () => {
    const seen = new Set<string>();
    for (let race = 0; race < RACES.length; race++) {
      for (let seed = 1; seed <= 30; seed++) {
        const pixels = drawArms(seed * 977, race);
        expect(pixels).toHaveLength(ARMS_SIZE * ARMS_SIZE);
        expect(pixels.filter((p) => p !== 0).length).toBeGreaterThan(180);
        seen.add(pixels.join());
      }
    }
    expect(seen.size).toBeGreaterThan(100);
  });
});
