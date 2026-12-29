import { blend, mixCustoms } from './Blend';
import { evolve, manner, settleCustoms, shedCustoms, tuneCustoms } from './Customs';
import { CREED, CULTURE, CUSTOMS, DRIFT, HOUSE, LEANS_OF, MANNERS, TICKS_PER_YEAR, VALUES, type ValueKey } from '../engine/config';
import { hash01, hash2 } from '../engine/Rng';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import type { City } from '../civ/City';
import type { Person } from '../folk/Person';
import { because } from '../realm/Because';
import { sumOf } from '../realm/Opinions';
import { lawFor, leanOf, wayOfLife, type Culture } from './Culture';
import { driftApart, followers, pullOf, weighDrift } from './Drift';
import { followHabits, habitsOf } from './Habits';
import { familiesOf, forge, nameOfPeople, shift } from './Tongues';
import { wayOfFaith } from '../faith/Faith';

const PART_OF_YEAR = CULTURE.every / TICKS_PER_YEAR;

/** All cultures: where they come from, who lives by them, and how they mix and grow apart. */
export class Cultures implements System {
  readonly id = 'cultures';
  readonly every = CULTURE.every;
  /** Every culture there has ever been, by number; 0 is never used. */
  readonly all: Array<Culture | null> = [null];
  /** Changes with everything the map shows. */
  version = 0;

  init(): void {
    this.all.length = 1;
    this.version++;
  }

  get(id: number): Culture | null {
    return this.all[id] ?? null;
  }

  /** Cultures of a race that somebody still lives by. */
  living(race: number): number {
    let n = 0;
    for (const culture of this.all) if (culture && culture.race === race && culture.lost < 0) n++;
    return n;
  }

  /** The customs a kingdom is ruled by: those of its capital. */
  of(s: Sim, realm: number): Culture | null {
    const k = s.kingdoms.get(realm);
    return this.get(s.cities.get(k?.capital ?? 0)?.culture ?? 0);
  }

  /** The culture of people of a race who turn up somewhere: that of their kind nearby, or one of their own. */
  at(s: Sim, race: number, x: number, y: number): Culture {
    const near = s.cities.nearest(race, x, y, CULTURE.kin);
    const theirs = this.get(near?.culture ?? 0);
    if (theirs) return theirs;
    let best: Culture | null = null;
    let least = Infinity;
    let roots = 0;
    for (const culture of this.all) {
      if (!culture || culture.race !== race) continue;
      if (culture.parent === 0) roots++;
      const d = Math.hypot(culture.x - x, culture.y - y);
      if (d >= least) continue;
      least = d;
      best = culture;
    }
    return best && (least <= CULTURE.kin || roots >= CULTURE.roots) ? best : this.begin(s, race, roots, x, y);
  }

  /** The customs somebody grows up with: those of mother or father, or of the people around them. */
  raise(s: Sim, race: number, x: number, y: number, mother: Person | null, father: Person | null, seed: number): Culture {
    const [hers, his] = [this.get(mother?.culture ?? 0), this.get(father?.culture ?? 0)];
    return (his && hash01(seed, 5, 88) >= CULTURE.mother ? his : hers) ?? this.at(s, race, x, y);
  }

  /** A culture as old as the world. */
  begin(s: Sim, race: number, before: number, x: number, y: number): Culture {
    const seed = hash2(this.all.length, race, s.world.params.seed.value ^ 0x71c3);
    const families = familiesOf(race);
    // Two cultures of one people come from different families of languages, as long as there are any.
    const first = hash2(race, 3, s.world.params.seed.value ^ 0x71c3) % families;
    const values = Float32Array.from(VALUES, (key, n) => LEANS_OF[race][key] + (hash01(n, seed, 17) * 2 - 1) * CULTURE.sway);
    const dearest = VALUES.map((_, n) => n).sort((a, b) => hash01(a, seed, 23) - hash01(b, seed, 23));
    for (const [k, points] of CULTURE.heart.entries()) values[dearest[k]] += points;
    return this.add(s, seed, { race, tongue: forge(race, (first + before) % families, seed), shifts: [], values, law: lawFor(race, values, seed), parent: 0, second: 0, x, y, place: '', why: '', because: '' });
  }

  private add(s: Sim, seed: number, roots: Pick<Culture, 'race' | 'tongue' | 'shifts' | 'values' | 'law' | 'parent' | 'second' | 'x' | 'y' | 'place' | 'why' | 'because'>): Culture {
    const { tongue, values } = roots;
    for (let n = 0; n < values.length; n++) values[n] = Math.max(4, Math.min(96, values[n]));
    let name = '';
    for (let n = 0; n < 12; n++) {
      name = nameOfPeople(tongue.place[hash2(n, 1, seed) % tongue.place.length], tongue.people[hash2(n, 2, seed) % tongue.people.length]);
      if (!this.all.some((culture) => culture?.name === name)) break;
    }
    const mother = this.get(roots.parent);
    const culture: Culture = {
      ...roots, customs: mother?.customs.slice() ?? new Uint8Array(CUSTOMS.length), since: mother?.since.slice() ?? new Int32Array(CUSTOMS.length).fill(-1), whence: mother?.whence.slice() ?? new Uint16Array(CUSTOMS.length),
      manners: new Float32Array(MANNERS.length).fill(1), id: this.all.length, name, born: s.tick, broke: s.tick, people: 0, cities: 0, heart: 0, lost: -1,
    };
    tuneCustoms(culture);
    this.all.push(culture);
    this.version++;
    return culture;
  }

