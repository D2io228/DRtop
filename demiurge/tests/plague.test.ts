import { beforeEach, describe, expect, it } from 'vitest';
// The world first: trades and work know each other.
import { build, courts, flat, run, temper, town } from './worlds';
import type { City } from '../src/civ/City';
import { strike } from '../src/civ/Combat';
import { partners } from '../src/civ/Commerce';
import { AURA_KIND, BUILDING, DEAD_WALK, FEAT, FIRST_RACE, JOB, PLAGUES, QUARANTINE, SICKNESS, TICKS_PER_SEASON, TICKS_PER_YEAR, UNDEAD } from '../src/engine/config';
import type { Sim } from '../src/engine/Sim';
import { describeCity } from '../src/inspect/city';
import { describePerson } from '../src/inspect/person';
import { describePlague, describeRisen } from '../src/inspect/plague';
import { describeSoul } from '../src/inspect/soul';
import { infect, stow, vigor } from '../src/plague/Contagion';
import { illOf, proof, suffers, tollOf } from '../src/plague/Illness';
import type { Plague } from '../src/plague/Plague';
import { review, shunned, turnedAway, weighLock } from '../src/plague/Quarantine';
import { raise, REMAINS } from '../src/plague/Risen';
import { openGraves, patientAt } from '../src/powers/plague';
import { weighLoyalty } from '../src/realm/Loyalty';
import { sumOf } from '../src/realm/Opinions';
import { risenFrames } from '../src/render/art/undead';
import { ACTION, STATE } from '../src/sim/Creatures';
import { god } from './god';

const points = (list: ReadonlyArray<{ key: string; points: number }>, key: string): number => list.find((r) => r.key === key)?.points ?? 0;
const folk = (c: City, s: Sim, n = 0): number => c.members.filter((k) => s.animals.pool.job[k] !== JOB.ruler && s.animals.pool.inside[k] === 0)[n];
const texts = (model: { sections: ReadonlyArray<{ rows: ReadonlyArray<{ label: string; value: string; why?: string; links?: ReadonlyArray<{ name: string }> }> }> }): string =>
  model.sections.flatMap(({ rows }) => rows.map((r) => `${r.label}: ${r.value} ${(r.links ?? []).map((l) => l.name).join(', ')} ${r.why ?? ''}`)).join('\n');
/** From now on somebody has the first cough. */
function cough(s: Sim, i: number): void {
  const ill = illOf(s.folk.of(s, i));
  if (!ill) throw new Error('not ill');
  Object.assign(ill, { from: s.tick, until: s.tick + TICKS_PER_YEAR / 2 });
  s.animals.pool.coughs[i] = s.tick;
}
const begin = (s: Sim, c: City, i = folk(c, s)): Plague => s.plagues.begin(s, 'fever', c.x, c.y, c, 'crowd', i);

