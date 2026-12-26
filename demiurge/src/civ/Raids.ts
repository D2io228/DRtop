import { FIRST_RACE, FOODS, GOOD, JOB, RAID, secondsToTicks, SOLDIER, STEP, TICKS_PER_SECOND, TICKS_PER_YEAR, yearsToTicks } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { STATE } from '../sim/Creatures';
import { WALK } from '../sim/Kinds';
import { leave } from '../sim/Shelter';
import { face, stay } from '../sim/Travel';
import { appetite, doorX, doorY, radiusOf, storageFor, store, take, wayOf, type City } from './City';
import { forgive, wrong } from './Grudges';
import { bestTarget, prize, worthOfLoad } from './Plunder';
import { travelTo, WAY, walkTo } from './Walk';
import { honorBody } from '../folk/Deeds';

/** What a band is doing; it goes from one to the next together. */
export const MARCH = { gather: 0, out: 1, loot: 2, home: 3 } as const;
/** What one warrior is doing, kept in `strokes`: with the others, at the door of a store, on the way back. */
export const PART = { band: 0, breach: 1, back: 2 } as const;

/** Warriors of one city on their way to another. */
export interface Raid {
  readonly id: number;
  /** Numbers of both cities, their names, and the kingdom that is attacked. */
  readonly from: number;
  readonly to: number;
  readonly fromName: string;
  readonly toName: string;
  readonly realm: number;
  /** They come for what they are owed, not for whatever they find. */
  readonly debt: boolean;
  readonly band: number;
  /** Handle of the one who carries the banner. */
  readonly leader: number;
  readonly until: number;
  stage: number;
  since: number;
  /** Those who are alive, those of them who can still fight, those who are back home, those not yet on their way back, and the distance of the first and the last one to the goal. */
  people: number;
  fit: number;
  safe: number;
  busy: number;
  front: number;
  last: number;
  /** Where the first one was at the last count. */
  led: number;
  /** Worth of what they have taken. */
  loot: number;
  /** Somebody has laid hands on something. */
  took: boolean;
  beaten: boolean;
  /** They have come within sight of the first houses. */
  met: boolean;
}

const GATHER = secondsToTicks(RAID.gather);
const BREACH = secondsToTicks(RAID.loot);
const ALARM = yearsToTicks(SOLDIER.alarm);
/** Tiles around the plaza in which a band meets before it sets out. */
const MEET = 3.2;
/** Tiles beyond the last houses from which a band is seen. */
const SIGHT = 9;
/** Tiles behind the first one from which somebody is no longer waited for. */
const LOST = 22;

/** Bands of warriors: orcs march for loot, dwarves for what they are owed. */
export class Raids implements System {
  readonly id = 'raids';
  readonly every = 10;
  readonly list: Raid[] = [];
  private readonly byId: Array<Raid | null> = [null];

  init(): void {
    this.list.length = 0;
    this.byId.length = 1;
  }

  get(id: number): Raid | null {
    return this.byId[id] ?? null;
  }

  /** Has this band left its city? */
  marches(id: number): boolean {
    return (this.byId[id]?.stage ?? MARCH.gather) !== MARCH.gather;
  }

  /** The band that is at the gates of a city, or null. */
  under(city: number): Raid | null {
    for (const raid of this.list) if (raid.to === city && raid.stage === MARCH.loot) return raid;
    return null;
  }

  /** The band a city has sent out, or null. */
  of(city: number): Raid | null {
    for (const raid of this.list) if (raid.from === city) return raid;
    return null;
  }

  /** The raider in a city who is nearest to a point, or -1. */
  nearest(s: Sim, city: City, x: number, y: number): number {
    if (!this.under(city.id)) return -1;
    const { pool } = s.animals;
    const reach = (radiusOf(city) + 8) ** 2;
    let best = -1;
    let least = Infinity;
    for (let i = 0; i < pool.count; i++) {
      if (pool.raid[i] === 0 || pool.alive[i] === 0 || pool.state[i] === STATE.dead || this.get(pool.raid[i])?.to !== city.id) continue;
      if ((pool.x[i] - city.x) ** 2 + (pool.y[i] - city.y) ** 2 > reach) continue;
      const d = (pool.x[i] - x) ** 2 + (pool.y[i] - y) ** 2;
      if (d >= least) continue;
      least = d;
      best = i;
    }
    return best;
  }

