import { describe, expect, it, vi } from 'vitest';
import { BLEND, BUILDING, BUILDINGS, choiceOf, CUSTOM, CUSTOMS, FEAST, FEASTS, GOOD, HABIT, KINDS_OF_FAITH, LEARNING, MANNER, MANY, RACES, RESCUE, STATUTE, TICKS_PER_YEAR, type CustomKey } from '../src/engine/config';
import type { Sim } from '../src/engine/Sim';
import type { City } from '../src/civ/City';
import { fromPeople } from '../src/civ/Knowledge';
import type { Culture } from '../src/culture/Culture';
import { evolve, lifeOf, manner, settleCustoms, tuneCustoms, weighCustom } from '../src/culture/Customs';
import { pairIn } from '../src/culture/Blend';
import { desksOf, studyAt } from '../src/culture/Schools';
import { creedDef, kindFor, reform } from '../src/faith/Kinds';
import { weighSchism } from '../src/faith/Persuasion';
import { describeCity } from '../src/inspect/city';
import { describeCulture } from '../src/inspect/culture';
import { describeFaith } from '../src/inspect/faith';
import { STATE } from '../src/sim/Creatures';
import { fondFood, publicWork, tend } from '../src/town/Amenities';
import { feastDay } from '../src/town/Feasts';
import { enact } from '../src/politics/Laws';
import { sumOf } from '../src/realm/Opinions';
import { drawBuilding } from '../src/render/art/buildings/plans';
import { ramp } from '../src/render/Palette';
import { aged, build, flat, realmOf, run, town } from './worlds';

const NONE = new Map<number, number>();
const cultureOf = (s: Sim, c: City): Culture => {
  const culture = s.cultures.get(c.culture);
  if (!culture) throw new Error('no culture');
  return culture;
};
const at = (topic: CustomKey, key: string): number => MANY[CUSTOM[topic]].findIndex((choice) => choice.key === key);
const live = (culture: Culture, topic: CustomKey, key: string): void => {
  culture.customs[CUSTOM[topic]] = at(topic, key);
  tuneCustoms(culture);
};

/** A town that looks at itself for the first time. */
function settled(people = 24, era = 3): { s: Sim; c: City; own: Culture } {
  const s = flat();
  const c = town(s, people, 100, 100, 0, era);
  run(s, 60);
  const own = cultureOf(s, c);
  if (own.since[0] < 0) settleCustoms(s, own, [c]);
  return { s, c, own };
}