describe('a fever', () => {
  let s: Sim;
  let c: City;
  beforeEach(() => {
    s = flat();
    c = town(s, 30);
  });

  it('is caught once, and never again', () => {
    const i = folk(c, s);
    const plague = begin(s, c, i);
    const p = s.folk.of(s, i);
    expect(s.animals.pool.ill[i]).toBe(plague.id);
    expect(infect(s, i, plague, 0)).toBe(false);
    const ill = illOf(p);
    expect(ill && ill.from - s.tick).toBeGreaterThanOrEqual(PLAGUES[0].hatch[0] * TICKS_PER_YEAR - 1);
    expect(suffers(s.animals.pool, i, s.tick)).toBe(false);
    Object.assign(ill ?? {}, { from: s.tick, until: s.tick + 1, luck: -1 });
    run(s, 12);
    expect(s.animals.pool.ill[i]).toBe(0);
    expect(plague.well).toBe(1);
    expect(proof(p, plague.id)).toBe(true);
    expect(infect(s, i, plague, 0)).toBe(false);
    expect(texts(describePerson(s, i, false))).toContain('Immune');
  });

  it('goes from one to the next, and only to those who are close', () => {
    const [i, j, far] = [folk(c, s, 0), folk(c, s, 1), folk(c, s, 2)];
    const plague = begin(s, c, i);
    cough(s, i);
    const { pool } = s.animals;
    for (let k = 0; k < 400 && pool.ill[j] === 0; k++) {
      for (const n of [i, j, far]) pool.state[n] = STATE.held;
      [pool.x[i], pool.y[i], pool.x[j], pool.y[j], pool.x[far], pool.y[far]] = [60, 60, 60.8, 60, 66, 60];
      s.step();
    }
    expect(pool.ill[j]).toBe(plague.id);
    expect(s.folk.of(s, j).ills[0].by).toBe(pool.who[i]);
    expect(pool.ill[far]).toBe(0);
  });

  it('says what it takes from somebody, and why', () => {
    const i = folk(c, s);
    const plague = begin(s, c, i);
    const ill = illOf(s.folk.of(s, i));
    if (!ill) throw new Error('not ill');
    Object.assign(ill, { luck: 0 });
    const { pool } = s.animals;
    [pool.frail[i], pool.hunger[i], pool.energy[i], pool.age[i]] = [0, 0, 1, 25];
    const reasons: Parameters<typeof tollOf>[4] = [];
    const calm = tollOf(s, i, plague, ill, reasons);
    expect(calm).toBe(Math.max(0, sumOf(reasons ?? [])));
    pool.hunger[i] = 0.9;
    pool.age[i] = pool.life[i] * 0.9;
    expect(tollOf(s, i, plague, ill)).toBe(calm + SICKNESS.hungry + SICKNESS.old);
    s.auras.cast(s, AURA_KIND.bless, pool.x[i], pool.y[i], 6);
    expect(tollOf(s, i, plague, ill)).toBe(calm + SICKNESS.hungry + SICKNESS.old + SICKNESS.blessed);
    expect(texts(describePerson(s, i, false))).toMatch(/Will take: \d+ of 100/);
  });

  it('keeps people in bed, and kills nobody who is well', () => {
    const i = folk(c, s);
    begin(s, c, i);
    cough(s, i);
    s.people.mind.consider(s, i);
    expect(s.people.mind.scores[ACTION.ail]).toBeCloseTo(SICKNESS.wish);
    const [weak, strong] = [folk(c, s, 1), folk(c, s, 2)];
    for (const [k, luck] of [[weak, 1], [strong, -1]] as const) {
      infect(s, k, s.plagues.all.at(-1) as Plague, 0);
      cough(s, k);
      Object.assign(illOf(s.folk.of(s, k)) ?? {}, { luck });
      s.animals.pool.health[k] = 1;
    }
    const [p, q] = [s.folk.of(s, weak), s.folk.of(s, strong)];
    run(s, TICKS_PER_YEAR / 2 + 20);
    expect(p.died).toBeGreaterThanOrEqual(0);
    expect(p.cause).toBe('plague');
    expect(q.died).toBe(-1);
    expect(texts(describeSoul(s, p))).toContain('of the plague');
  });

  it('is felt by the city: loyalty, prayers and an own page', () => {
    const plague = begin(s, c);
    for (let n = 0; n < 9; n++) {
      const i = folk(c, s, n);
      infect(s, i, plague, 0);
      cough(s, i);
    }
    run(s, 40);
    expect(c.sick).toBeGreaterThanOrEqual(5);
    const k = s.kingdoms.get(c.realm);
    if (!k) throw new Error('no kingdom');
    expect(points(weighLoyalty(s, k, c), 'plague')).toBeCloseTo((c.sick / c.members.length) * SICKNESS.loyalty);
    expect(texts(describeCity(s, c))).toContain(`Sick: ${c.sick} of ${c.members.length}`);
    const page = describePlague(s, plague);
    expect(page.title).toBe(plague.name);
    expect(texts(page)).toContain(c.name);
  });

  it('loses its strength, and is over when the last one is well', () => {
    const plague = begin(s, c);
    expect(vigor(plague, s.tick)).toBe(1);
    expect(vigor(plague, s.tick + SICKNESS.wanes[1] * TICKS_PER_YEAR)).toBe(0);
    expect(s.plagues.rages).toBe(true);
    for (let year = 0; year < 14 && plague.over < 0; year++) run(s, TICKS_PER_YEAR);
    expect(plague.over).toBeGreaterThan(0);
    expect(plague.dead + plague.well).toBeLessThanOrEqual(plague.caught);
    expect(plague.sick).toBe(0);
    expect(s.plagues.rages).toBe(false);
    expect(s.events.history.some(({ type }) => type === 'plague.over')).toBe(true);
  });
});

