import { ARM, ARMY, CITY, FIRST_RACE, FOODS, HOSTS, JOB, secondsToTicks, STEP, THINK_EVERY, TICKS_PER_SEASON, TICKS_PER_SECOND, TICKS_PER_YEAR, yearsToTicks } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { appetite, foodOf, radiusOf, take, type City } from '../civ/City';
import type { Kingdom } from '../civ/Kingdoms';
import { personName } from '../civ/Naming';
import { travelTo, WAY } from '../civ/Walk';
import { dropWork } from '../civ/Work';
import { STATE } from '../sim/Creatures';
import { paceAt } from '../sim/Ground';
import { WALK } from '../sim/Kinds';
import { leave } from '../sim/Shelter';
import { face, go, idle, stay } from '../sim/Travel';
import { camping, carry, lengthOf, placeOf, STAGE, type Army } from './Army';
import { arm, bestLeader, callUp, skillOf, warlord, type Fighter } from './Levy';
import { planOf, type Plan } from './Strategy';

const GATHER = secondsToTicks(ARMY.gather);
const STANDS = yearsToTicks(ARMY.stands);
/** Runs of this system between two looks at who could raise an army. */
const PLANS = 24;
/** Seconds from one thought to the place where the next one finds a marching person. */
const AHEAD = (THINK_EVERY * 1.4) / TICKS_PER_SECOND;
/** Ticks people have to find a place by the fire before they lie down. */
const SETTLE = secondsToTicks(7);
const NIGHT = secondsToTicks(ARMY.night);
/** Tiles from which somebody walks from mark to mark instead of straight to their place. */
const FAR = 26;
/** Tiles from their place at which somebody has arrived. */
const NEAR = 1.2;
const place = { x: 0, y: 0 };

/** Armies: raised for a war, led by a general, on the march behind a banner. */
export class Armies implements System {
  readonly id = 'armies';
  readonly every = 5;
  readonly list: Army[] = [];
  private readonly byId: Array<Army | null> = [null];
  /** Tick from which a kingdom can raise the next army. */
  private readonly rest = new Map<number, number>();

  init(): void {
    this.list.length = 0;
    this.byId.length = 1;
    this.rest.clear();
  }

  get(id: number): Army | null {
    return this.byId[id] ?? null;
  }

  /** The armies of a kingdom. */
  of(kingdom: number): Army[] {
    return this.list.filter((army) => army.kingdom === kingdom);
  }

  /** Have they left their cities? Then they live on what they carry. */
  away(id: number): boolean {
    return (this.byId[id]?.stage ?? STAGE.muster) !== STAGE.muster;
  }

  /** How much somebody wants to follow the banner now. */
  wish(s: Sim, i: number): number {
    const { pool } = s.animals;
    const army = this.get(pool.army[i]);
    if (!army) return 0;
    // Whoever is among the first in the ranks can sleep until the others have come.
    if (army.stage === STAGE.muster && pool.energy[i] < ARMY.rested) {
      placeOf(army, pool.post[i], 0, place);
      if (Math.abs(pool.x[i] - place.x) + Math.abs(pool.y[i] - place.y) < NEAR) return ARMY.camp;
    }
    return army.camps && s.tick - army.since > SETTLE ? ARMY.camp : ARMY.wish;
  }

  tick(s: Sim): void {
    if (this.list.length > 0) {
      this.count(s);
      for (let n = this.list.length - 1; n >= 0; n--) this.lead(s, this.list[n]);
    }
    if (s.wars.list.length > 0 && Math.floor(s.tick / this.every) % PLANS === 0) this.consider(s);
  }

  /** Kingdoms at war raise armies, one each. */
  private consider(s: Sim): void {
    for (const k of s.kingdoms.list) {
      if (s.tick < (this.rest.get(k.id) ?? 0) || this.of(k.id).length > 0) continue;
      const plan = planOf(s, k);
      if (plan) this.raise(s, k, plan);
      // Nobody asks again for a while: looking for ways takes time.
      if (this.of(k.id).length === 0) this.rest.set(k.id, s.tick + TICKS_PER_SEASON);
    }
  }