describe('customs', () => {
  it('follow the land and the work of a people', () => {
    const { s, c, own } = settled();
    const life = lifeOf(s, [c]);
    expect(life.dry + life.cold + life.wet).toBeLessThan(0.05);
    const house = (key: string, change: object): number => sumOf(weighCustom(s, own, { ...life, ...change }, NONE, CUSTOM.house, at('house', key)));
    expect(house('turf', { cold: 1 })).toBeGreaterThan(house('wood', { cold: 1 }));
    expect(house('clay', { dry: 1 })).toBeGreaterThan(house('wood', { dry: 1 }));
    expect(house('reed', { wet: 1, harbor: 1 })).toBeGreaterThan(house('stone', { wet: 1, harbor: 1 }));
    // Everybody has a reason for every choice there is.
    for (const [topic, choices] of MANY.entries()) for (const choice of choices) expect(Object.keys(choice.from ?? {}).length + Object.keys(choice.suits ?? {}).length, `${CUSTOMS[topic].key} ${choice.key}`).toBeGreaterThan(0);
  });

  it('change when there is no reason left for the old ones, and are learned from others', () => {
    const { s, c, own } = settled();
    const heard = vi.fn();
    s.events.on('culture.custom', ({ data }) => heard(data));
    live(own, 'dish', 'fish');
    s.rng.chance = () => true;
    // Nobody fishes on the plain: sooner or later they eat what they grow.
    c.jobs.fill(0);
    c.jobs[1] = c.hands;
    let changed = false;
    for (let n = 0; n < 4 && !changed; n++) changed = evolve(s, own, [c], CUSTOM.dish);
    expect(changed).toBe(true);
    expect(own.customs[CUSTOM.dish]).not.toBe(at('dish', 'fish'));
    s.events.flush();
    expect(heard).toHaveBeenCalledWith(expect.objectContaining({ custom: 'dish', was: 'fish', name: own.name }));
    // Many who live in the same town and do it in another way are a reason, too.
    const other = s.cultures.all.find((one): one is Culture => one !== null && one !== own) ?? s.cultures.begin(s, 0, 1, 5, 5);
    live(other, 'burial', 'fire');
    const without = sumOf(weighCustom(s, own, lifeOf(s, [c]), NONE, CUSTOM.burial, at('burial', 'fire')));
    expect(sumOf(weighCustom(s, own, lifeOf(s, [c]), new Map([[other.id, 20]]), CUSTOM.burial, at('burial', 'fire')))).toBeCloseTo(without + 20);
  });

  it('change what people do', () => {
    const { s, c, own } = settled();
    for (const key of ['judges', 'gold', 'blood']) {
      live(own, 'wrongs', key);
      const { does } = MANY[CUSTOM.wrongs][at('wrongs', key)];
      expect(manner(s, c, 'feud')).toBeCloseTo(does?.feud ?? 1);
    }
    live(own, 'dish', 'meat');
    c.stock[GOOD.meat] = 0;
    expect(fondFood(s, c)).toBe(false);
    tend(s, c);
    const plain = c.joy;
    c.stock[GOOD.meat] = c.members.length;
    tend(s, c);
    expect(c.joy - plain).toBeCloseTo(HABIT.dish * own.manners[MANNER.cheer], 4);
    const card = describeCulture(s, own).sections.find(({ label }) => label === 'How they live');
    expect(card?.rows).toHaveLength(CUSTOMS.length);
  });

  it('show in what houses are made of', () => {
    const { s, c, own } = settled();
    live(own, 'house', 'turf');
    const house = build(s, c, BUILDING.house, 70, 80);
    expect(house.make).toBe(at('house', 'turf'));
    expect(build(s, c, BUILDING.farm, 76, 80).make).toBe(0);
    const pictures = CUSTOMS[0].choices.map((_, make) => [...drawBuilding(BUILDING.house, 0, 1, 0, ramp('linen'), undefined, make).pixels].join());
    expect(new Set(pictures).size).toBe(pictures.length);
  });
});

describe('two peoples in one town', () => {
  it('become a third in the end, and keep something of both', () => {
    const { s, c, own } = settled(40);
    const other = s.cultures.begin(s, 0, 1, 5, 5);
    settleCustoms(s, other, [c]);
    for (let n = 0; n < CUSTOMS.length; n++) other.customs[n] = (own.customs[n] + 1) % MANY[n].length;
    for (const [n, i] of c.members.entries()) if (n % 5 < 2) s.folk.of(s, i).culture = other.id;
    c.customs.clear();
    c.customs.set(own.id, 24).set(other.id, 16);
    expect(pairIn(s, c)).toEqual([own, other]);
    c.blend = BLEND.years;
    const heard = vi.fn();
    s.events.on('culture.mixed', ({ data }) => heard(data));
    for (let n = 0; n < 6 && heard.mock.calls.length === 0; n++) {
      run(s, s.cultures.every);
      s.events.flush();
    }
    expect(heard).toHaveBeenCalledOnce();
    const born = cultureOf(s, c);
    expect([born.parent, born.second]).toEqual([own.id, other.id]);
    for (let n = 0; n < CUSTOMS.length; n++) expect([own.customs[n], other.customs[n]]).toContain(born.customs[n]);
    expect(c.members.filter((i) => s.folk.of(s, i).culture === born.id).length).toBeGreaterThan(c.members.length * 0.9);
  });
});