describe('between two cities', () => {
  it('rats travel with the goods, but not without them', () => {
    const { s, from, to } = courts(0, 0, 40);
    const plague = begin(s, from);
    from.sick = 5;
    from.plague = plague.id;
    const trader = folk(from, s, 1);
    for (let n = 0; n < 60 && !to.members.some((i) => s.animals.pool.ill[i] !== 0); n++) stow(s, trader, from, to);
    const i = to.members.find((k) => s.animals.pool.ill[k] !== 0);
    expect(i).toBeDefined();
    expect(plague.towns.map(({ city }) => city)).toEqual([from.id, to.id]);
    expect(plague.towns[1].by).toBe(s.animals.pool.who[trader]);
    // Between two healthy cities nothing happens.
    from.sick = 0;
    const before = plague.caught;
    for (let n = 0; n < 60; n++) stow(s, trader, from, to);
    expect(plague.caught).toBe(before);
  });

  it('gates close out of fear, and open when it is over', () => {
    const { s, a, from, to } = courts(0, 0, 40);
    const wall = build(s, from, BUILDING.gate, from.x + 14, from.y);
    from.walls.push(wall);
    expect(weighLock(s, from)).toEqual([]);
    const plague = begin(s, to);
    to.sick = 6;
    to.plague = plague.id;
    review(s, from);
    const reasons = weighLock(s, from);
    expect(points(reasons, 'near')).toBeGreaterThan(QUARANTINE.near / 2);
    expect(from.locked).toBeGreaterThan(0);
    expect(wall.shut).toBe(true);
    expect(shunned(from, to)).toBe(true);
    expect([...partners(s, from)]).toEqual([]);
    const stranger = folk(to, s);
    [s.animals.pool.x[stranger], s.animals.pool.y[stranger]] = [from.x + 5, from.y];
    expect(turnedAway(s, stranger, from)).toBe(true);
    expect(turnedAway(s, folk(from, s), from)).toBe(false);
    expect(texts(describeCity(s, from))).toContain('Gates: Closed to strangers');
    // A trusting ruler leaves them open longer than a paranoid one.
    temper(a, 'paranoid');
    const wary = points(weighLock(s, from), 'ruler');
    temper(a, 'kind');
    expect(wary).toBeGreaterThan(points(weighLock(s, from), 'ruler'));
    to.sick = 0;
    review(s, from);
    expect(from.locked).toBe(0);
    expect(wall.shut).toBe(false);
  });
});

