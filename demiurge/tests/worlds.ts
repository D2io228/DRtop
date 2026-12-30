import type { City } from '../src/civ/City';
import type { Kingdom } from '../src/civ/Kingdoms';
import { meet } from '../src/civ/Knowledge';
import { FIRST_RACE, BUILDING, CITY, ERA, GOOD, LAWS, TICKS_PER_YEAR, TRAITS, type LawKey, type TraitKey } from '../src/engine/config';
import { parseSeed } from '../src/engine/Seed';
import { Sim } from '../src/engine/Sim';
import type { Person } from '../src/folk/Person';
import { defaultParams } from '../src/engine/WorldFlow';
import { FLAG } from '../src/sim/Creatures';
import { passable } from '../src/sim/Ground';
import type { Building } from '../src/world/Building';
import type { WorldParams } from '../src/world/World';
import { WorldGen } from '../src/world/WorldGen';
import { lift } from '../src/science/Fields';

/** A small living world in which every fault of a system fails the test. */
export function live(seed: string, change: Partial<WorldParams> = {}): Sim {
  const parsed = parseSeed(seed);
  if (!parsed) throw new Error('bad seed');
  const kit = new WorldGen({ ...defaultParams(parsed), size: 256, ...change }).finish();
  const fail = (_: unknown, error: unknown): never => {
    throw error;
  };
  const sim = new Sim(kit, { onFault: fail, onEventError: fail });
  sim.effects.muted = true;
  sim.begin();
  return sim;
}

export const run = (sim: Sim, ticks: number): void => {
  for (let k = 0; k < ticks; k++) sim.step();
};

/** A meadow with room around it, as x and y; no colder than `mean` °C over the year. */
export function meadow(s: Sim, mean = -Infinity, wanted: (x: number, y: number) => boolean = () => true): { x: number; y: number } {
  const { world } = s;
  const { w } = world;
  for (let i = w * 20; i < world.size - w * 20; i++) {
    if (i % w < 20 || i % w > w - 20 || world.temperature[i] < mean) continue;
    let open = true;
    for (let d = -6; d <= 6 && open; d += 3) open = passable(world, i + d, false) && passable(world, i + d * w, false) && world.grass[i + d] > 90;
    if (open && wanted(i % w, Math.floor(i / w))) return { x: (i % w) + 0.5, y: Math.floor(i / w) + 0.5 };
  }
  throw new Error('no meadow');
}

/** Nobody hears a voice on their own: faiths begin only where a test founds one. */
export function hush(s: Sim): Sim {
  Object.assign(s.faiths, { listen: () => undefined });
  return s;
}

/** The sky and the earth do nothing by themselves: whatever happens, a test has called it. */
export function calm(s: Sim): Sim {
  const nothing = (): void => undefined;
  Object.assign(s.weather, { arrive: nothing });
  Object.assign(s.droughts, { chance: nothing });
  Object.assign(s.floods, { melt: nothing });
  Object.assign(s.planet.crust, { tick: nothing });
  Object.assign(s.cyclones, { nature: nothing });
  return s;
}

/** The slow forces rest too: a land that a test has shaped by hand stays as it is. */
export function still(s: Sim): Sim {
  for (const system of [...s.planet.systems, s.planet.pressure]) Object.assign(system, { tick: () => undefined });
  return s;
}

/** One of the slow forces works again in a world where they rest. */
export function wake(system: object): void {
  Reflect.deleteProperty(system, 'tick');
}

/** Flat grassland without trees and animals: the same conditions everywhere. */
export const flat = (seed = 'meadow'): Sim => still(calm(hush(live(seed, { kind: 'grassland' }))));