  /** A city takes up the customs of its people. */
  adopt(s: Sim, c: City, culture: Culture): void {
    c.culture = culture.id;
    c.apart = 0;
    this.refresh(s, c);
    if (culture.place === '' && culture.parent === 0) culture.place = c.name;
  }

  /** How a city lives follows from its customs and its faith. */
  refresh(s: Sim, c: City): void {
    c.way = wayOfFaith(wayOfLife(c.race, this.get(c.culture)), s.faiths.get(c.faith));
  }

  tick(s: Sim): void {
    const towns = this.count(s);
    for (const c of s.cities.list) this.mingle(s, c);
    const yearly = Math.floor(s.tick / this.every) % 3 === 0;
    if (yearly) for (const c of s.cities.list) this.marry(s, c);
    for (const culture of this.all) {
      if (!culture || culture.lost >= 0) continue;
      const cities = towns.get(culture.id) ?? [];
      if (culture.people === 0) {
        this.fade(s, culture);
        continue;
      }
      if (cities.length === 0) continue;
      const ripe = driftApart(s, culture, cities, this.every);
      if (ripe) this.part(s, culture, ripe, cities);
      else if (yearly) {
        followHabits(s, culture, cities, this.every * 3);
        if (culture.since[0] < 0) settleCustoms(s, culture, cities);
        else if (evolve(s, culture, cities, (Math.floor(s.tick / (this.every * 3)) + culture.id) % CUSTOMS.length)) this.version++;
        for (const c of cities) this.refresh(s, c);
      }
    }
  }

  /** Who lives by which customs, city by city. Returns the cities of every culture. */
  private count(s: Sim): Map<number, City[]> {
    const towns = new Map<number, City[]>();
    for (const culture of this.all) if (culture) culture.people = culture.cities = culture.heart = 0;
    const most = new Map<number, number>();
    for (const c of s.cities.list) {
      c.customs.clear();
      for (const i of c.members) {
        const { culture } = s.folk.of(s, i);
        c.customs.set(culture, (c.customs.get(culture) ?? 0) + 1);
      }
      let first = this.get(c.culture);
      for (const [id, n] of c.customs) {
        const culture = this.get(id);
        if (!culture) continue;
        culture.people += n;
        const held = c.customs.get(first?.id ?? 0) ?? 0;
        if (id !== first?.id && (held === 0 || n >= Math.max(held * CULTURE.prevail, held + CULTURE.margin))) first = culture;
      }
      if (!first) continue;
      if (first.id !== c.culture) this.turn(s, c, first);
      first.cities++;
      const list = towns.get(first.id);
      if (list) list.push(c);
      else towns.set(first.id, [c]);
      const n = c.customs.get(first.id) ?? 0;
      if (n <= (most.get(first.id) ?? 0)) continue;
      most.set(first.id, n);
      first.heart = c.id;
    }
    return towns;
  }

  /** Newcomers have become the many: the city lives by other customs now. */
  private turn(s: Sim, c: City, to: Culture): void {
    const from = this.get(c.culture);
    this.adopt(s, c, to);
    this.version++;
    // In their first year people only find out who they are.
    if (!from || s.tick - c.founded < TICKS_PER_YEAR) return;
    s.effects.sound('songs', c.x, c.y, 0.6, 1.12);
    s.events.emit('city.culture', 1, { city: c.id, name: c.name, culture: to.id, from: from.name, fromId: from.id, to: to.name, n: c.customs.get(to.id) ?? 0, all: c.members.length }, c.x, c.y);
  }

  /** People take on what they see around them, children first; and what is told of the capital, of partners and neighbors. */
  private mingle(s: Sim, c: City): void {
    const own = this.get(c.culture);
    if (!own || c.members.length === 0) return;
    const { rng } = s;
    let outside: Culture | null = null;
    let most = 0;
    for (const o of s.cities.list) {
      if (o === c || o.race !== c.race || o.culture === c.culture) continue;
      const pull = pullOf(s, o, c);
      if (pull <= most) continue;
      most = pull;
      outside = this.get(o.culture);
    }
    const drawn = outside ? ((CULTURE.pull * PART_OF_YEAR * most) / (most + c.members.length)) * manner(s, c, 'mix') : 0;
    const stay = CULTURE.adopt * PART_OF_YEAR;
    let changed = false;
    for (const i of c.members) {
      const p = s.folk.of(s, i);
      const young = s.animals.pool.age[i] < 14 ? CULTURE.young : 1;
      const theirs = this.get(p.culture);
      const open = 1 + leanOf(theirs, 'isolationist') * CREED.isolationist.spread;
      if (p.culture !== own.id) {
        if (rng.float() >= stay * young * open) continue;
        p.culture = own.id;
      } else {
        if (!outside || rng.float() >= drawn * young * open) continue;
        p.culture = outside.id;
      }
      changed = true;
    }
    if (changed) this.version++;
  }

