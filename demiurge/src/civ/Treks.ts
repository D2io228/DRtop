import { BUILDING, EXPAND, FIRST_RACE, GOOD, JOB, RACES, SETTLE, SIGNATURE, STEP, yearsToTicks } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { slotOf } from '../folk/Person';
import { FLAG, STATE } from '../sim/Creatures';
import { MATURITY } from '../sim/Kinds';
import { leave } from '../sim/Shelter';
import { foodOf, hungerOf, take, type City } from './City';
import { findSite } from './Settling';
import { worthOf } from '../town/Sites';
import { travelTo, WAY, walkTo } from './Walk';
import { dropWork } from './Work';
import { honorBody } from '../folk/Deeds';
import { wayOf } from './City';
import { boon } from '../science/Fields';

/** People on their way to found a new settlement. */
export interface Trek {
  readonly id: number;
  /** Name and number of the city they come from. */
  readonly from: string;
  readonly home: number;
  readonly realm: number;
  /** The customs they take along. */
  readonly culture: number;
  readonly race: number;
  readonly color: number;
  /** Goal: the middle of the future plaza. */
  x: number;
  y: number;
  /** Goods they carry. */
  food: number;
  wood: number;
  people: number;
  until: number;
  /** They have given up their first goal and look for a place nearby. */
  weary: boolean;
  /** The new city, once the first of them have arrived; refugees know theirs from the beginning. */
  city: number;
  /** They run from an enemy, and look for shelter instead of land. */
  readonly flight: boolean;
}

/** Tiles searched for another spot when the chosen one is taken on arrival. */
const NEARBY = 14;
const LOAD = 8;
/** Time before the end of a trek at which its people stop where they are. */
const WEARY = yearsToTicks(1.5);

/** Crowded cities send out settlers. */
export class Treks implements System {
  readonly id = 'treks';
  readonly every = 20;
  readonly list: Trek[] = [];
  private readonly byId: Array<Trek | null> = [null];

  init(): void {
    this.list.length = 0;
    this.byId.length = 1;
  }

  get(id: number): Trek | null {
    return this.byId[id] ?? null;
  }

  colorOf(id: number): number {
    return this.byId[id]?.color ?? 0;
  }

  /** Forgets treks whose people have arrived, died or given up. */
  tick(s: Sim): void {
    if (this.list.length === 0) return;
    const { pool } = s.animals;
    for (const trek of this.list) trek.people = 0;
    for (let i = 0; i < pool.count; i++) {
      if (pool.trek[i] === 0 || pool.alive[i] === 0 || pool.state[i] === STATE.dead) continue;
      const trek = this.get(pool.trek[i]);
      if (trek && s.tick < trek.until) trek.people++;
      else pool.trek[i] = 0;
    }
    for (let n = this.list.length - 1; n >= 0; n--) {
      if (this.list[n].people > 0) continue;
      this.byId[this.list[n].id] = null;
      this.list.splice(n, 1);
    }
  }

  /** Would this city send people out now, and where to? */
  consider(s: Sim, c: City): void {
    const { key } = RACES[c.race];
    if (c.members.length < crowdOf(c) || s.tick < c.nextTrek || c.stock[GOOD.wood] < EXPAND.wood) return;
    // Nobody leaves with the last bread of those who stay.
    if (foodOf(c) < EXPAND.food + hungerOf(c) * 0.2) return;
    c.nextTrek = s.tick + yearsToTicks(EXPAND.years[key] * 0.25);
    const site = newLand(s, c);
    c.landless = site === null;
    if (!site) return;
    const party = settlers(s, c);
    if (party.length < 4) return;
    c.nextTrek = s.tick + yearsToTicks(EXPAND.years[key] * wayOf(c).rest);
    const trek = this.send(c, party, site.x, site.y, 0, false);
    this.leave(s, c, trek, party);
    s.effects.sound(SIGNATURE[c.race], c.x, c.y, 0.7);
    s.events.emit('trek.sent', 1, { from: c.name, people: party.length }, c.x, c.y);
  }

  /** People who have lost their city run to another one, or anywhere if nobody takes them in. */
  flee(s: Sim, c: City, party: number[], to: City | null): void {
    const site = to ?? newLand(s, c) ?? c;
    this.leave(s, c, this.send(c, party, site.x, site.y, to?.id ?? 0, true), party);
  }

