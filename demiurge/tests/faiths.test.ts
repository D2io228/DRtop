import { beforeEach, describe, expect, it } from 'vitest';
// The world first: trades and work know each other.
import { adopt, build, courts, flat, live, run, temper, town } from './worlds';
import { preach, RITE, riteOf } from '../src/civ/trades/priest';
import { wayOf, type City } from '../src/civ/City';
import { ALTAR, AURA_KIND, BUILDING, FAITH, JOB, KINDS_OF_FAITH, QUARREL, SCHISM, SIGNS_OF_FAITH, STEP, TENET, TENETS, TICKS_PER_YEAR, TRAITS, type TenetKey, type TraitKey } from '../src/engine/config';
import { wayOfLife } from '../src/culture/Culture';
import type { Sim } from '../src/engine/Sim';
import { t } from '../src/engine/strings';
import { standOf, teaches, tenetsFor, type Faith } from '../src/faith/Faith';
import { creedDef } from '../src/faith/Kinds';
import { chosenIn, weighSchism, weighSermon } from '../src/faith/Persuasion';
import type { Person } from '../src/folk/Person';
import { describeBuilding } from '../src/inspect/building';
import { describeCity } from '../src/inspect/city';
import { describeFaith, tenetEffect } from '../src/inspect/faith';
import { describePerson } from '../src/inspect/person';
import { hearerAt } from '../src/powers/faiths';
import { aimOf, weighWar, zealOf } from '../src/realm/Causes';
import { weighLoyalty } from '../src/realm/Loyalty';
import { opinions, sumOf } from '../src/realm/Opinions';
import { rulerOf } from '../src/realm/Rulers';
import { settle, treatyOf } from '../src/realm/Treaty';
import { drawSeal } from '../src/render/Arms';
import { FAITHLESS_COLOR, FAITHS, MindMap } from '../src/render/MindMap';
import { ramp } from '../src/render/Palette';
import { god } from './god';

const points = (list: ReadonlyArray<{ key: string; points: number }>, key: string): number => list.find((r) => r.key === key)?.points ?? 0;
const trait = (key: TraitKey): number => TRAITS.findIndex((other) => other.key === key);
const tenets = (...keys: TenetKey[]): { tenets: number[] } => ({ tenets: keys.map((key) => TENETS.indexOf(key)) });
const gift = (p: Person, ...keys: TraitKey[]): void => void Object.assign(p, { traits: keys.map(trait) });
/** Somebody who neither rules nor fights, without any traits. */
function plain(s: Sim, c: City, n = 0): number {
  const i = c.members.filter((k) => s.animals.pool.job[k] !== JOB.ruler)[n];
  gift(s.folk.of(s, i));
  return i;
}
/** A faith that teaches what is wanted, with all of a city behind it or not. */
function found(s: Sim, c: City, keys: TenetKey[], all = true): Faith {
  const faith = s.faiths.arise(s, plain(s, c), 'voice', null);
  Object.assign(faith, tenets(...keys));
  if (all) for (const i of c.members) s.faiths.convert(s, s.folk.of(s, i), faith, 'neighbors');
  run(s, FAITH.every);
  return faith;
}

