import { describe, expect, it } from 'vitest';
import { cityName, givenName, realmName } from '../src/civ/Naming';
import { guardsOf } from '../src/civ/Jobs';
import { crowdOf } from '../src/civ/Treks';
import { creedOf, leanOf, wayOfLife, type Culture } from '../src/culture/Culture';
import { driftOf, yearsLeft } from '../src/culture/Cultures';
import { weighDrift } from '../src/culture/Drift';
import { familiesOf, forge, join, shift } from '../src/culture/Tongues';
import { CULTURE, DRIFT, FIRST_RACE, RACES, RELATION, TICKS_PER_YEAR, VALUES, type ValueKey } from '../src/engine/config';
import type { Sim } from '../src/engine/Sim';
import { en } from '../src/engine/strings/en';
import { t } from '../src/engine/strings';
import { describeCulture } from '../src/inspect/culture';
import { describeCity } from '../src/inspect/city';
import { describePerson } from '../src/inspect/person';
import { weighWar } from '../src/realm/Causes';
import { weighLoyalty } from '../src/realm/Loyalty';
import { opinions, sumOf } from '../src/realm/Opinions';
import { weigh } from '../src/realm/Terms';
import { CULTURES, MindMap } from '../src/render/MindMap';
import type { City } from '../src/civ/City';
import { courts, flat, live, realmOf, run, town } from './worlds';

const cultureOf = (s: Sim, c: City): Culture => {
  const culture = s.cultures.get(c.culture);
  if (!culture) throw new Error('no culture');
  return culture;
};
const care = (culture: Culture, value: ValueKey, n: number): void => {
  culture.values[VALUES.indexOf(value)] = n;
};
/** Everything a culture cares about as much as everybody else. */
const plain = (culture: Culture): void => {
  culture.values.fill(50);
};
const points = (list: ReadonlyArray<{ key: string; points: number }>, key: string): number => list.find((r) => r.key === key)?.points ?? 0;
/** Two towns of one people that began far from each other. */
function cousins(): { s: Sim; a: City; b: City } {
  const s = flat();
  return { s, a: town(s, 30, 60, 100), b: town(s, 30, 190, 100) };
}

describe('languages', () => {
  it('sound different in every family, and always the same within one culture', () => {
    for (let race = 0; race < RACES.length; race++) {
      expect(familiesOf(race)).toBeGreaterThanOrEqual(3);
      const [one, two] = [forge(race, 0, 7), forge(race, 1, 7)];
      expect(one).toEqual(forge(race, 0, 7));
      const common = one.start.filter((word) => two.start.includes(word));
      expect(common.length / one.start.length).toBeLessThan(0.15);
    }
  });
  it('change a few sounds when a culture goes its own way, and stay recognizable', () => {
    for (let race = 0; race < RACES.length; race++) {
      for (let seed = 1; seed < 12; seed++) {
        const mother = forge(race, seed % 3, seed);
        const daughter = shift(mother, seed * 31);
        expect(daughter.shifts.length).toBeGreaterThan(0);
        const kept = mother.start.filter((word) => daughter.tongue.start.includes(word)).length / mother.start.length;
        expect(kept).toBeGreaterThan(0.15);
        const all = (tongue: typeof mother): string => [tongue.start, tongue.place, tongue.town, tongue.male, tongue.female].flat().join(' ');
        expect(all(daughter.tongue)).not.toBe(all(mother));
        for (const word of daughter.tongue.start) expect(word).toMatch(/^[A-ZÄÖÜ][^A-Z]*$/);
      }
    }
  });
  it('never repeat a sound three times where two parts of a name meet', () => {
    expect(join('Fjall', 'lund')).toBe('Fjallund');
    expect(join('Mora', 'anor')).toBe('Moranor');
    expect(join('Oak', 'field')).toBe('Oakfield');
  });
});