describe('feasts', () => {
  it('come once a year, and only with full barns', () => {
    const { s, c, own } = settled();
    live(own, 'feast', 'games');
    expect(feastDay(s, c)).toBe(FEAST.days.games);
    c.stock[GOOD.grain] = 400;
    c.alarm = 0;
    s.tick = Math.ceil(s.tick / TICKS_PER_YEAR) * TICKS_PER_YEAR + FEAST.days.games;
    const food = c.stock[GOOD.grain];
    s.feasts.tick(s);
    expect(FEASTS[c.feast]).toBe('games');
    expect(c.stock[GOOD.grain]).toBeLessThan(food);
    expect(c.members.every((i) => s.animals.pool.lonely[i] < 0.5)).toBe(true);
    s.tick += FEAST.lasts;
    s.feasts.tick(s);
    expect(c.feast).toBe(-1);
    s.tick += TICKS_PER_YEAR - FEAST.lasts;
    c.stock.fill(0);
    s.feasts.tick(s);
    expect(c.feast).toBe(-1);
    expect(c.feasts).toBe(1);
  });
});

describe('learning', () => {
  it('needs a school, a teacher and a law', () => {
    const { s, c } = settled(40, 4);
    const st = s.states.of(c.realm);
    if (!st) throw new Error('no state');
    expect(desksOf(s, c)).toBe(0);
    const school = build(s, c, BUILDING.school, 70, 80);
    expect(desksOf(s, c)).toBe(0);
    school.people = 2;
    expect(desksOf(s, c)).toBe(2 * LEARNING.desks);
    const temple = build(s, c, BUILDING.temple, 60, 80);
    temple.people = 1;
    enact(s, st, STATUTE.schooling, choiceOf('schooling', 'religious'));
    expect(desksOf(s, c)).toBe(2 * LEARNING.desks + LEARNING.temple);
    const { pool } = s.animals;
    const kids = c.members.slice(0, 12);
    for (const i of kids) {
      pool.age[i] = 8;
      s.folk.of(s, i).letters = false;
    }
    for (let n = 0; n < (2 * TICKS_PER_YEAR) / LEARNING.every; n++) s.schools.tick(s);
    expect(kids.filter((i) => s.folk.of(s, i).letters).length).toBeGreaterThan(3);
    // Whoever reads learns faster, and books help those who think.
    const k = realmOf(s, c);
    aged(k, 4);
    c.letters = 0;
    const slow = fromPeople(k);
    c.letters = 1;
    expect(fromPeople(k) / slow).toBeCloseTo((LEARNING.wit[0] + LEARNING.wit[1]) / LEARNING.wit[0]);
    const alone = studyAt(c, BUILDING.academy);
    build(s, c, BUILDING.library, 50, 80);
    expect(studyAt(c, BUILDING.academy) / alone).toBeCloseTo(1 + LEARNING.library);
    expect(describeCity(s, c).sections.flatMap(({ rows }) => rows).some(({ label }) => label === 'Can read')).toBe(true);
  });

  it('houses of books and of prayer are built when there is a reason', () => {
    const { s, c } = settled(130, 8);
    const count = (): Uint16Array => {
      const list = new Uint16Array(BUILDINGS.length);
      for (const b of c.buildings) list[b.type]++;
      return list;
    };
    const counts = count();
    const { school, library, press, academy, university } = BUILDING;
    for (const key of ['well', 'tavern', 'granary', 'shop', 'warehouse', 'bath', 'hospital', 'sewer', 'theatre', 'aqueduct', 'court', 'treasury'] as const) counts[BUILDING[key]] = 99;
    const st = s.states.of(c.realm);
    if (!st) throw new Error('no state');
    enact(s, st, STATUTE.schooling, choiceOf('schooling', 'town'));
    const order: number[] = [];
    c.letters = 0.5;
    for (let type = publicWork(s, c, counts); [school, library, press, academy, university].includes(type); type = publicWork(s, c, counts)) {
      if (order.at(-1) !== type) order.push(type);
      counts[type]++;
    }
    expect(order).toEqual([school, library, press, academy, university]);
  });
});