describe('a new faith', () => {
  let s: Sim;
  let c: City;
  beforeEach(() => {
    s = flat();
    c = town(s, 30);
  });

  it('has a prophet, a sign, a holy city, three tenets that go together, and first believers', () => {
    const heard: string[] = [];
    s.events.on('faith.founded', ({ importance, data }) => heard.push(`${importance} ${String(data?.name)}`));
    const i = plain(s, c);
    const p = s.folk.of(s, i);
    const faith = s.faiths.arise(s, i, 'voice', null);
    run(s, 1);
    expect(heard).toEqual([`3 ${faith.name}`]);
    expect(faith).toMatchObject({ prophet: p.id, city: c.id, place: c.name, parent: 0, lost: -1 });
    expect(SIGNS_OF_FAITH[faith.sign]).toBeDefined();
    expect(new Set(faith.tenets).size).toBe(FAITH.tenets);
    expect(s.faiths.isProphet(p)).toBe(true);
    expect(s.animals.pool.job[i]).toBe(JOB.priest);
    expect(p.belief?.how).toBe('prophet');
    expect(p.deeds.some(({ about }) => about === faith.name)).toBe(true);
    const first = c.members.filter((j) => s.folk.of(s, j).belief?.how === 'first');
    expect(first.length).toBeGreaterThan(0);
  });

  it('teaches what fits its prophet, and never two things that quarrel', () => {
    const p = s.folk.of(s, plain(s, c));
    const count = (keys: TraitKey[], tenet: TenetKey): number => {
      gift(p, ...keys);
      let n = 0;
      for (let seed = 1; seed <= 200; seed++) {
        const list = tenetsFor(p, null, seed * 7919, null);
        expect(list).toHaveLength(FAITH.tenets);
        for (const [a, b] of QUARREL) expect(list.includes(TENETS.indexOf(a)) && list.includes(TENETS.indexOf(b))).toBe(false);
        if (list.includes(TENETS.indexOf(tenet))) n++;
      }
      return n;
    };
    expect(count(['kind', 'calm'], 'mercy')).toBeGreaterThan(count([], 'mercy') * 1.5);
    expect(count(['cruel'], 'sword')).toBeGreaterThan(count([], 'sword') * 1.5);
  });

  it('changes how a city lives: more from the fields, more learned, more trees', () => {
    found(s, c, ['plow', 'books', 'groves']);
    expect(c.faith).toBe(1);
    // Their customs alone: they may have moved on a little since the town was founded.
    const before = wayOfLife(c.race, s.cultures.get(c.culture));
    expect(wayOf(c).farming).toBeCloseTo(before.farming * (1 + TENET.plow.farming), 5);
    expect(wayOf(c).wit).toBeCloseTo(before.wit * (1 + TENET.books.wit) * (1 + creedDef(s.faiths.get(1) as Faith).wit), 5);
    expect(wayOf(c).replant).toBe(before.replant + 1);
    expect(tenetEffect('plow')).toContain('12 %');
    for (const key of TENETS) {
      expect(tenetEffect(key)).not.toMatch(/[{}]|undefined|NaN/);
      expect(tenetEffect(key).length).toBeGreaterThan(12);
    }
  });

  it('is handed on to children, whoever of the parents holds it', () => {
    const faith = found(s, c, ['word', 'alms', 'plow'], false);
    const [a, b] = [s.folk.of(s, plain(s, c, 3)), s.folk.of(s, plain(s, c, 4))];
    a.faith = faith.id;
    b.faith = 0;
    expect(s.faiths.taught(a, b, 5)).toBe(faith.id);
    expect(s.faiths.taught(b, a, 5)).toBe(faith.id);
    expect(s.faiths.taught(b, null, 5)).toBe(0);
  });

  it('is forgotten when the last believer is gone', () => {
    const faith = found(s, c, ['word', 'alms', 'plow']);
    const lost: string[] = [];
    s.events.on('faith.lost', ({ data }) => lost.push(String(data?.name)));
    for (const p of s.folk.all) if (p) p.faith = 0;
    run(s, FAITH.every + 1);
    expect(faith.lost).toBeGreaterThan(0);
    expect(lost).toEqual([faith.name]);
    expect(c.faith).toBe(0);
    expect(s.faiths.living()).toBe(0);
    expect(describeFaith(s, faith).subtitle).toContain('forgotten');
  });

  it('comes to somebody pious with a winning way', () => {
    const chosen = plain(s, c, 2);
    gift(s.folk.of(s, chosen), 'pious', 'charismatic');
    expect(chosenIn(s, c, FAITH.prophet.ages, 0)).toBe(chosen);
    gift(s.folk.of(s, chosen), 'doubting');
    expect(chosenIn(s, c, FAITH.prophet.ages, 0)).not.toBe(chosen);
  });

  it('comes by itself, sooner or later, and sooner where a god has sent a sign', () => {
    const wild = live('meadow', { kind: 'grassland' });
    const home = town(wild, 30);
    wild.auras.cast(wild, AURA_KIND.bless, home.x, home.y, 12);
    const { rng, faiths } = wild;
    const { float } = rng;
    const look = faiths.tick.bind(faiths);
    // One look at the sky is enough when luck is on their side.
    faiths.tick = (s) => {
      rng.float = () => 0;
      look(s);
      rng.float = float;
    };
    for (let n = 0; n < 2 * TICKS_PER_YEAR && faiths.all.length === 1; n++) wild.step();
    expect(wild.faiths.all.length).toBeGreaterThan(1);
  });
});