  /** Castaways on a foreign shore make for a city there, or settle where they are, with the planks of their boats. */
  strand(s: Sim, c: City, party: readonly number[], to: City | null, x: number, y: number): void {
    const trek: Trek = {
      id: this.byId.length, from: c.name, home: c.id, realm: c.realm, culture: c.culture, race: c.race, color: c.color, x: to?.x ?? x, y: to?.y ?? y,
      food: party.length, wood: to ? 0 : EXPAND.wood, people: party.length, until: 0, weary: false, city: to?.id ?? 0, flight: to === null,
    };
    this.byId.push(trek);
    this.list.push(trek);
    this.leave(s, c, trek, party);
  }

  private send(c: City, party: readonly number[], x: number, y: number, to: number, flight: boolean): Trek {
    let food = 0;
    for (let g = 0; g < GOOD.wood && food < EXPAND.food; g++) food += take(c, g, EXPAND.food - food);
    const trek: Trek = {
      id: this.byId.length, from: c.name, home: c.id, realm: c.realm, culture: c.culture, race: c.race, color: c.color, x, y,
      food, wood: take(c, GOOD.wood, EXPAND.wood), people: party.length, until: 0, weary: false, city: to, flight,
    };
    this.byId.push(trek);
    this.list.push(trek);
    return trek;
  }

  /** They pack their things. */
  private leave(s: Sim, c: City, trek: Trek, party: readonly number[]): void {
    const { pool } = s.animals;
    trek.until = s.tick + yearsToTicks(EXPAND.giveUp);
    for (const [n, i] of party.entries()) {
      leave(s, i);
      dropWork(s, i);
      pool.city[i] = pool.home[i] = pool.group[i] = 0;
      pool.trek[i] = trek.id;
      pool.tries[i] = 0;
      // What they carry can be seen; the trek keeps the books.
      pool.carry[i] = n % 2 === 0 ? GOOD.grain : GOOD.wood;
      pool.load[i] = LOAD;
      const at = c.members.indexOf(i);
      if (at >= 0) c.members.splice(at, 1);
    }
  }

  /** One thought on the road. Returns false when this person no longer belongs to a trek. */
  walk(s: Sim, i: number): boolean {
    const { pool } = s.animals;
    const trek = this.get(pool.trek[i]);
    if (!trek) {
      pool.trek[i] = 0;
      pool.load[i] = 0;
      return false;
    }
    pool.state[i] = STATE.wander;
    const city = s.cities.get(trek.city);
    if (city && Math.hypot(city.x - pool.x[i], city.y - pool.y[i]) < EXPAND.join) {
      this.arrive(s, i, city);
      return true;
    }
    // After a long march the people want to stay where they are.
    if (!city && !trek.weary && s.tick > trek.until - WEARY) {
      trek.weary = true;
      this.turn(s, i, trek, pool.x[i], pool.y[i], SETTLE.reach);
    }
    const haste = trek.flight ? EXPAND.flight : EXPAND.haste;
    const way = city ? travelTo(s, i, city, city.x, city.y, EXPAND.there, haste) : walkTo(s, i, trek.x, trek.y, EXPAND.there, haste);
    if (way === WAY.blocked) {
      if (city) pool.trek[i] = 0;
      else this.turn(s, i, trek, pool.x[i], pool.y[i], SETTLE.reach);
    }
    if (way !== WAY.there || city) return true;
    this.settle(s, i, trek);
    return true;
  }

  private settle(s: Sim, i: number, trek: Trek): void {
    if (s.cities.tooClose(trek.x, trek.y, SETTLE.apart) || !s.buildings.fits(s.world, BUILDING.hearth, Math.floor(trek.x) - 1, Math.floor(trek.y) - 1)) {
      this.turn(s, i, trek, trek.x, trek.y, NEARBY);
      return;
    }
    const city = s.cities.found(s, trek.race, trek.x, trek.y, trek);
    trek.city = city.id;
    // Everything lies on the plaza until there is a roof for it.
    city.stock[GOOD.grain] += trek.food;
    city.stock[GOOD.wood] += trek.wood;
    honorBody(s, i, 'settler', city.name);
    this.arrive(s, i, city);
  }