describe('cultures', () => {
  it('begin apart and are shared by people who begin close to each other', () => {
    const { s, a, b } = cousins();
    const near = town(s, 10, 90, 100);
    expect(a.culture).not.toBe(b.culture);
    expect(near.culture).toBe(a.culture);
    const [one, two] = [cultureOf(s, a), cultureOf(s, b)];
    expect(one.name).not.toBe(two.name);
    expect(creedOf(one)).not.toEqual(creedOf(two));
    for (const i of a.members) expect(s.folk.of(s, i).culture).toBe(a.culture);
  });
  it('give people, cities and kingdoms names of one sound', () => {
    const { s, a, b } = cousins();
    for (const c of [a, b]) {
      const culture = cultureOf(s, c);
      const { start, female, male, place, town: ends } = culture.tongue;
      for (let seed = 0; seed < 40; seed++) {
        const name = givenName(culture, seed % 2 === 0, seed);
        expect(start.some((word) => name.startsWith(word.slice(0, -1)))).toBe(true);
        expect((seed % 2 === 0 ? female : male).some((word) => name.endsWith(word.slice(1)))).toBe(true);
      }
      expect(place.some((word) => c.name.startsWith(word.slice(0, -1)))).toBe(true);
      expect(ends.some((word) => c.name.endsWith(word.slice(1)))).toBe(true);
      expect(cityName(s, culture, s.cities.list)).not.toBe(c.name);
      expect(realmName(s, culture, c.name, new Set())).toContain(c.name);
    }
  });
  it('are handed down by the parents', () => {
    const { s, a, b } = cousins();
    const [mother, father] = [s.folk.of(s, a.members[0]), s.folk.of(s, b.members[1])];
    const found = new Set<number>();
    let hers = 0;
    for (let seed = 0; seed < 400; seed++) {
      const { id } = s.cultures.raise(s, 0, 60, 100, mother, father, seed);
      found.add(id);
      if (id === a.culture) hers++;
    }
    expect(found).toEqual(new Set([a.culture, b.culture]));
    expect(hers / 400).toBeGreaterThan(CULTURE.mother - 0.1);
    expect(hers / 400).toBeLessThan(CULTURE.mother + 0.1);
  });
});

describe('what a culture cares about', () => {
  it('changes how its cities live', () => {
    const s = flat();
    const c = town(s, 40);
    const culture = cultureOf(s, c);
    const ask = (value: ValueKey, n: number): City => {
      plain(culture);
      care(culture, value, n);
      c.way = wayOfLife(0, culture);
      return c;
    };
    expect(guardsOf(s, ask('martial', 95))).toBeGreaterThan(guardsOf(s, ask('martial', 5)) * 1.8);
    expect(ask('mercantile', 95).way.trading).toBeGreaterThan(ask('mercantile', 5).way.trading * 1.5);
    expect(ask('scholarly', 95).way.wit).toBeGreaterThan(ask('scholarly', 5).way.wit * 1.5);
    expect(crowdOf(ask('expansionist', 95))).toBeLessThan(crowdOf(ask('expansionist', 5)) * 0.7);
    expect(ask('isolationist', 95).way.strangers).toBeGreaterThan(ask('isolationist', 5).way.strangers * 2);
  });
  it('changes what its kingdoms do to each other', () => {
    const { s, a, b, from } = courts(0, 3);
    const culture = cultureOf(s, from);
    plain(culture);
    const [war, trade, opinion, loyalty] = [weighWar(s, a, b), weigh(s, 'trade', a, b, true), opinions(s, a, b), weighLoyalty(s, a, from)].map(sumOf);
    care(culture, 'martial', 100);
    expect(sumOf(weighWar(s, a, b)) - war).toBeCloseTo(9, 3);
    care(culture, 'mercantile', 100);
    expect(sumOf(weigh(s, 'trade', a, b, true)) - trade).toBeCloseTo(14, 3);
    care(culture, 'isolationist', 100);
    expect(points(opinions(s, a, b), 'aloof')).toBeCloseTo(-10, 3);
    expect(sumOf(opinions(s, a, b))).toBeLessThan(opinion);
    care(culture, 'spiritual', 100);
    expect(sumOf(weighLoyalty(s, a, from))).toBeGreaterThan(loyalty + 8);
  });
  it('brings kingdoms of one culture together, and makes a foreign crown a burden', () => {
    const { s, a, b } = cousins();
    const [one, two] = [realmOf(s, a), realmOf(s, b)];
    expect(points(opinions(s, one, two), 'custom')).toBe(CULTURE.other);
    s.cultures.adopt(s, b, cultureOf(s, a));
    expect(points(opinions(s, one, two), 'custom')).toBe(CULTURE.same);
    const near = town(s, 12, 90, 100);
    const realm = realmOf(s, near);
    expect(points(weighLoyalty(s, realm, near), 'custom')).toBe(0);
    s.cultures.adopt(s, near, s.cultures.at(s, 0, 190, 180));
    s.kingdoms.join(s, near, one);
    if (near.culture !== a.culture) expect(points(weighLoyalty(s, one, near), 'custom')).toBe(CULTURE.rule);
  });
});