describe('preaching', () => {
  it('weighs what can be named, and wins over whoever it moves', () => {
    const s = flat();
    const c = town(s, 30);
    const faith = found(s, c, ['alms', 'plow', 'books'], false);
    for (const j of c.members) if (s.folk.of(s, j).id !== faith.prophet) Object.assign(s.folk.of(s, j), { faith: 0, belief: null });
    run(s, FAITH.every);
    const prophet = c.members.find((j) => s.folk.of(s, j).id === faith.prophet) ?? -1;
    const j = plain(s, c, 4);
    const listener = s.folk.of(s, j);
    const chance = (): number => sumOf(weighSermon(s, faith, prophet, j, c));
    const usual = chance();
    gift(listener, 'pious');
    expect(chance()).toBeGreaterThan(usual);
    expect(points(weighSermon(s, faith, prophet, j, c), 'prophet')).toBeGreaterThan(0);
    gift(listener);
    gift(s.folk.of(s, prophet), 'charismatic');
    expect(chance()).toBeGreaterThan(usual);
    let won = 0;
    const { pool } = s.animals;
    for (const k of c.members) [pool.x[k], pool.y[k]] = [pool.x[prophet] + 1, pool.y[prophet]];
    for (let n = 0; n < 12; n++) won += preach(s, prophet, c, faith);
    expect(won).toBeGreaterThan(6);
    expect(faith.won).toBe(won);
    const believer = c.members.map((k) => s.folk.of(s, k)).find(({ belief }) => belief?.how === 'sermon');
    expect(believer?.belief?.by).toBe(faith.prophet);
    expect(s.folk.of(s, prophet).deeds.length).toBeGreaterThan(1);
  });

  it('is what priests do: to the plaza, then to the temple, where one of the same faith works', () => {
    const s = flat();
    const c = town(s, 40);
    build(s, c, BUILDING.temple, c.x + 8, c.y - 6);
    const faith = found(s, c, ['alms', 'plow', 'books']);
    run(s, 200);
    expect(c.jobs[JOB.priest]).toBeGreaterThan(0);
    const stages = new Set<number>();
    const { pool } = s.animals;
    let sermons = 0;
    const words = new Set<string>();
    const i = c.members.find((k) => s.folk.of(s, k).id === faith.prophet) ?? -1;
    // A long row of houses may lie between bed and plaza.
    for (let n = 0; n < 1200 || (n < 4000 && stages.size < 4); n++) {
      s.step();
      if (pool.task[i] !== JOB.priest || pool.step[i] !== STEP.labor) continue;
      const stage = riteOf(pool.strokes[i]);
      if (stage === RITE.preach && !stages.has(stage)) sermons++;
      stages.add(stage);
      if (n % 20 === 0 || stage === RITE.preach) words.add(describePerson(s, i, false).sections.find(({ label }) => label === t('inspect.mind'))?.rows[0].why ?? '');
    }
    expect([...stages].sort()).toEqual([RITE.walk, RITE.preach, RITE.back, RITE.pray]);
    expect(sermons).toBeGreaterThan(0);
    expect([...words].some((word) => word.startsWith('Preaches: '))).toBe(true);
    for (const k of c.members) if (pool.job[k] === JOB.priest) expect(s.folk.of(s, k).faith).toBe(faith.id);
  });

  it('goes to other cities, on foot, and comes back', () => {
    const { s, from, to } = courts(0, 0, 40, 30);
    build(s, from, BUILDING.temple, from.x + 8, from.y - 6);
    const faith = found(s, from, ['word', 'alms', 'plow']);
    // No daughters of their own: there is only one city to go to.
    Object.assign(s.treks, { consider: () => undefined });
    const sent: number[] = [];
    s.events.on('mission.sent', ({ data }) => sent.push(Number(data?.to)));
    for (let n = 0; n < 6 * TICKS_PER_YEAR && !sent.includes(to.id); n++) s.step();
    expect(sent).toContain(to.id);
    for (let n = 0; n < 6 * TICKS_PER_YEAR && (to.creeds.get(faith.id) ?? 0) === 0; n++) s.step();
    expect(to.creeds.get(faith.id) ?? 0).toBeGreaterThan(0);
    const convert = to.members.map((i) => s.folk.of(s, i)).find(({ belief }) => belief?.how === 'sermon');
    expect(convert).toBeDefined();
    const row = describeCity(s, to).sections.find(({ label }) => label === t('inspect.faith'));
    expect(row?.rows.length).toBeGreaterThan(0);
  });
});