  /** Calls the people of all cities nearby to arms. Null = too few came. */
  raise(s: Sim, k: Kingdom, { war, base, goal }: Plan): Army | null {
    // Neighbors meet halfway between their houses.
    const stop = Math.min(radiusOf(goal) + ARMY.halt, Math.hypot(goal.x - base.x, goal.y - base.y) * 0.4);
    const way = s.routes.march(s, base.x, base.y, goal, stop);
    if (!way || way.length < 4) return null;
    let band: Fighter[] = [];
    for (const c of k.cities) if (c.held === 0 && s.routes.between(s, c, base) <= ARMY.call) band.push(...callUp(s, c));
    // Those who can shoot walk at the end of the column.
    arm(s, k.race, band);
    band = band.sort((a, b) => (a.arm & ARM.bow) - (b.arm & ARM.bow)).slice(0, ARMY.most);
    if (band.length < ARMY.least) return null;
    const lord = warlord(s, k);
    const seat = s.cities.get(k.capital);
    const first = bestLeader(s, band.map(({ i }) => i));
    band.unshift(lord >= 0 && seat ? { i: lord, city: seat, arm: 0 } : band.splice(first, 1)[0]);
    const { pool } = s.animals;
    const army: Army = {
      id: this.byId.length, kingdom: k.id, name: k.name, color: k.color, race: k.race, war: war.id, base: base.id, baseName: base.name, goal: goal.id, goalName: goal.name,
      general: pool.handle(band[0].i), generalName: personName(s, band[0].i), skill: skillOf(s, band[0].i), stage: STAGE.muster, since: s.tick,
      raised: band.length, people: band.length, ready: 0, fighting: 0, energy: 1, hunger: 0, camps: false, way, along: Math.min(way.length / 4, radiusOf(base) + ARMY.out), speed: 0, files: HOSTS[k.race].files,
      x: base.x, y: base.y, dx: 1, dy: 0,
    };
    this.byId.push(army);
    this.list.push(army);
    carry(army);
    this.supply(s, army, band);
    for (const [n, one] of band.entries()) this.enlist(s, army, one, n + 1);
    s.effects.sound('horn', base.x, base.y);
    s.events.emit('army.raised', 1, { army: army.id, kingdom: k.id, name: k.name, city: base.name, goal: goal.name, people: band.length, general: army.generalName }, base.x, base.y);
    return army;
  }

  private enlist(s: Sim, army: Army, { i, arm: weapons }: Fighter, post: number): void {
    const { pool } = s.animals;
    leave(s, i);
    if ((weapons & ARM.levy) !== 0) {
      dropWork(s, i);
      pool.job[i] = JOB.soldier;
    }
    pool.army[i] = army.id;
    pool.post[i] = post;
    pool.arm[i] = weapons;
    pool.step[i] = STEP.none;
    pool.strokes[i] = pool.tries[i] = 0;
    pool.load[i] = 0;
  }

  /** Bread for the way there, for the time before the walls, and for the way back. */
  private supply(s: Sim, army: Army, band: readonly Fighter[]): void {
    const { pool } = s.animals;
    const years = ((lengthOf(army) * 2 * TICKS_PER_SECOND) / WALK[FIRST_RACE + army.race] / TICKS_PER_YEAR) * ARMY.food + ARMY.stock;
    for (const { i, city } of band) {
      let need = Math.min(years * appetite(city.race) - pool.rations[i], (foodOf(city) * 0.4) / band.length);
      for (let g = 0; g < FOODS && need > 0; g++) {
        const got = take(city, g, need);
        pool.rations[i] += got;
        need -= got;
      }
    }
  }

  /** Who is still there, who is in their place, and how tired are they? */
  private count(s: Sim): void {
    const { pool } = s.animals;
    for (const army of this.list) army.people = army.ready = army.energy = army.hunger = army.fighting = 0;
    for (let i = 0; i < pool.count; i++) {
      if (pool.army[i] === 0 || pool.alive[i] === 0) continue;
      const army = this.get(pool.army[i]);
      if (!army || pool.state[i] === STATE.dead) {
        pool.army[i] = pool.post[i] = pool.arm[i] = 0;
        continue;
      }
      army.people++;
      army.energy += pool.energy[i];
      army.hunger += pool.hunger[i];
      if (pool.state[i] === STATE.fight) army.fighting++;
      if (pool.post[i] === 0) continue;
      placeOf(army, pool.post[i], 0, place);
      const away = Math.abs(pool.x[i] - place.x) + Math.abs(pool.y[i] - place.y);
      // Who is too far behind is not waited for once the army is on its way.
      if (away < ARMY.lag || (away > ARMY.lost && army.stage !== STAGE.muster)) army.ready++;
    }
    for (const army of this.list) {
      army.energy /= Math.max(1, army.people);
      army.hunger /= Math.max(1, army.people);
    }
  }