  /** Another goal for the whole group, near a point; without one this person leaves it. */
  private turn(s: Sim, i: number, trek: Trek, x: number, y: number, reach: number): void {
    const spot = findSite(s, trek.race, x, y, reach, trek.realm);
    if (!spot) {
      s.animals.pool.trek[i] = 0;
      return;
    }
    trek.x = spot.x + 1;
    trek.y = spot.y + 1;
  }

  private arrive(s: Sim, i: number, city: City): void {
    const { pool } = s.animals;
    pool.trek[i] = 0;
    pool.load[i] = 0;
    pool.step[i] = STEP.none;
    s.cities.join(s, i, city);
  }
}

/** People from which a city feels crowded. */
export const crowdOf = (c: City): number => Math.round(EXPAND.crowd[RACES[c.race].key] * wayOf(c).crowd);

/** Couples with their small children, and as many young people without a family as it takes. */
function settlers(s: Sim, c: City): number[] {
  const { pool } = s.animals;
  const kind = c.race + FIRST_RACE;
  const fit = (i: number): boolean =>
    pool.alive[i] === 1 && pool.city[i] === c.id && pool.age[i] >= MATURITY[kind] && pool.age[i] <= pool.life[i] * EXPAND.oldest && pool.health[i] >= 0.7 && pool.raid[i] === 0 && pool.army[i] === 0 && pool.captive[i] === 0 && pool.errand[i] === 0 && pool.boat[i] === 0 && pool.job[i] !== JOB.ruler;
  const party = new Set<number>();
  const children: number[] = [];
  for (const i of c.members) {
    if (party.size >= EXPAND.party) break;
    const mate = (pool.flags[i] & FLAG.female) !== 0 && fit(i) ? pool.resolve(pool.mate[i]) : -1;
    if (mate < 0 || !fit(mate)) continue;
    party.add(i).add(mate);
    for (const id of s.folk.of(s, i).children) {
      const child = slotOf(s, s.folk.get(id));
      if (child >= 0 && pool.city[child] === c.id && pool.age[child] < MATURITY[kind]) children.push(child);
    }
  }
  for (let sex = 0; sex < 2; sex++) {
    let n = 0;
    for (const i of c.members) {
      if (party.size >= EXPAND.party || n >= EXPAND.party / 2) break;
      if (party.has(i) || !fit(i) || pool.resolve(pool.mate[i]) >= 0 || ((pool.flags[i] & FLAG.female) !== 0 ? 1 : 0) !== sex) continue;
      party.add(i);
      n++;
    }
  }
  return party.size < 4 ? [] : [...party, ...children];
}

/** The best free land around a city, seen from its middle, or null. */
export function newLand(s: Sim, c: City): { x: number; y: number } | null {
  const { world, rng } = s;
  const home = world.landmass[world.at(c.x, c.y)];
  let best: { x: number; y: number } | null = null;
  let most: number = EXPAND.least;
  for (let n = 0; n < EXPAND.tries; n++) {
    const angle = rng.range(0, Math.PI * 2);
    const away = rng.range(EXPAND.from, EXPAND.to * boon(c.ages, 'maps'));
    const x = Math.floor(c.x + Math.cos(angle) * away);
    const y = Math.floor(c.y + Math.sin(angle) * away);
    if (!world.inside(x, y)) continue;
    const i = y * world.w + x;
    if (world.landmass[i] !== home) continue;
    // Foreign land is taken; at the edge of one's own a town may still find room.
    if (world.owner[i] !== 0 && s.cities.get(world.owner[i])?.realm !== c.realm) continue;
    if (s.cities.tooClose(x, y, EXPAND.from) || !s.buildings.fits(world, BUILDING.hearth, x - 1, y - 1)) continue;
    const worth = worthOf(world, c.race, x, y) - away * EXPAND.far;
    if (worth <= most) continue;
    most = worth;
    best = { x, y };
  }
  return best;
}

/** Why a city sends nobody out right now, for the Inspector. */
export function outlook(s: Sim, c: City): 'small' | 'land' | 'rest' | 'soon' {
  if (c.members.length < crowdOf(c)) return 'small';
  if (s.tick < c.nextTrek) return c.landless ? 'land' : 'rest';
  return 'soon';
}