describe('crowns and altars', () => {
  function two(first: TenetKey[], second: TenetKey[] | null): ReturnType<typeof courts> & { one: Faith; other: Faith | null } {
    const world = courts(0, 0, 40, 30);
    const one = found(world.s, world.from, first);
    const other = second && found(world.s, world.to, second);
    for (const k of [world.a, world.b]) temper(k);
    return { ...world, one, other };
  }

  it('one faith brings kingdoms together, two keep them apart, and heresy is worst', () => {
    const { s, a, b, one, other, to } = two(['word', 'plow', 'books'], ['alms', 'plow', 'scales']);
    if (!other) throw new Error();
    expect(standOf(one, other)).toBe('other');
    expect(points(opinions(s, a, b), 'altar.other')).toBe(ALTAR.opinion.other);
    Object.assign(other, { parent: one.id });
    expect(points(opinions(s, a, b), 'altar.heresy')).toBe(ALTAR.opinion.heresy);
    for (const i of to.members) s.faiths.convert(s, s.folk.of(s, i), one, 'sermon');
    expect(points(opinions(s, a, b), 'altar.same')).toBe(ALTAR.opinion.same);
    Object.assign(one, tenets('mercy', 'purity', 'books'));
    expect(points(opinions(s, a, b), 'mercy')).toBe(TENET.mercy.opinion);
  });

  it('a city is loyal to a crown that kneels where it kneels', () => {
    const { s, a, one, from } = two(['alms', 'crown', 'books'], null);
    expect(points(weighLoyalty(s, a, from), 'altar.same')).toBe(ALTAR.same);
    expect(points(weighLoyalty(s, a, from), 'teaching')).toBe(TENET.alms.loyalty + TENET.crown.loyal);
    const ruler = s.folk.of(s, rulerOf(s, a));
    ruler.faith = 0;
    expect(s.faiths.of(s, a.id)).toBeNull();
    expect(points(weighLoyalty(s, a, from), 'altar.none')).toBe(ALTAR.none);
    expect(points(weighLoyalty(s, a, from), 'teaching')).toBe(TENET.alms.loyalty + TENET.crown.apart);
    expect(one.people).toBeGreaterThan(from.members.length * 0.9);
  });

  it('the court follows a ruler who takes up another faith', () => {
    const { s, a, one, from } = two(['alms', 'crown', 'books'], ['word', 'plow', 'scales']);
    const news: string[] = [];
    s.events.on('crown.faith', ({ data }) => news.push(String(data?.to)));
    const ruler = rulerOf(s, a);
    const heir = adopt(s, ruler, plain(s, from, 6), 12);
    const other = s.faiths.get(2);
    if (!other) throw new Error();
    s.rng.float = () => 0.5;
    s.faiths.convert(s, s.folk.of(s, ruler), other, 'sermon');
    run(s, FAITH.every + 1);
    expect(news).toEqual([other.name]);
    expect(heir.faith).toBe(other.id);
    expect(heir.belief?.how).toBe('court');
    expect(from.faith).toBe(one.id);
  });

  it('wars are fought in the name of faith, and the loser kneels', () => {
    const { s, a, b, one, other, to } = two(['sword', 'crown', 'plow'], ['books', 'plow', 'scales']);
    if (!other) throw new Error();
    temper(a, 'pious');
    expect(zealOf(s, a, b)).toBeGreaterThan(0.5);
    expect(points(weighWar(s, a, b), 'cause.faith')).toBeGreaterThan(8);
    expect(points(weighWar(s, a, b), 'tenet')).toBe(TENET.sword.war);
    Object.assign(one, tenets('mercy', 'crown', 'plow'));
    expect(zealOf(s, a, b)).toBe(0);
    expect(points(weighWar(s, a, b), 'tenet')).toBe(TENET.mercy.war);
    Object.assign(one, tenets('sword', 'crown', 'plow'));
    a.grudges.clear();
    const war = s.wars.declare(s, a, b, { cause: 'faith', goal: 'creed', prize: null });
    for (let n = 0; n < 5; n++) s.wars.mark(a.id, b.id, 'battle');
    const treaty = treatyOf(s, war);
    expect(treaty.terms.some(({ kind }) => kind === 'creed')).toBe(true);
    settle(s, war, treaty);
    expect(s.faiths.of(s, b.id)).toBe(one);
    const forced = to.members.filter((i) => s.folk.of(s, i).belief?.how === 'sword').length;
    expect(forced).toBeGreaterThan(to.members.length * 0.15);
    expect(forced).toBeLessThan(to.members.length * 0.6);
  });

  it('a holy city in foreign hands is worth a war of its own', () => {
    const { s, a, b, one, to } = two(['sword', 'crown', 'plow'], ['books', 'plow', 'scales']);
    a.grudges.clear();
    a.deeds.clear();
    Object.assign(one, { city: to.id, kind: KINDS_OF_FAITH.indexOf('one') });
    const aim = aimOf(s, a, b);
    if (aim.cause === 'faith') expect(aim).toMatchObject({ goal: 'land', prize: to });
    expect(zealOf(s, a, b)).toBeGreaterThan(1);
  });
});