/** A city with `people` grown inhabitants and full stores. */
export function city(s: Sim, x: number, y: number, people: number, race = 0): City {
  const { pool } = s.animals;
  const c = s.cities.found(s, race, x, y);
  for (let n = 0; n < people; n++) {
    const spot = s.animals.spawn(s, FIRST_RACE + race, x + (n % 7) - 3, y + 3 + Math.floor(n / 7), 0);
    // Nobody can stand in a brook.
    const i = spot < 0 ? s.animals.spawn(s, FIRST_RACE + race, x, y + 3, 0) : spot;
    pool.age[i] = 20;
    pool.flags[i] = n % 2 === 0 ? pool.flags[i] | FLAG.female : pool.flags[i] & ~FLAG.female;
    s.cities.join(s, i, c);
  }
  c.stock[GOOD.grain] = 200;
  c.stock[GOOD.wood] = 60;
  return c;
}

/** A finished building of a city. */
export function build(s: Sim, c: City, type: number, x: number, y: number): Building {
  const b = s.buildings.begin(s, { type, race: c.race, look: 0, color: c.color, x, y, city: c.id });
  s.buildings.finish(s, b);
  c.buildings.push(b);
  return b;
}

/** From now on a town or a kingdom lives in this age, and knows everything that belongs to it. */
export function aged(of: { era: number; readonly ages: Uint8Array }, era: number): void {
  of.era = era;
  of.ages.fill(era);
}

/** A town with a hearth, stores, and nothing to worry about, from the Bronze Age on. */
export function town(s: Sim, people = 20, x = 100, y = 100, race = 0, era: number = ERA.bronze): City {
  const c = city(s, x, y, people, race);
  build(s, c, BUILDING.hearth, x - 1, y - 1);
  build(s, c, BUILDING.store, x - 7, y - 6);
  for (let n = 0; n < Math.ceil(people / 5); n++) build(s, c, BUILDING.house, x - 10 + n * 4, y + 9);
  run(s, 40);
  aged(c, era);
  const realm = s.kingdoms.get(c.realm);
  if (realm) {
    realm.era = era;
    lift(realm.ages, realm.fields, era);
  }
  c.stock[GOOD.grain] = 200;
  c.stock[GOOD.wood] = 80;
  return c;
}

/** From now on the culture of a city hands its crown on by this law. */
export function law(s: Sim, c: City, key: LawKey): void {
  Object.assign(s.cultures.get(c.culture) ?? {}, { law: LAWS.indexOf(key) });
}

/** Somebody is the child of somebody else, and always was. */
export function adopt(s: Sim, parent: number, child: number, age: number): Person {
  const { pool } = s.animals;
  const [p, c] = [s.folk.of(s, parent), s.folk.of(s, child)];
  Object.assign(c, { [p.female ? 'mother' : 'father']: p.id, born: s.tick - age * TICKS_PER_YEAR });
  pool.age[child] = age;
  p.children.push(c.id);
  if (p.house !== 0) {
    c.house = p.house;
    c.branch = p.branch + 1;
    s.houses.get(p.house)?.members.push(c.id);
  }
  return c;
}

/** The kingdom of a city. */
export function realmOf(s: Sim, c: City): Kingdom {
  const k = s.kingdoms.get(c.realm);
  if (!k) throw new Error('no kingdom');
  return k;
}

/** Two towns of two kingdoms that know each other, each with a ruler without any temper. */
export function courts(one: number, two: number, apart = 40, people = 24): { s: Sim; a: Kingdom; b: Kingdom; from: City; to: City } {
  const s = flat();
  const from = town(s, people, 80, 100, one);
  const to = town(s, people, 80 + apart, 100, two);
  run(s, CITY.census * 3);
  const [a, b] = [realmOf(s, from), realmOf(s, to)];
  for (const k of [a, b]) temper(k);
  // Whatever they have begun on their own is forgotten.
  s.animals.pool.errand.fill(0);
  s.envoys.tick(s);
  s.diplomacy.init();
  for (const k of [a, b]) k.asked.clear();
  meet(a, b);
  return { s, a, b, from, to };
}

/** Gives a ruler a character. */
export function temper(k: Kingdom, ...traits: TraitKey[]): void {
  if (!k.ruler) throw new Error('nobody rules');
  k.ruler.traits = traits.map((key) => TRAITS.findIndex((trait) => trait.key === key));
}