  /** Counts the bands and leads them from one stage to the next. */
  tick(s: Sim): void {
    if (this.list.length === 0) return;
    const { pool } = s.animals;
    for (const raid of this.list) {
      raid.people = raid.fit = raid.busy = raid.last = 0;
      raid.led = raid.front;
      raid.front = Infinity;
    }
    for (let i = 0; i < pool.count; i++) {
      if (pool.raid[i] === 0 || pool.alive[i] === 0) continue;
      const raid = this.get(pool.raid[i]);
      if (!raid || pool.state[i] === STATE.dead) {
        pool.raid[i] = 0;
        continue;
      }
      raid.people++;
      if (pool.health[i] < RAID.hurt) continue;
      raid.fit++;
      if (pool.strokes[i] !== PART.back) raid.busy++;
      const mark = s.cities.get(raid.stage === MARCH.gather ? raid.from : raid.to);
      if (!mark || pool.strokes[i] !== PART.band) continue;
      const away = Math.hypot(pool.x[i] - mark.x, pool.y[i] - mark.y);
      raid.front = Math.min(raid.front, away);
      // Nobody waits for those who were scattered.
      if (away < raid.led + LOST) raid.last = Math.max(raid.last, away);
      if (raid.stage === MARCH.out && away < radiusOf(mark) + SIGHT) raid.met = true;
    }
    for (let n = this.list.length - 1; n >= 0; n--) this.lead(s, this.list[n], n);
  }

  private lead(s: Sim, raid: Raid, n: number): void {
    const target = s.cities.get(raid.to);
    if (raid.people === 0) {
      if (raid.met && !raid.beaten && raid.safe === 0) this.lose(s, raid, target);
      this.byId[raid.id] = null;
      this.list.splice(n, 1);
      return;
    }
    const waited = s.tick - raid.since;
    if (raid.stage === MARCH.gather && (raid.last < MEET + 1 || waited > GATHER)) this.enter(s, raid, MARCH.out);
    if (raid.stage === MARCH.home) return;
    // Defeat comes first: a band of wounded has nobody left to fight either.
    if (target && raid.stage !== MARCH.gather && raid.fit + raid.safe <= raid.band * (1 - RAID.rout)) return this.lose(s, raid, target);
    if (target && raid.busy > 0 && s.tick <= raid.until) return;
    // Whoever strikes and leaves with empty hands has been driven off.
    if (target && raid.met && !raid.took) this.lose(s, raid, target);
    else this.enter(s, raid, MARCH.home);
  }

  private enter(s: Sim, raid: Raid, stage: number): void {
    raid.stage = stage;
    raid.since = s.tick;
  }

  /** Too many have fallen: the others run. Those who never arrived are not spoken of. */
  private lose(s: Sim, raid: Raid, target: City | null): void {
    this.enter(s, raid, MARCH.home);
    if (!raid.met) return;
    raid.beaten = true;
    const own = s.cities.get(raid.from);
    if (own) s.wars.mark(raid.realm, own.realm, 'battle', 0.4);
    s.events.emit('raid.beaten', 2, { from: raid.fromName, fromId: raid.from, to: raid.toName, toId: raid.to }, target?.x, target?.y);
  }