describe('a schism', () => {
  it('ripens far from the holy city and takes the city along, with one tenet changed', () => {
    const { s, from, to } = courts(0, 0, 60, 30);
    const mother = found(s, from, ['word', 'alms', 'plow']);
    for (const i of to.members) s.faiths.convert(s, s.folk.of(s, i), mother, 'sermon');
    run(s, FAITH.every);
    expect(to.faith).toBe(mother.id);
    const reasons = weighSchism(s, mother, to);
    expect(points(reasons, 'crown')).toBe(SCHISM.crown);
    expect(points(reasons, 'distance')).toBeGreaterThan(0);
    // The prophet holds it together as long as they live.
    expect(points(reasons, 'prophet')).toBe(SCHISM.prophet);
    const row = describeCity(s, to).sections.find(({ label }) => label === t('inspect.faith'))?.rows.at(-1);
    expect(row?.why).toContain(t('schism.crown'));
    to.strain = 100;
    run(s, FAITH.every);
    expect(s.faiths.all).toHaveLength(2);
    Object.assign(mother, { born: -SCHISM.age * TICKS_PER_YEAR, broke: -SCHISM.rest * TICKS_PER_YEAR });
    const news: string[] = [];
    s.events.on('faith.split', ({ data }) => news.push(`${String(data?.from)} ${String(data?.why)}`));
    to.strain = 100;
    run(s, FAITH.every + 1);
    const daughter = s.faiths.get(2);
    if (!daughter) throw new Error('no schism');
    expect(news).toHaveLength(1);
    expect(daughter).toMatchObject({ parent: mother.id, sign: mother.sign, city: to.id });
    expect(daughter.tenets.filter((n) => mother.tenets.includes(n))).toHaveLength(FAITH.tenets - 1);
    expect(to.faith).toBe(daughter.id);
    expect(from.faith).toBe(mother.id);
    expect(standOf(mother, daughter)).toBe('heresy');
    const model = describeFaith(s, daughter);
    expect(model.subtitle).toContain(mother.name);
    expect(describeFaith(s, mother).sections.at(-1)?.rows.some(({ links }) => links?.some(({ id, to: kind }) => kind === 'faith' && id === daughter.id))).toBe(true);
  });
});