  private lead(s: Sim, army: Army): void {
    if (army.people === 0) return this.drop(army);
    if (army.stage === STAGE.disband) return;
    this.succession(s, army);
    if (army.stage < STAGE.home && (!s.wars.get(army.war) || !s.cities.get(army.goal) || army.hunger > ARMY.starves)) return this.turnBack(s, army);
    const waited = s.tick - army.since;
    if (army.stage === STAGE.muster) {
      if (army.ready < army.people * ARMY.ready && waited < GATHER) return;
      this.enter(s, army, STAGE.march);
      s.effects.sound('warhorn', army.x, army.y, 0.8, 1.1);
      s.events.emit('army.marches', 2, { army: army.id, kingdom: army.kingdom, name: army.name, city: army.baseName, goal: army.goalName, people: army.people, general: army.generalName }, army.x, army.y);
      return;
    }
    if (army.stage === STAGE.stand) {
      if (waited > STANDS) this.turnBack(s, army);
      return;
    }
    if (this.rests(s, army)) return;
    if (this.advance(s, army)) this.arrive(s, army);
  }

  /** Tired people make a fire and lie down. Returns whether the army stays where it is. */
  private rests(s: Sim, army: Army): boolean {
    // Nobody lies down while swords are drawn.
    if (!army.camps && (army.energy > ARMY.tired || army.fighting > 0)) return false;
    if (army.camps && (army.energy >= ARMY.rested || s.tick - army.since > NIGHT)) {
      army.camps = false;
      return false;
    }
    if (!army.camps) army.since = s.tick;
    army.camps = true;
    army.speed = 0;
    return true;
  }

  /** The banner moves on, unless too many have fallen behind. Returns whether it has arrived. */
  private advance(s: Sim, army: Army): boolean {
    const kind = FIRST_RACE + army.race;
    const ground = paceAt(s.world, s.world.at(army.x, army.y), kind);
    const wish = army.ready < army.people * (1 - ARMY.late) ? 0 : WALK[kind] * HOSTS[army.race].pace * ground;
    army.speed += (wish - army.speed) * 0.4;
    if (army.speed < 0.05) army.speed = 0;
    army.along = Math.min(lengthOf(army), army.along + (army.speed * this.every) / TICKS_PER_SECOND);
    carry(army);
    return army.along >= lengthOf(army);
  }

  private arrive(s: Sim, army: Army): void {
    army.speed = 0;
    if (army.stage === STAGE.march) return this.enter(s, army, STAGE.stand);
    this.enter(s, army, STAGE.disband);
    s.events.emit('army.home', 1, { army: army.id, kingdom: army.kingdom, name: army.name, people: army.people, raised: army.raised }, army.x, army.y);
  }

  private enter(s: Sim, army: Army, stage: number): void {
    army.stage = stage;
    army.since = s.tick;
    army.camps = false;
  }

  /** The same way back, or to the capital if the city it came from is gone. */
  turnBack(s: Sim, army: Army): void {
    const k = s.kingdoms.get(army.kingdom);
    const base = s.cities.get(army.base);
    const to = base && base.realm === army.kingdom && base.held === 0 ? base : k ? s.cities.get(k.capital) : null;
    const way = to ? s.routes.march(s, army.x, army.y, to, radiusOf(to)) : null;
    army.speed = 0;
    if (!way || way.length < 4) return this.enter(s, army, STAGE.disband);
    this.enter(s, army, STAGE.home);
    army.way = way;
    army.along = 0;
    carry(army);
  }