  /** Would this city send warriors out now, and against whom? */
  consider(s: Sim, c: City): void {
    const { marches } = wayOf(c);
    if (!marches || s.tick < c.nextRaid || s.tick < c.alarm || c.jobs[JOB.soldier] < RAID.band[0] || this.of(c.id)) return;
    const { pool } = s.animals;
    const able: number[] = [];
    for (const i of c.members) if (pool.alive[i] === 1 && pool.job[i] === JOB.soldier && pool.raid[i] === 0 && pool.army[i] === 0 && pool.errand[i] === 0 && pool.boat[i] === 0 && pool.health[i] > 0.8 && pool.hunger[i] < 0.6) able.push(i);
    const n = Math.min(RAID.band[1], Math.floor(able.length * (1 - RAID.stay)));
    if (n < RAID.band[0]) return;
    c.nextRaid = s.tick + yearsToTicks(0.5);
    const target = bestTarget(s, c, n);
    if (target) this.send(s, c, target, able.slice(0, n));
  }

  /** A band takes up arms. */
  send(s: Sim, c: City, target: City, band: readonly number[]): Raid {
    const { pool } = s.animals;
    c.nextRaid = s.tick + yearsToTicks(s.rng.range(RAID.years[0], RAID.years[1]));
    const way = s.routes.between(s, c, target);
    const years = (n: number): number => (way * n) / WALK[FIRST_RACE + c.race] / (TICKS_PER_YEAR / TICKS_PER_SECOND);
    const raid: Raid = {
      id: this.byId.length, from: c.id, to: target.id, fromName: c.name, toName: target.name, realm: target.realm, debt: wayOf(c).marches === 'debt',
      band: band.length, leader: pool.handle(band[0]), until: s.tick + yearsToTicks(RAID.giveUp + years(1.5)), stage: MARCH.gather, since: s.tick, people: band.length, fit: band.length, safe: 0, busy: band.length, front: Infinity, last: Infinity, led: Infinity, loot: 0, took: false, beaten: false, met: false,
    };
    this.byId.push(raid);
    this.list.push(raid);
    for (const i of band) {
      leave(s, i);
      pool.raid[i] = raid.id;
      pool.step[i] = STEP.none;
      pool.strokes[i] = PART.band;
      pool.load[i] = 0;
      pool.tries[i] = 0;
      let need = years(2) * appetite(c.race) * RAID.ration - pool.rations[i];
      for (let g = 0; g < FOODS && need > 0; g++) {
        const got = take(c, g, need);
        pool.rations[i] += got;
        need -= got;
      }
    }
    s.effects.sound('horn', c.x, c.y);
    s.events.emit('raid.sent', 1, { from: c.name, to: target.name, people: band.length }, c.x, c.y);
    return raid;
  }

  /** One thought on the march. */
  march(s: Sim, i: number, home: City | null): void {
    const { pool } = s.animals;
    const raid = this.get(pool.raid[i]);
    if (!raid || !home) {
      pool.raid[i] = 0;
      return;
    }
    pool.state[i] = STATE.wander;
    const target = s.cities.get(raid.to);
    if (!target || raid.stage === MARCH.home || pool.strokes[i] === PART.back || pool.health[i] < RAID.hurt) return this.retreat(s, i, raid, home);
    if (raid.stage === MARCH.gather) {
      const angle = i * 2.4;
      walkTo(s, i, home.x + Math.cos(angle) * MEET * 0.7, home.y + 1 + Math.sin(angle) * MEET * 0.55, 0.6);
      return;
    }
    const away = Math.hypot(pool.x[i] - target.x, pool.y[i] - target.y);
    if (raid.stage === MARCH.out) {
      if (away < radiusOf(target) * 0.75) return this.attack(s, i, raid, target);
      // The first wait for the last: a band arrives together.
      if (away < raid.last - RAID.spread) {
        pool.tries[i] = 0;
        return stay(s, i);
      }
      if (travelTo(s, i, target, target.x, target.y, 2, RAID.haste) === WAY.blocked) pool.strokes[i] = PART.back;
      return;
    }
    this.plunder(s, i, raid, target);
  }

