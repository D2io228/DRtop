import type { City } from '../civ/City';
import type { Kingdom } from '../civ/Kingdoms';
import type { Sim } from '../engine/Sim';

/** What outlives a kingdom or a city: the thing itself as it was last, and how great it once was. */
export interface Annal<T> {
  readonly of: T;
  /** Most people ever, the tick of that, and most cities. */
  people: number;
  readonly best: { at: number; cities: number };
  /** Where its heart was last. */
  x: number;
  y: number;
  /** Tick at which it was gone, or -1. */
  gone: number;
}

const annal = <T>(of: T, x: number, y: number, at: number): Annal<T> => ({ of, people: 0, best: { at, cities: 0 }, x, y, gone: -1 });

/** One record for every kingdom and every city there ever was. */
export class Annals {
  readonly realms = new Map<number, Annal<Kingdom>>();
  readonly cities = new Map<number, Annal<City>>();

  clear(): void {
    this.realms.clear();
    this.cities.clear();
  }

  /** Looks at everybody who is still there. */
  look(s: Sim): void {
    for (const c of s.cities.list) {
      let one = this.cities.get(c.id);
      if (!one) this.cities.set(c.id, (one = annal(c, c.x, c.y, s.tick)));
      grow(one, c.members.length, 1, s.tick);
    }
    for (const k of s.kingdoms.list) {
      const seat = s.cities.get(k.capital);
      let one = this.realms.get(k.id);
      if (!one) this.realms.set(k.id, (one = annal(k, 0, 0, s.tick)));
      if (seat) [one.x, one.y] = [seat.x, seat.y];
      grow(one, k.people, k.cities.length, s.tick);
    }
    for (const one of this.cities.values()) if (one.gone < 0 && s.cities.get(one.of.id) !== one.of) one.gone = s.tick;
    for (const one of this.realms.values()) if (one.gone < 0 && s.kingdoms.get(one.of.id) !== one.of) one.gone = s.tick;
  }
}

function grow(one: Annal<unknown>, people: number, cities: number, tick: number): void {
  one.best.cities = Math.max(one.best.cities, cities);
  if (people <= one.people) return;
  one.people = people;
  one.best.at = tick;
}