describe('the dead', () => {
  let s: Sim;
  let c: City;
  beforeEach(() => {
    s = flat();
    c = town(s, 30);
  });
  const { bones } = REMAINS;

  it('rise, walk toward the living, and fall to dust', () => {
    expect(openGraves(s, c.x + 26, c.y, 3, 6)).toBe(6);
    const plague = s.plagues.all.at(-1) as Plague;
    expect(plague.walking).toBe(6);
    run(s, 20);
    // They are counted, but nobody calls them a new people.
    expect(s.ecology.peak[UNDEAD]).toBe(6);
    expect(s.ecology.people).toBe(s.ecology.counts[FIRST_RACE]);
    expect(s.events.history.some(({ type, data }) => type === 'species.arrived' && data?.species === UNDEAD)).toBe(false);
    const { pool } = s.animals;
    const i = pool.resolve(s.plagues.risen[0]);
    expect(pool.species[i]).toBe(UNDEAD);
    expect(pool.variant[i] % 2).toBe(bones);
    const before = pool.x[i];
    run(s, DEAD_WALK.climb - 24);
    expect(pool.x[i]).toBe(before);
    expect(texts(describeRisen(s, i, false))).toContain('Climbs out of the ground');
    run(s, 160);
    expect(pool.state[i] === STATE.dead || pool.x[i] < before - 2).toBe(true);
    for (const h of s.plagues.risen) {
      const k = pool.resolve(h);
      if (k >= 0) pool.life[k] = 0;
    }
    run(s, 40);
    expect(plague.walking).toBe(0);
  });

  it('come back with the name they had, and find peace again', () => {
    const plague = s.plagues.begin(s, 'undeath', c.x, c.y, c, 'grave', -1);
    const [victim, hero] = [folk(c, s, 0), folk(c, s, 1)];
    const [p, q] = [s.folk.of(s, victim), s.folk.of(s, hero)];
    s.animals.kill(s, victim, 'undead');
    expect(p.cause).toBe('undead');
    const i = raise(s, plague, victim, 0, 0, 0);
    expect(s.animals.pool.who[i]).toBe(p.id);
    expect(p.after?.until).toBe(-1);
    expect(texts(describeSoul(s, p))).toContain('still walking');
    expect(describeRisen(s, i, false).title).toBe(`${p.name}, risen`);
    s.folk.of(s, hero).deeds.length = 0;
    s.animals.pool.health[i] = 0.001;
    strike(s, hero, i, 1);
    expect(p.after?.until).toBeGreaterThanOrEqual(0);
    expect(plague.felled).toBe(1);
    expect(p.after?.by).toBe(q.id);
    expect(q.deeds.some(({ key }) => key === FEAT.undead)).toBe(true);
    expect(texts(describeSoul(s, p))).toContain(`Laid to rest by ${q.name}`);
  });

  it('lose against a city that stands together', () => {
    // Grown and well: earlier graves have taken many.
    for (const i of c.members) {
      s.animals.pool.age[i] = 25;
      s.animals.pool.health[i] = 1;
    }
    openGraves(s, c.x + 16, c.y, 3, 4);
    const plague = s.plagues.all.at(-1) as Plague;
    for (let k = 0; k < 60 && plague.over < 0; k++) run(s, TICKS_PER_SEASON); // The last one may have wandered far away.
    expect(plague.over).toBeGreaterThan(0);
    expect(plague.felled).toBeGreaterThan(0);
    expect(c.members.length).toBeGreaterThan(0);
  });

  it('burn better than the living, and blessed ground takes them apart', () => {
    openGraves(s, 40, 40, 2, 2);
    const { pool } = s.animals;
    const [i, j] = s.plagues.risen.map((h) => pool.resolve(h));
    pool.frail[i] = 0;
    s.animals.hurt(s, i, 0.1, 'fire');
    expect(pool.health[i]).toBeCloseTo(1 - 0.1 * DEAD_WALK.burns);
    s.auras.cast(s, AURA_KIND.bless, 40, 40, 8);
    const body = pool.handle(j);
    // They would walk out of the light: this one cannot.
    for (let k = 0; k < DEAD_WALK.climb + (2 / DEAD_WALK.holy) * 10 && pool.state[j] !== STATE.dead; k++) {
      [pool.x[j], pool.y[j]] = [40, 40];
      s.step();
    }
    expect(pool.resolve(body) < 0 || pool.state[j] === STATE.dead).toBe(true);
  });

  it('look like nobody else', () => {
    for (const race of ['human', 'elf', 'dwarf', 'orc'] as const) {
      const [flesh, skeleton] = [risenFrames(race, false, false), risenFrames(race, false, true)];
      expect(flesh).toHaveLength(skeleton.length);
      expect(flesh[0]).not.toEqual(skeleton[0]);
      for (const rows of [...flesh, ...skeleton]) expect(new Set(rows.map((row) => row.length)).size).toBe(1);
    }
  });
});

describe('the powers', () => {
  it('make one person sick, and the next one with the same', () => {
    const s = flat();
    const c = town(s, 20);
    const g = god(s);
    g.use('plague');
    const i = folk(c, s);
    const { pool } = s.animals;
    expect(patientAt(s, pool.x[i], pool.y[i])).toBeGreaterThanOrEqual(0);
    g.stroke([[pool.x[i], pool.y[i]]]);
    expect(s.plagues.all).toHaveLength(2);
    expect(s.plagues.get(1)?.caught).toBe(1);
    g.stroke([[pool.x[i], pool.y[i]]]);
    expect(s.plagues.all).toHaveLength(2);
    expect(s.plagues.get(1)?.caught).toBe(2);
    expect(patientAt(s, 20, 20)).toBe(-1);
  });
});