describe('faiths', () => {
  it('pray to what the land and the age make people think of', () => {
    const { s, c, own } = settled();
    const kinds = new Set<number>();
    for (let seed = 0; seed < 60; seed++) kinds.add(kindFor(s, c, null, seed * 7919));
    // Nobody thinks of a single god, or of none, in the age of the first towns; and nobody makes up a savior.
    for (const key of ['one', 'wisdom', 'savior'] as const) expect(kinds.has(KINDS_OF_FAITH.indexOf(key))).toBe(false);
    expect(kinds.size).toBeGreaterThan(1);
    const faith = s.faiths.arise(s, c.members[0], 'voice', null);
    expect(faith.reformed).toBe(-1);
    faith.tenets = [0, 1, 2];
    const turned = reform(s, faith, s.folk.of(s, c.members[1]));
    if (turned) {
      expect(faith.tenets).toHaveLength(3);
      expect(faith.tenets).toContain(turned[1]);
      expect(faith.tenets).not.toContain(turned[0]);
    }
    const many = { ...faith, kind: KINDS_OF_FAITH.indexOf('many') };
    const one = { ...faith, kind: KINDS_OF_FAITH.indexOf('one') };
    expect(sumOf(weighSchism(s, one, c)) - sumOf(weighSchism(s, many, c))).toBeCloseTo(creedDef(one).schism - creedDef(many).schism);
    expect(describeFaith(s, faith).sections[1].rows[0].label).toBe('They pray to');
    expect(own.lost).toBe(-1);
  });

  it('a town that is saved three times begins to pray to whoever it was', () => {
    const { s, c } = settled(30);
    const heard = vi.fn();
    s.events.on('city.rescued', ({ data }) => heard(data));
    for (let n = 1; n <= RESCUE.cult; n++) {
      c.famine = true;
      // Something else, somewhere else, does not count; nor does help that comes to nothing.
      s.rescues.felt(s, 'meteor', c.x, c.y, 2);
      s.rescues.felt(s, 'gift', c.x + 90, c.y, 2);
      s.rescues.tick(s);
      s.rescues.felt(s, 'gift', c.x + 3, c.y, 2);
      s.rescues.tick(s);
      expect(s.rescues.of(c.id)).toHaveLength(n - 1);
      c.famine = false;
      s.rescues.tick(s);
      expect(s.rescues.of(c.id)).toHaveLength(n);
      s.tick += RESCUE.rest;
    }
    s.events.flush();
    expect(heard).toHaveBeenCalledTimes(RESCUE.cult);
    const cult = s.faiths.all.find((faith) => faith && KINDS_OF_FAITH[faith.kind] === 'savior');
    expect(cult?.city).toBe(c.id);
    expect(c.creeds.get(cult?.id ?? 0)).toBeGreaterThan(c.members.length / 2);
    expect(c.rescueDay).toBeGreaterThanOrEqual(0);
    // The day comes back every year.
    c.stock[GOOD.grain] = 400;
    c.alarm = 0;
    s.tick = Math.ceil(s.tick / TICKS_PER_YEAR) * TICKS_PER_YEAR + c.rescueDay;
    s.feasts.tick(s);
    expect(FEASTS[c.feast]).toBe('rescue');
    expect(s.animals.pool.state[c.members[0]]).not.toBe(STATE.dead);
  });

  it('help that comes too late, or to a town that fell, is not remembered', () => {
    const { s, c } = settled(30);
    c.famine = true;
    s.rescues.felt(s, 'gift', c.x, c.y, 2);
    s.tick += RESCUE.within + 1;
    c.famine = false;
    s.rescues.tick(s);
    expect(s.rescues.of(c.id)).toHaveLength(0);
  });
});

describe('new buildings', () => {
  it('are drawn for every people', () => {
    for (const key of ['school', 'library', 'academy', 'university', 'shrine', 'monastery', 'cathedral'] as const) {
      const pictures = RACES.map((_, race) => [...drawBuilding(BUILDING[key], race, 1, 0, ramp('linen')).pixels].join());
      expect(new Set(pictures).size, key).toBe(RACES.length);
    }
  });
});
