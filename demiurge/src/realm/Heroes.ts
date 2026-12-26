import { FATES, FIRST_RACE, JOB } from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { City } from '../civ/City';
import { personName } from '../civ/Naming';
import type { Kingdom } from '../civ/Kingdoms';
import type { Cause } from '../sim/Creatures';
import { passable } from '../sim/Ground';

const { hero } = FATES;

/** Slots of all living heroes of a kingdom, the eldest in its service first. */
export function heroesOf(s: Sim, k: Kingdom): number[] {
  const { pool } = s.animals;
  const list: number[] = [];
  for (const handle of s.fates.heroes) {
    const i = pool.resolve(handle);
    if (i >= 0 && s.cities.get(pool.city[i])?.realm === k.id) list.push(i);
  }
  return list;
}

/** The city that a hero would serve who appears at a place; null when nobody lives there, or when it has heroes enough. */
export function patronOf(s: Sim, x: number, y: number): City | null {
  const tile = s.world.at(x, y);
  const city = tile < 0 ? null : s.cities.get(s.world.owner[tile]);
  const k = city && s.kingdoms.get(city.realm);
  return city && k && heroesOf(s, k).length < hero.most ? city : null;
}

/** Somebody the songs will be about appears among the people of a city. Returns the slot, or -1. */
export function summon(s: Sim, city: City, x: number, y: number): number {
  const { pool } = s.animals;
  const [px, py] = passable(s.world, s.world.at(x, y), false) ? [x, y] : [city.x, city.y + 1];
  const i = s.animals.spawn(s, FIRST_RACE + city.race, px, py);
  if (i < 0) return -1;
  pool.hero[i] = 1;
  pool.age[i] = hero.age;
  pool.life[i] = Math.max(pool.life[i], hero.age * 3);
  s.cities.join(s, i, city);
  pool.job[i] = JOB.soldier;
  s.fates.heroes.push(pool.handle(i));
  return i;
}

/** A hero is dead, and everybody shall hear of it. */
export function lament(s: Sim, i: number, cause: Cause): void {
  const { pool } = s.animals;
  const realm = s.kingdoms.get(s.cities.get(pool.city[i])?.realm ?? 0);
  s.effects.sound('knell', pool.x[i], pool.y[i]);
  s.events.emit('hero.fell', 2, { person: pool.who[i], name: personName(s, i), realm: realm?.name ?? '', realmId: realm?.id ?? 0, cause, kills: pool.kills[i] }, pool.x[i], pool.y[i]);
}