  /** When the general falls, the best of the others takes the banner. */
  private succession(s: Sim, army: Army): void {
    const { pool } = s.animals;
    const i = pool.resolve(army.general);
    if (i >= 0 && pool.army[i] === army.id && pool.post[i] === 1 && pool.state[i] !== STATE.dead) return;
    const band: number[] = [];
    for (let j = 0; j < pool.count; j++) if (pool.army[j] === army.id && pool.alive[j] === 1 && pool.post[j] !== 0) band.push(j);
    // From front to back, as they stand now.
    band.sort((a, b) => pool.post[a] - pool.post[b]);
    if (band.length === 0) return;
    band.unshift(...band.splice(bestLeader(s, band), 1));
    for (const [n, j] of band.entries()) pool.post[j] = n + 1;
    army.general = pool.handle(band[0]);
    army.generalName = personName(s, band[0]);
    army.skill = skillOf(s, band[0]);
  }

  private drop(army: Army): void {
    this.byId[army.id] = null;
    this.list.splice(this.list.indexOf(army), 1);
  }

  /** Back to the plow. */
  dismiss(s: Sim, i: number): void {
    const { pool } = s.animals;
    const army = this.get(pool.army[i]);
    if (army) this.rest.set(army.kingdom, Math.max(this.rest.get(army.kingdom) ?? 0, s.tick + TICKS_PER_SEASON * ARMY.again));
    if ((pool.arm[i] & ARM.levy) !== 0) pool.job[i] = JOB.none;
    pool.army[i] = pool.post[i] = pool.arm[i] = 0;
    pool.tries[i] = 0;
    stay(s, i);
  }

  /** One thought of somebody in an army. */
  follow(s: Sim, i: number, home: City | null): void {
    const { pool } = s.animals;
    const army = this.get(pool.army[i]);
    if (!army || !home || home.realm !== army.kingdom) return this.dismiss(s, i);
    pool.state[i] = STATE.wander;
    if (pool.hunger[i] > ARMY.eats && pool.rations[i] > 0) this.eat(s, i);
    if (pool.health[i] < ARMY.hurt) pool.post[i] = 0;
    if (pool.post[i] === 0 || army.stage === STAGE.disband) return this.goHome(s, i, home);
    if (army.camps) camping(army, pool.post[i], place);
    else placeOf(army, pool.post[i], AHEAD, place);
    const d = Math.hypot(place.x - pool.x[i], place.y - pool.y[i]);
    if (army.speed === 0 && d < (army.camps ? 0.8 : 0.35)) return this.halt(s, i, army);
    if (d > FAR) return this.catchUp(s, i, army);
    const walk = WALK[pool.species[i]];
    const pace = Math.min(walk * ARMY.catchUp, Math.max(walk * 0.3, d / AHEAD / paceAt(s.world, s.world.at(pool.x[i], pool.y[i]), pool.species[i])));
    if (go(s, i, place.x, place.y, army.speed === 0 ? Math.min(walk, pace) : pace, 2 + (d * 2) / pace)) return;
    // The place itself cannot be reached: under a tree, in a pond. The banner can.
    if (idle(s, i)) go(s, i, army.x, army.y, walk, 6);
  }

  /** A bite from the bag, without leaving the ranks. */
  private eat(s: Sim, i: number): void {
    const { pool } = s.animals;
    const meal = Math.min(pool.rations[i], pool.hunger[i] / CITY.meal);
    pool.rations[i] -= meal;
    pool.hunger[i] = Math.max(0, pool.hunger[i] - meal * CITY.meal);
  }

  /** In line, with the eyes ahead. */
  private halt(s: Sim, i: number, army: Army): void {
    const { pool } = s.animals;
    stay(s, i);
    pool.tries[i] = 0;
    face(s, i, army.camps ? army.x : pool.x[i] + army.dx);
  }

  /** From another city to the place of muster, or after the others on the road. */
  private catchUp(s: Sim, i: number, army: Army): void {
    const { pool } = s.animals;
    const mark = s.cities.get(army.stage === STAGE.march ? army.goal : army.base);
    if (!mark) return this.halt(s, i, army);
    if (travelTo(s, i, mark, army.x, army.y, 2, ARMY.catchUp) === WAY.blocked) pool.post[i] = 0;
  }

  private goHome(s: Sim, i: number, home: City): void {
    if (Math.hypot(home.x - s.animals.pool.x[i], home.y - s.animals.pool.y[i]) > radiusOf(home) && travelTo(s, i, home, home.x, home.y + 0.6, 3, 1.1) === WAY.going) return;
    this.dismiss(s, i);
  }
}
