import { CITY, LORES, LESSONS, LOYALTY, RANKS } from '../engine/config';
import type { Find } from '../science/Fields';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import type { City } from './City';
import { fade, type Grudge } from './Grudges';
import { realmName } from './Naming';
import { endReign, reign, retire, type Ruler } from '../realm/Rulers';
import type { Reign } from '../realm/Houses';

/** Settlements of one race that belong together. */
export interface Kingdom {
  readonly id: number;
  /** Counted from 0. */
  readonly race: number;
  readonly name: string;
  /** Number of its banner color + 1. */
  readonly color: number;
  readonly founded: number;
  /** Number of the city it is ruled from. */
  capital: number;
  /** What its own coins are called, '' = it has none, and the tick when they were last made worse. */
  coin: string;
  debased: number;
  /** Counted anew with every census. */
  readonly cities: City[];
  people: number;
  /** Tiles of land, from the last survey. */
  tiles: number;
  /** Index into ERAS: the age that enough of its fields have reached; and all it has learned. */
  era: number;
  knowledge: number;
  /** By field: level reached (its cities look at the same list), points on the way, and what its people think about (one on average). */
  readonly ages: Uint8Array;
  readonly fields: Float32Array;
  readonly mindful: Float32Array;
  /** What it has found out or been taught, in order; those who keep it alive in the best years; tick at which something was last forgotten. */
  readonly finds: Find[];
  crest: number;
  lapse: number;
  /** By lesson: what this season has taught so far, and the last year. */
  readonly learned: Float32Array;
  readonly yearly: Float32Array;
  /** Numbers of the kingdoms it has met. */
  readonly met: Set<number>;
  /** What it holds against others, by their number. */
  readonly grudges: Map<number, Grudge>;
  /** By kingdom: what else it remembers of them, in points per kind of deed; and when a question can be asked again. */
  readonly deeds: Map<number, Float32Array>;
  readonly asked: Map<number, number>;
  /** A camp becomes a kingdom in the eyes of the world once it has grown into a village. */
  proclaimed: boolean;
  /** Who rules, or ruled last; and the tick from which an empty throne may be filled, 0 = it is not empty. */
  ruler: Ruler | null;
  /** When the last letters of nobility were given. */
  patent: number;
  /** Everybody who has worn its crown, in order. */
  readonly reigns: Reign[];
  vacant: number;
  /** Tick since which its ruler has kept the peace. */
  calm: number;
  /** How tired its people still are of the last war, 0..100. */
  weary: number;
  /** Years for which it is still torn by discord, and full of a fire a god has lit. */
  discord: number;
  inspired: number;
}

/** All kingdoms. The first city of a people without a crown founds one; its settlers stay loyal. */
export class Kingdoms implements System {
  readonly id = 'kingdoms';
  readonly every = CITY.census;
  /** Living kingdoms, oldest first. */
  readonly list: Kingdom[] = [];
  /** Is anybody angry with somebody? */
  feuds = false;
  /** By number; 0 is never used. */
  private readonly byId: Array<Kingdom | null> = [null];
  /** Every name there has ever been. */
  private readonly names = new Set<string>();

  init(): void {
    this.feuds = false;
    this.list.length = 0;
    this.byId.length = 1;
    this.names.clear();
  }

  tick(s: Sim): void {
    for (const k of this.list) {
      k.cities.length = 0;
      k.people = 0;
    }
    for (const c of s.cities.list) {
      const k = this.byId[c.realm];
      if (!k) continue;
      k.cities.push(c);
      k.people += c.members.length;
    }
    for (let n = this.list.length - 1; n >= 0; n--) {
      const k = this.list[n];
      if (k.cities.length === 0) this.fall(s, k);
      else if (!k.cities.some((c) => c.id === k.capital)) this.reseat(s, k);
      if (!k.proclaimed && k.people >= RANKS[1].people) this.proclaim(s, k);
      if (this.byId[k.id]) reign(s, k);
    }
    let feuds = false;
    for (const k of this.list) if (k.grudges.size > 0 && fade(s, k)) feuds = true;
    this.feuds = feuds;
  }

  get(id: number): Kingdom | null {
    return this.byId[id] ?? null;
  }

  /** Number of a kingdom's color. */
  colorOf(id: number): number {
    return (this.byId[id]?.color ?? 1) - 1;
  }

  isCapital(c: City): boolean {
    return this.byId[c.realm]?.capital === c.id;
  }