  /** A city, and those that feel like it, are no longer what they came from. */
  private part(s: Sim, from: Culture, leader: City, cities: readonly City[]): void {
    const heart = s.cities.get(from.heart);
    const list = followers(s, from, leader, cities);
    const seed = hash2(this.all.length, from.id, s.world.params.seed.value ^ 0x3b9d);
    const reasons = heart ? weighDrift(s, leader, heart).sort((a, b) => b.points - a.points) : [];
    const [why, all] = [reasons[0]?.key ?? 'time', because(reasons)];
    const { tongue, shifts } = shift(from.tongue, seed);
    const habits = habitsOf(s, list);
    // What sets their life apart most becomes what they are proud of.
    const pride = VALUES.reduce<ValueKey>((best, key) => (habits[key] + hash01(VALUES.indexOf(key), seed, 31) * 14 > habits[best] + hash01(VALUES.indexOf(best), seed, 31) * 14 ? key : best), 'martial');
    const values = Float32Array.from(VALUES, (key, n) => from.values[n] + (hash01(n, seed, 29) * 2 - 1) * DRIFT.sway + (key === pride ? DRIFT.push : 0));
    const law = hash01(seed, 7, 59) < HOUSE.reform ? lawFor(from.race, values, seed) : from.law;
    const culture = this.add(s, seed, { race: from.race, tongue, shifts, values, law, parent: from.id, second: 0, x: leader.x, y: leader.y, place: leader.name, why, because: all });
    from.broke = s.tick;
    for (const c of list) {
      for (const i of c.members) {
        const p = s.folk.of(s, i);
        if (p.culture !== from.id) continue;
        p.culture = culture.id;
        culture.people++;
        from.people--;
      }
      this.adopt(s, c, culture);
      c.customs.set(culture.id, c.customs.get(from.id) ?? 0);
      c.customs.delete(from.id);
      from.cities--;
      culture.cities++;
    }
    shedCustoms(s, culture, list);
    culture.heart = leader.id;
    s.effects.sound('songs', leader.x, leader.y);
    for (const c of list) s.effects.burst('insight', c.x, c.y - 1, 1.4, 1.6);
    s.events.emit('culture.born', 2, { culture: culture.id, name: culture.name, from: from.name, fromId: from.id, race: from.race, place: leader.name, placeId: leader.id, cities: list.length, why, because: all }, leader.x, leader.y);
  }

  /** Two peoples have lived side by side for so long that their children are neither. */
  private marry(s: Sim, c: City): void {
    const born = blend(s, c, (this.every * 3) / TICKS_PER_YEAR);
    if (!born) return;
    const { roots, seed, pair: [a, b] } = born;
    const culture = this.add(s, seed, roots);
    mixCustoms(s, culture, a, b, seed);
    tuneCustoms(culture);
    for (const i of c.members) {
      const p = s.folk.of(s, i);
      if (p.culture !== a.id && p.culture !== b.id) continue;
      (p.culture === a.id ? a : b).people--;
      p.culture = culture.id;
      culture.people++;
    }
    this.adopt(s, c, culture);
    c.customs.clear();
    c.customs.set(culture.id, culture.people);
    culture.cities = 1;
    culture.heart = c.id;
    s.effects.sound('songs', c.x, c.y);
    s.effects.burst('insight', c.x, c.y - 1, 1.4, 1.6);
    s.events.emit('culture.mixed', 2, { culture: culture.id, name: culture.name, from: a.name, fromId: a.id, other: b.name, otherId: b.id, race: a.race, place: c.name, placeId: c.id }, c.x, c.y);
  }

  /** Nobody is left who remembers the old songs. Wanderers who have not settled yet still do. */
  private fade(s: Sim, culture: Culture): void {
    for (const p of s.folk.all) if (p && p.died < 0 && p.culture === culture.id) return;
    culture.lost = s.tick;
    this.version++;
    if (culture.place === '') return;
    s.effects.sound('fading', culture.x, culture.y, 1, 0.84);
    s.events.emit('culture.lost', 2, { culture: culture.id, name: culture.name, race: culture.race }, culture.x, culture.y);
  }
}

/** Points per year with which a city grows away from the heart of its culture; 0 for the heart itself. */
export function driftOf(s: Sim, c: City): ReturnType<typeof weighDrift> {
  const heart = s.cities.get(s.cultures.get(c.culture)?.heart ?? 0);
  return heart && heart !== c ? weighDrift(s, c, heart) : [];
}

/** Years until a city breaks with its culture if nothing changes; Infinity = it does not. */
export function yearsLeft(s: Sim, c: City): number {
  const pace = sumOf(driftOf(s, c));
  return pace <= 0.05 ? Infinity : (100 - c.apart) / pace;
}