describe('the interface', () => {
  it('Revelation makes a prophet of whoever is nearest, a second one breaks with the first', () => {
    const s = flat();
    const c = town(s, 24);
    const { powers, stroke, use, hover, labels } = god(s);
    const { pool } = s.animals;
    const i = plain(s, c, 2);
    [pool.x[i], pool.y[i]] = [c.x + 20, c.y + 14];
    s.animals.hash.rebuild(pool);
    expect(hearerAt(s, c.x + 20, c.y + 14)).toBe(i);
    use('revelation');
    hover(5, 5);
    expect(powers.preview.valid).toBe(false);
    stroke([[pool.x[i], pool.y[i]]]);
    const faith = s.faiths.get(1);
    expect(faith?.prophet).toBe(s.folk.of(s, i).id);
    expect(faith?.why).toBe('revelation');
    expect(labels.length).toBe(1);
    expect(hearerAt(s, c.x + 20, c.y + 14)).toBe(-1);
    const j = plain(s, c, 4);
    s.folk.of(s, j).faith = 1;
    [pool.x[j], pool.y[j]] = [c.x - 20, c.y + 14];
    s.animals.hash.rebuild(pool);
    stroke([[pool.x[j], pool.y[j]]]);
    expect(s.faiths.get(2)?.parent).toBe(1);
    for (let n = s.faiths.living(); n < FAITH.most; n++) s.faiths.arise(s, plain(s, c, 6 + n), 'revelation', null);
    expect(s.faiths.living()).toBe(FAITH.most);
    expect(hearerAt(s, c.x, c.y + 4)).toBe(-1);
    // Every one of them has a name and a sign of its own.
    const roots = s.faiths.all.filter((f): f is Faith => f !== null && f.parent === 0);
    expect(new Set(roots.map(({ sign }) => sign)).size).toBe(roots.length);
    expect(new Set(s.faiths.all.map((f) => f?.name)).size).toBe(FAITH.most + 1);
  });

  it('seals differ, the map shows faithless land grey, and temples say whose they are', () => {
    const s = flat();
    const c = town(s, 24);
    const map = new MindMap(FAITHS);
    map.read(s);
    const grey = ramp('slate').pixels;
    expect([grey[1], grey[2]]).toContain(map.color(c.id, 0, 0));
    expect(FAITHLESS_COLOR).toBe(ramp('slate').hex[2]);
    const before = map.version(s);
    const temple = build(s, c, BUILDING.temple, c.x + 8, c.y - 6);
    const faith = found(s, c, ['word', 'alms', 'plow']);
    expect(map.version(s)).not.toBe(before);
    map.read(s);
    expect([grey[1], grey[2]]).not.toContain(map.color(c.id, 0, 0));
    const row = describeBuilding(s, temple).sections[0].rows.find(({ label }) => label === t('inspect.building.faith'));
    expect(row?.links?.[0].name).toBe(faith.name);
    const seals = SIGNS_OF_FAITH.map((_, sign) => drawSeal(1, sign, false).join());
    expect(new Set(seals).size).toBe(SIGNS_OF_FAITH.length);
    expect(drawSeal(1, 0, true).join()).not.toBe(seals[0]);
    expect(teaches(faith, 'alms')).toBe(true);
  });
});