  /** A settlement that belongs to nobody, or no longer wants to belong to `from`, becomes the seat of a new kingdom. */
  found(s: Sim, city: City, from: Kingdom | null = null): Kingdom {
    const id = this.byId.length;
    const k: Kingdom = {
      id, race: city.race, name: realmName(s, s.cultures.get(city.culture) ?? s.cultures.at(s, city.race, city.x, city.y), city.name, this.names), color: id, founded: s.tick, capital: city.id, coin: '', debased: -1e9, cities: [city], people: city.members.length, tiles: 0,
      ages: from?.ages.slice() ?? new Uint8Array(LORES.length), fields: from?.fields.slice() ?? new Float32Array(LORES.length), mindful: from?.mindful.slice() ?? new Float32Array(LORES.length).fill(1), finds: from?.finds.slice() ?? [], crest: 0, lapse: s.tick,
      era: from?.era ?? 0, knowledge: from?.knowledge ?? 0, learned: from?.learned.slice() ?? new Float32Array(LESSONS.length), yearly: from?.yearly.slice() ?? new Float32Array(LESSONS.length),
      met: new Set(), grudges: new Map(), deeds: new Map(), asked: new Map(), proclaimed: from !== null, ruler: null, patent: s.tick, reigns: [], vacant: 0, calm: s.tick, weary: from?.weary ?? 0, discord: from?.discord ?? 0, inspired: 0,
    };
    from?.cities.splice(from.cities.indexOf(city), 1);
    this.byId.push(k);
    this.names.add(k.name);
    this.list.push(k);
    this.join(s, city, k);
    if (from) s.science.part(s, k, city);
    if (from) s.states.found(s, k, from);
    if (from) s.territory.touched();
    return k;
  }

  /** A city takes up the banner of a kingdom. */
  join(s: Sim, city: City, k: Kingdom): void {
    city.realm = k.id;
    city.color = k.color;
    city.era = k.era;
    city.ages = k.ages;
    for (const list of [city.buildings, city.walls]) for (const b of list) s.buildings.refit(s.world, b, b.look, k.color);
  }

  /** A city passes from one kingdom to another, with everybody in it. */
  move(s: Sim, city: City, to: Kingdom): void {
    const from = this.byId[city.realm];
    if (from === to) return;
    city.held = 0;
    this.join(s, city, to);
    from?.cities.splice(from.cities.indexOf(city), 1);
    to.cities.push(city);
    s.territory.touched();
  }

  /** The same because a treaty says so: its people remember where they belonged. */
  cede(s: Sim, city: City, to: Kingdom): void {
    const from = this.byId[city.realm];
    if (from === to) return;
    this.move(s, city, to);
    const home = city.before === to.id;
    if (home || !this.get(city.before)) city.before = home ? 0 : (from?.id ?? 0);
    city.taken = home ? 0 : s.tick;
    city.loyalty = home ? LOYALTY.start : Math.min(city.loyalty, LOYALTY.taken);
    s.events.emit('city.ceded', 2, { city: city.id, name: city.name, from: from?.name ?? '', fromId: from?.id ?? 0, to: to.name, toId: to.id }, city.x, city.y);
  }

  private proclaim(s: Sim, k: Kingdom): void {
    const seat = s.cities.get(k.capital);
    k.proclaimed = true;
    s.events.emit('kingdom.founded', 2, { kingdom: k.id, race: k.race, name: k.name, seat: seat?.name ?? '', seatId: k.capital }, seat?.x, seat?.y);
  }

  /** The seat is lost: the largest city takes its place. */
  private reseat(s: Sim, k: Kingdom): void {
    let next = k.cities[0];
    for (const c of k.cities) if (c.members.length > next.members.length) next = c;
    k.capital = next.id;
    s.events.emit('kingdom.capital', 1, { kingdom: k.id, name: k.name, city: next.name, cityId: next.id }, next.x, next.y);
  }

  /** A kingdom is no more. */
  dissolve(s: Sim, k: Kingdom): void {
    retire(s, k);
    endReign(s, k);
    k.ruler = null;
    this.byId[k.id] = null;
    this.list.splice(this.list.indexOf(k), 1);
  }

  /** Its last city is empty, or belongs to somebody else. */
  private fall(s: Sim, k: Kingdom): void {
    this.dissolve(s, k);
    const seat = s.cities.get(k.capital);
    const by = this.get(seat?.realm ?? 0);
    if (k.proclaimed) s.events.emit('kingdom.fallen', 3, { kingdom: k.id, name: k.name, by: by?.name ?? '', byId: by?.id ?? 0 }, seat?.x, seat?.y);
  }
}

/** Color a person wears: that of their city, or of the trek they are on; 0 = undyed. */
export function bannerOf(s: Sim, i: number): number {
  const { pool } = s.animals;
  return pool.city[i] !== 0 ? s.cities.colorOf(pool.city[i]) : pool.trek[i] !== 0 ? s.treks.colorOf(pool.trek[i]) : 0;
}