  /** The alarm is raised, and nobody there will forget this day. */
  private attack(s: Sim, i: number, raid: Raid, target: City): void {
    const { pool } = s.animals;
    const own = s.cities.get(raid.from);
    this.enter(s, raid, MARCH.loot);
    target.alarm = s.tick + ALARM;
    if (own) {
      wrong(s, s.kingdoms.get(target.realm), s.kingdoms.get(own.realm), 'raid');
      s.wars.mark(own.realm, target.realm, 'raid');
    }
    s.effects.sound('horn', pool.x[i], pool.y[i], 1, 0.9);
    s.events.emit('raid.struck', 3, { war: s.wars.between(own?.realm ?? 0, target.realm)?.id ?? 0, from: raid.fromName, fromId: raid.from, to: raid.toName, toId: raid.to, people: raid.people }, target.x, target.y);
  }

  private plunder(s: Sim, i: number, raid: Raid, target: City): void {
    const { pool } = s.animals;
    const good = prize(target, raid.debt);
    const from = good < 0 ? null : storageFor(target, good, pool.x[i], pool.y[i]);
    if (good < 0) {
      pool.strokes[i] = PART.back;
      return;
    }
    const x = from ? doorX(s.world, from) : target.x;
    const y = from ? doorY(s.world, from) : target.y + 0.8;
    const way = walkTo(s, i, x, y, 1.1, RAID.haste);
    if (way === WAY.blocked) pool.strokes[i] = PART.back;
    if (way !== WAY.there) {
      if (pool.strokes[i] === PART.breach) pool.strokes[i] = PART.band;
      return;
    }
    pool.state[i] = STATE.work;
    pool.task[i] = JOB.soldier;
    pool.step[i] = STEP.labor;
    face(s, i, x);
    if (pool.strokes[i] !== PART.breach) {
      pool.strokes[i] = PART.breach;
      pool.breathAt[i] = s.tick + BREACH;
    }
    s.effects.burst('chips', x, y - 0.3, 1, 0.6);
    s.effects.sound('chop', x, y, 0.7, s.rng.range(0.7, 0.85));
    if (s.tick < pool.breathAt[i]) return;
    const amount = take(target, good, RAID.bag / (good < FOODS ? 1 : 2));
    pool.carry[i] = good;
    pool.load[i] = amount;
    pool.strokes[i] = PART.back;
    pool.step[i] = STEP.none;
    raid.loot += worthOfLoad(good, amount);
    raid.took ||= amount > 0;
  }

  /** Home, with or without a load. */
  private retreat(s: Sim, i: number, raid: Raid, home: City): void {
    const { pool } = s.animals;
    const to = storageFor(home, pool.load[i] > 0 ? pool.carry[i] : GOOD.wood, pool.x[i], pool.y[i]);
    const way = travelTo(s, i, home, to ? doorX(s.world, to) : home.x, to ? doorY(s.world, to) : home.y + 0.8, 0.9, raid.beaten ? RAID.haste * 1.2 : RAID.haste * 0.9);
    if (way === WAY.going) return;
    if (way === WAY.there && pool.load[i] > 0) {
      store(home, pool.carry[i], pool.load[i]);
      this.welcome(s, raid, home);
    }
    if (way === WAY.there) raid.safe++;
    pool.load[i] = 0;
    pool.raid[i] = 0;
    pool.strokes[i] = 0;
    pool.step[i] = STEP.none;
  }

  /** The first one back with a load brings the news. A debt that has been collected is settled. */
  private welcome(s: Sim, raid: Raid, home: City): void {
    if (raid.loot === 0) return;
    s.events.emit('raid.home', 1, { from: raid.fromName, fromId: raid.from, to: raid.toName, toId: raid.to, worth: Math.round(raid.loot) }, home.x, home.y);
    raid.loot = 0;
    const leader = s.animals.pool.resolve(raid.leader);
    if (leader >= 0 && s.animals.pool.state[leader] !== STATE.dead) honorBody(s, leader, 'raid', raid.toName);
    const realm = s.kingdoms.get(home.realm);
    if (raid.debt && realm) forgive(realm, raid.realm);
  }
}
