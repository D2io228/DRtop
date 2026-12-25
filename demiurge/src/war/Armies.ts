import { ARM, ARMY, BATTLE, CITY, FIRST_RACE, HOSTS, JOB, MIND, secondsToTicks, THINK_EVERY, TICKS_PER_SEASON, TICKS_PER_SECOND, yearsToTicks } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { radiusOf, type City } from '../civ/City';
import type { Kingdom } from '../civ/Kingdoms';
import { personName } from '../civ/Naming';
import { travelTo, WAY } from '../civ/Walk';
import { FLAG, NONE, STATE } from '../sim/Creatures';
import { paceAt } from '../sim/Ground';
import { RUN, WALK } from '../sim/Kinds';
import { face, go, goToward, idle, stay } from '../sim/Travel';
import { camping, carry, lengthOf, placeOf, STAGE, stationOf, type Army } from './Army';
import type { Battle } from './Battles';
import { bestLeader, skillOf } from './Levy';
import { muster } from './Muster';
import { planOf, type Plan } from './Strategy';

const GATHER = secondsToTicks(ARMY.gather);
const STANDS = yearsToTicks(ARMY.stands);
/** Runs of this system between two looks at who could raise an army. */
const PLANS = 24;
/** Seconds from one thought to the place where the next one finds a marching person. */
const AHEAD = (THINK_EVERY * 1.4) / TICKS_PER_SECOND;
/** Ticks people have to find a place by the fire before they lie down. */
const SETTLE = secondsToTicks(7);
const SHOCK = secondsToTicks(BATTLE.shock);
const FLEES = secondsToTicks(BATTLE.flees);
/** Tiles around the banner that count for the middle of an army. */
const CROWD = 24;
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

  /** Neither fighting as one nor running: then everybody defends themselves. */
  marching(id: number): boolean {
    const army = this.byId[id];
    return !!army && army.battle === 0 && army.stage !== STAGE.rout;
  }

  /** How much somebody wants to follow the banner now. */
  wish(s: Sim, i: number): number {
    const { pool } = s.animals;
    const army = this.get(pool.army[i]);
    if (!army) return 0;
    if (army.battle !== 0 || army.stage === STAGE.rout) return BATTLE.wish;
    // Whoever is among the first in the ranks can sleep until the others have come.
    if (army.stage === STAGE.muster && pool.energy[i] < ARMY.rested) {
      placeOf(army, pool.post[i], 0, place);
      if (Math.abs(pool.x[i] - place.x) + Math.abs(pool.y[i] - place.y) < NEAR) return ARMY.camp;
    }
    return army.camps && s.tick - army.campedAt > SETTLE ? ARMY.camp : ARMY.wish;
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

  /** Null = too few came, or there is no way. */
  raise(s: Sim, k: Kingdom, plan: Plan): Army | null {
    const army = muster(s, this.byId.length, k, plan);
    if (!army) return null;
    this.byId.push(army);
    this.list.push(army);
    const { x, y } = plan.base;
    s.effects.sound('horn', x, y);
    s.events.emit('army.raised', 1, { army: army.id, kingdom: k.id, name: k.name, city: plan.base.name, goal: army.goalName, people: army.people, general: army.generalName }, x, y);
    return army;
  }

  /** Who is still there, who is in their place, and how tired are they? */
  private count(s: Sim): void {
    const { pool } = s.animals;
    for (const army of this.list) army.people = army.ready = army.energy = army.hunger = army.fighting = army.midX = army.midY = 0;
    for (let i = 0; i < pool.count; i++) {
      if (pool.army[i] === 0 || pool.alive[i] === 0) continue;
      const army = this.get(pool.army[i]);
      if (!army || pool.state[i] === STATE.dead) {
        pool.army[i] = pool.post[i] = pool.arm[i] = 0;
        continue;
      }
      // Whoever goes home alone is no longer counted on.
      if (pool.post[i] === 0 && army.stage !== STAGE.disband) continue;
      army.people++;
      army.energy += pool.energy[i];
      army.hunger += pool.hunger[i];
      if (pool.state[i] === STATE.fight) army.fighting++;
      const near = Math.abs(pool.x[i] - army.x) + Math.abs(pool.y[i] - army.y) < CROWD;
      army.midX += near ? pool.x[i] : army.x;
      army.midY += near ? pool.y[i] : army.y;
      stationOf(army, pool.post[i], 0, place);
      const away = Math.abs(pool.x[i] - place.x) + Math.abs(pool.y[i] - place.y);
      // Who is too far behind is not waited for once the army is on its way.
      if (away < ARMY.lag || (away > ARMY.lost && army.stage !== STAGE.muster)) army.ready++;
    }
    for (const army of this.list) {
      army.energy /= Math.max(1, army.people);
      army.hunger /= Math.max(1, army.people);
      army.midX /= Math.max(1, army.people);
      army.midY /= Math.max(1, army.people);
    }
  }

  private lead(s: Sim, army: Army): void {
    if (army.people === 0) return this.drop(army);
    if (army.stage === STAGE.disband) return;
    const waited = s.tick - army.since;
    if (army.stage === STAGE.rout) {
      army.x = army.midX;
      army.y = army.midY;
      if (waited > FLEES) this.turnBack(s, army);
      return;
    }
    this.succession(s, army);
    if (army.battle !== 0) return;
    if (army.stage < STAGE.home && this.pointless(s, army)) return this.turnBack(s, army);
    if (army.stage === STAGE.muster) {
      if (army.ready < army.people * ARMY.ready && waited < GATHER) return;
      this.enter(s, army, STAGE.march);
      s.effects.sound('warhorn', army.x, army.y, 0.8, 1.1);
      s.events.emit('army.marches', 2, { army: army.id, kingdom: army.kingdom, name: army.name, city: army.baseName, goal: army.goalName, people: army.people, general: army.generalName }, army.x, army.y);
      return;
    }
    if (army.stage === STAGE.stand) {
      if (waited > STANDS) this.turnBack(s, army);
      else this.rests(s, army);
      return;
    }
    if (this.rests(s, army)) return;
    if (this.advance(s, army)) this.arrive(s, army);
  }

  /** Is there nothing left to march for? */
  private pointless(s: Sim, army: Army): boolean {
    if (!s.wars.get(army.war) || !s.cities.get(army.goal) || army.hunger > ARMY.starves) return true;
    return army.foe !== 0 && (this.get(army.foe)?.stage ?? STAGE.home) >= STAGE.home;
  }

  /** Tired people make a fire and lie down. Returns whether the army stays where it is. */
  private rests(s: Sim, army: Army): boolean {
    // Nobody lies down while swords are drawn.
    if (!army.camps && (army.energy > ARMY.tired || army.fighting > 0)) return false;
    if (army.camps && (army.energy >= ARMY.rested || s.tick - army.campedAt > NIGHT)) {
      army.camps = false;
      return false;
    }
    if (!army.camps) army.campedAt = s.tick;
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
    if (army.battle !== 0) {
      army.shaken = s.tick + SHOCK;
      s.events.emit('general.fell', 2, { army: army.id, kingdom: army.kingdom, name: army.name, general: army.generalName, next: personName(s, band[0]) }, army.x, army.y);
    }
    army.general = pool.handle(band[0]);
    army.generalName = personName(s, band[0]);
    army.skill = skillOf(s, band[0]);
  }

  /** Closes the gaps before a battle: blades in front, bows behind. */
  close(s: Sim, army: Army): void {
    const { pool } = s.animals;
    const band: number[] = [];
    for (let i = 0; i < pool.count; i++) if (pool.army[i] === army.id && pool.alive[i] === 1 && pool.post[i] > 1) band.push(i);
    band.sort((a, b) => (pool.arm[a] & ARM.bow) - (pool.arm[b] & ARM.bow) || pool.post[a] - pool.post[b]);
    for (const [n, i] of band.entries()) pool.post[i] = n + 2;
    army.wide = Math.max(3, Math.min(BATTLE.widest, Math.ceil(Math.sqrt(band.length * BATTLE.broad))));
  }

  /** Everybody runs, away from the battle and toward home. Some never come back under this banner. */
  scatter(s: Sim, army: Army, battle: Battle): void {
    const { rng } = s;
    const { pool } = s.animals;
    const base = s.cities.get(army.base);
    let [dx, dy] = [army.midX - battle.x, army.midY - battle.y];
    const d = Math.max(0.5, Math.hypot(dx, dy));
    const home = base ? Math.max(1, Math.hypot(base.x - army.midX, base.y - army.midY)) : 1;
    dx = dx / d + (base ? (base.x - army.midX) / home : 0) * 0.8;
    dy = dy / d + (base ? (base.y - army.midY) / home : 0) * 0.8;
    const length = Math.max(0.1, Math.hypot(dx, dy));
    this.enter(s, army, STAGE.rout);
    army.battle = 0;
    army.speed = 0;
    army.dx = dx / length;
    army.dy = dy / length;
    for (let i = 0; i < pool.count; i++) {
      if (pool.army[i] !== army.id || pool.alive[i] === 0 || pool.post[i] === 0) continue;
      pool.target[i] = NONE;
      if (pool.post[i] > 1 && rng.float() < BATTLE.scattered) pool.post[i] = 0;
    }
    s.effects.sound('horn', army.midX, army.midY, 0.7, 0.75);
  }

  /** After a battle: onward if enough are left, otherwise home. */
  resume(s: Sim, army: Army): void {
    army.battle = 0;
    army.strength = army.people;
    const goal = s.cities.get(army.goal);
    if (army.foe !== 0 || !goal || army.people < army.raised * BATTLE.goesOn || !s.wars.get(army.war)) return this.turnBack(s, army);
    const way = s.routes.march(s, army.x, army.y, goal, radiusOf(goal) + ARMY.halt);
    if (!way || way.length < 4) return this.enter(s, army, STAGE.stand);
    this.enter(s, army, STAGE.march);
    army.way = way;
    army.along = 0;
    carry(army);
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
    if (army.stage === STAGE.rout && s.tick - army.since < FLEES) return this.run(s, i, army);
    if (pool.post[i] === 0 || army.stage === STAGE.disband) return this.goHome(s, i, home);
    const battle = s.battles.get(army.battle);
    if (battle) return s.battles.follow(s, i, army, battle);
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

  /** Away from here, each a little differently. */
  private run(s: Sim, i: number, army: Army): void {
    const { rng } = s;
    const { pool } = s.animals;
    pool.state[i] = STATE.flee;
    if (!idle(s, i) && (pool.flags[i] & FLAG.still) === 0) return;
    if (rng.float() < 0.4) s.effects.burst('sweat', pool.x[i], pool.y[i], 1, 0.9);
    goToward(s, i, army.dx + rng.range(-0.35, 0.35), army.dy + rng.range(-0.35, 0.35), 7, RUN[pool.species[i]] * (pool.stamina[i] > 0 ? 0.92 : 0.7), MIND.panic);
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