describe('customs spread', () => {
  it('to people who live among others, children first', () => {
    const { s, a, b } = cousins();
    const [own, foreign] = [cultureOf(s, a), cultureOf(s, b)];
    plain(foreign);
    const guests = a.members.slice(0, 10);
    for (const i of guests) s.folk.of(s, i).culture = foreign.id;
    const left = (): number => a.members.filter((i) => s.folk.of(s, i).culture === foreign.id).length;
    const { x, y } = a;
    for (let n = 0; n < (15 * TICKS_PER_YEAR) / CULTURE.every; n++) s.cultures.tick(s);
    expect(left()).toBeLessThan(8);
    expect(a.culture).toBe(own.id);
    expect([a.x, a.y]).toEqual([x, y]);
  });
  it('and a city turns when newcomers have become the many, but not for one of them', () => {
    const { s, a, b } = cousins();
    const before = a.culture;
    const turned: string[] = [];
    s.events.on('city.culture', ({ data }) => turned.push(String(data?.to)));
    Object.assign(a, { founded: s.tick - TICKS_PER_YEAR });
    for (const i of a.members.slice(0, 16)) s.folk.of(s, i).culture = b.culture;
    s.cultures.tick(s);
    expect(a.culture).toBe(before);
    for (const i of a.members.slice(0, 22)) s.folk.of(s, i).culture = b.culture;
    s.cultures.tick(s);
    run(s, 1);
    expect(a.culture).toBe(b.culture);
    expect(turned).toEqual([cultureOf(s, b).name]);
    // In their first year people only find out who they are, and nobody makes a story of it.
    Object.assign(a, { founded: s.tick });
    for (const i of a.members) s.folk.of(s, i).culture = before;
    s.cultures.tick(s);
    run(s, 1);
    expect([a.culture, turned.length]).toEqual([before, 1]);
  });
});

describe('growing apart', () => {
  /** A second city of the same culture, far away and under a crown of its own. */
  function colony(): { s: Sim; a: City; b: City } {
    const s = flat();
    const a = town(s, 34, 60, 100);
    const b = town(s, 30, 190, 100);
    s.cultures.adopt(s, b, cultureOf(s, a));
    for (const i of b.members) s.folk.of(s, i).culture = a.culture;
    s.cultures.tick(s);
    return { s, a, b };
  }
  it('takes distance and another crown, and every reason is told', () => {
    const { s, a, b } = colony();
    expect(cultureOf(s, a).heart).toBe(a.id);
    const list = driftOf(s, b);
    expect(points(list, 'distance')).toBeCloseTo(DRIFT.distance[2], 1);
    expect(points(list, 'crown')).toBe(DRIFT.crown);
    expect(driftOf(s, a)).toEqual([]);
    expect(yearsLeft(s, b)).toBeGreaterThan(8);
    expect(yearsLeft(s, b)).toBeLessThan(40);
    s.diplomacy.bind(s, realmOf(s, a), realmOf(s, b), RELATION.war);
    expect(points(weighDrift(s, b, a), 'war')).toBe(DRIFT.war);
    s.diplomacy.bind(s, realmOf(s, a), realmOf(s, b), RELATION.trade);
    expect(points(weighDrift(s, b, a), 'trade')).toBe(DRIFT.trade);
  });
  it('does not happen next door under one crown', () => {
    const s = flat();
    const a = town(s, 34, 100, 100);
    const b = town(s, 28, 124, 100);
    s.kingdoms.join(s, b, realmOf(s, a));
    plain(cultureOf(s, a));
    s.cultures.tick(s);
    expect(sumOf(driftOf(s, b))).toBeLessThan(0);
    expect(yearsLeft(s, b)).toBe(Infinity);
  });
  it('ends in a new culture with its own name, sounds and pride', () => {
    const { s, a, b } = colony();
    const mother = cultureOf(s, a);
    mother.broke = -DRIFT.rest * TICKS_PER_YEAR;
    const news: string[] = [];
    s.events.on('culture.born', ({ importance, data }) => news.push(`${importance} ${String(data?.name)} ${String(data?.from)}`));
    b.apart = 99.9;
    for (let n = 0; n < 4; n++) s.cultures.tick(s);
    run(s, 1);
    const daughter = cultureOf(s, b);
    expect(daughter.id).not.toBe(mother.id);
    expect(daughter.parent).toBe(mother.id);
    expect(daughter.place).toBe(b.name);
    expect(daughter.shifts.length).toBeGreaterThan(0);
    expect(news).toEqual([`2 ${daughter.name} ${mother.name}`]);
    expect(b.apart).toBeLessThan(1);
    expect([...daughter.values]).not.toEqual([...mother.values]);
    for (const i of b.members) expect(s.folk.of(s, i).culture).toBe(daughter.id);
    for (const i of a.members) expect(s.folk.of(s, i).culture).toBe(mother.id);
    // The Inspector tells both sides of the story.
    const rows = describeCulture(s, daughter).sections.flatMap((section) => section.rows);
    expect(rows.find(({ label }) => label === t('culture.parent'))?.links?.[0].name).toBe(mother.name);
    expect(rows.find(({ label }) => label === t('culture.speech.shifts'))?.why).toBeTruthy();
    const back = describeCulture(s, mother).sections.flatMap((section) => section.rows);
    expect(back.find(({ label }) => label === t('culture.daughters'))?.links?.[0].id).toBe(daughter.id);
  });
  it('happens on its own in a world that is left alone', () => {
    const s = live('ember', { kind: 'grassland' });
    const a = town(s, 34, 60, 100);
    const b = town(s, 30, 190, 100);
    s.cultures.adopt(s, b, cultureOf(s, a));
    for (const i of b.members) s.folk.of(s, i).culture = a.culture;
    // The look at the customs runs much faster here than the calendar.
    cultureOf(s, a).broke = -DRIFT.rest * TICKS_PER_YEAR;
    let born = 0;
    s.events.on('culture.born', () => born++);
    for (let n = 0; n < (60 * TICKS_PER_YEAR) / CULTURE.every && born === 0; n++) {
      s.cultures.tick(s);
      s.step();
    }
    expect(born).toBe(1);
  });
  it('a culture is lost with the last person who lived by it', () => {
    const { s, a, b } = cousins();
    const lost: string[] = [];
    s.events.on('culture.lost', ({ data }) => lost.push(String(data?.name)));
    const gone = cultureOf(s, b);
    for (const i of b.members) s.folk.of(s, i).culture = a.culture;
    s.cultures.tick(s);
    run(s, 1);
    expect(gone.lost).toBeGreaterThanOrEqual(0);
    expect(lost).toEqual([gone.name]);
    expect(describeCulture(s, gone).sections[0].rows[0].value).toBe(t('culture.count.none'));
  });
});

describe('cultures on screen', () => {
  it('color the land of their cities, with specks for who else lives there', () => {
    const { s, a, b } = cousins();
    s.cultures.tick(s);
    const map = new MindMap(CULTURES);
    map.read(s);
    const shades = (c: City): number => {
      const found = new Map<number, number>();
      for (let y = 0; y < 60; y++) for (let x = 0; x < 60; x++) found.set(map.color(c.id, x, y), (found.get(map.color(c.id, x, y)) ?? 0) + 1);
      return found.size;
    };
    expect(shades(a)).toBe(1);
    expect(map.color(a.id, 0, 0)).not.toBe(map.color(b.id, 0, 0));
    expect(map.color(0, 0, 0)).toBe(0);
    const before = map.version(s);
    for (const i of a.members.slice(0, 9)) s.folk.of(s, i).culture = b.culture;
    s.cultures.tick(s);
    map.read(s);
    expect(shades(a)).toBe(2);
    if (a.members.some((i) => s.folk.of(s, i).culture === a.culture)) expect(map.version(s)).toBeTruthy();
    expect(typeof before).toBe('string');
  });
  it('are told by the Inspector of a city, a person and the culture itself', () => {
    const { s, a, b } = cousins();
    for (const i of a.members.slice(0, 6)) s.folk.of(s, i).culture = b.culture;
    s.cultures.tick(s);
    const culture = cultureOf(s, a);
    const town0 = describeCity(s, a).sections.find(({ label }) => label === t('inspect.culture'));
    expect(town0?.rows[0].links?.[0]).toMatchObject({ id: culture.id, name: culture.name, to: 'culture' });
    expect(town0?.rows.some(({ label }) => label === t('inspect.culture.others'))).toBe(true);
    const own = describePerson(s, a.members[20], false).sections.flatMap(({ rows }) => rows).find(({ label }) => label === t('inspect.culture'));
    expect(own?.links?.[0].name).toBe(culture.name);
    const model = describeCulture(s, culture);
    expect(model.title).toBe(t('culture.name', { name: culture.name }));
    const values = model.sections.find(({ label }) => label === t('culture.values'));
    expect(values?.rows).toHaveLength(VALUES.length);
    expect(values?.rows[0].bar).toBeCloseTo(Math.max(...culture.values) / 100, 3);
    expect(JSON.stringify(model)).not.toMatch(/undefined|NaN|\{[a-z]+\}/);
  });
  it('have words for every reason', () => {
    const drift = ['distance', 'crown', 'war', 'land', 'sea', 'realm', 'trade', 'alone', 'time'];
    for (const key of [...drift.map((k) => `drift.${k}`), ...drift.map((k) => `drift.${k}.why`), 'opinion.custom', 'opinion.aloof', 'war.custom', 'term.custom', 'loyalty.custom', 'loyalty.creed', 'shout.custom', 'shout.creed', 'why.revolt.custom', 'why.revolt.creed']) expect(en).toHaveProperty([key]);
    expect(leanOf(null, 'martial')).toBe(0);
    expect(FIRST_RACE).toBeGreaterThan(0);
  });
});
