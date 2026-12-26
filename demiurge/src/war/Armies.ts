import { ARM, ARMY, BATTLE, DRAGON, FIRST_RACE, HOSTS, JOB, secondsToTicks, SIEGE, STEP, TICKS_PER_SEASON, TICKS_PER_SECOND, yearsToTicks } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { radiusOf, store, type City } from '../civ/City';
import type { Kingdom } from '../civ/Kingdoms';
import { atLair, starved, worthwhile } from '../dragon/Hunt';
import { personName } from '../civ/Naming';
import { ACTION, NONE, STATE } from '../sim/Creatures';
import { paceAt } from '../sim/Ground';
import { WALK } from '../sim/Kinds';
import { stay } from '../sim/Travel';
import { type Army, carry, inField, lengthOf, lined, placeOf, STAGE, stationOf } from './Army';
import type { Battle } from './Battles';
import { bestLeader, skillOf } from './Levy';
import { muster, rally } from './Muster';
import { march } from './Ranks';
import { planOf, settled, type Plan } from './Strategy';

const GATHER = secondsToTicks(ARMY.gather);
const FORMS = secondsToTicks(ARMY.forms);
const STANDS = yearsToTicks(SIEGE.patience);
/** Runs of this system between two looks at who could raise an army. */
const PLANS = 24;
/** Ticks people have to find a place by the fire before they lie down. */
const SETTLE = secondsToTicks(7);
const SHOCK = secondsToTicks(BATTLE.shock);
const FLEES = secondsToTicks(BATTLE.flees);
/** Tiles around the banner that count for the middle of an army. */
const CROWD = 24;
const NIGHT = secondsToTicks(ARMY.night);
/** Runs of this system between two beats of the drum. */
const BEAT = Math.round(secondsToTicks(ARMY.drum.every) / 5);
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

  /** Has this kingdom an army in the field? */
  private sent(kingdom: number): boolean {
    return this.list.some((army) => army.kingdom === kingdom && army.stage !== STAGE.guard);
  }

  /** Have they left their cities? Then they live on what they carry. */
  away(id: number): boolean {
    const army = this.byId[id];
    return !!army && inField(army);
  }

  /** Neither fighting as one nor running: then everybody defends themselves. */
  marching(id: number): boolean {
    const army = this.byId[id];
    return !!army && !lined(army) && army.stage !== STAGE.rout;
  }

  /** How much somebody wants to follow the banner now. */
  wish(s: Sim, i: number): number {
    const { pool } = s.animals;
    const army = this.get(pool.army[i]);
    if (!army) return 0;
    if (army.battle !== 0 || army.stage === STAGE.rout) return BATTLE.wish;
    if (army.stage === STAGE.guard) return pool.energy[i] < (pool.action[i] === ACTION.sleep ? ARMY.rested : ARMY.tired) ? ARMY.camp : SIEGE.guard;
    // Nobody sets out with an empty stomach, and whoever is among the first in the ranks can sleep until the others have come.
    if (army.stage === STAGE.muster && pool.hunger[i] > ARMY.forages) return ARMY.camp;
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
    if ((s.wars.list.length > 0 || s.dragons.list.length > 0) && Math.floor(s.tick / this.every) % PLANS === 0) this.consider(s);
  }

  /** Kingdoms at war, or haunted by a dragon, raise armies, one each. Those on the wall of a city do not count. */
  private consider(s: Sim): void {
    for (const k of s.kingdoms.list) {
      if (s.tick < (this.rest.get(k.id) ?? 0) || this.sent(k.id)) continue;
      const plan = planOf(s, k);
      if (plan) this.raise(s, k, plan);
      // Nobody asks again for a while: looking for ways takes time.
      if (!this.sent(k.id)) this.rest.set(k.id, s.tick + TICKS_PER_SEASON);
    }
  }

  /** Everybody in a city who can hold a weapon stands up against those before its wall. Null = too few can. */
  defend(s: Sim, war: number, c: City): Army | null {
    const army = rally(s, this.byId.length, war, c);
    if (!army) return null;
    this.byId.push(army);
    this.list.push(army);
    s.effects.sound('horn', c.x, c.y, 1, 1.15);
    return army;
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
      if (army.stage === STAGE.muster ? away < ARMY.arrived : away < ARMY.lag || away > ARMY.lost) army.ready++;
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
    if (army.battle !== 0 || army.stage === STAGE.guard) return;
    if (army.stage < STAGE.home && this.pointless(s, army)) return this.turnBack(s, army);
    if (army.stage === STAGE.muster) {
      if (waited < FORMS || (army.ready < army.people * ARMY.ready && waited < GATHER)) return;
      this.enter(s, army, STAGE.march);
      s.effects.sound('warhorn', army.x, army.y, 0.8, 1.1);
      s.events.emit('army.marches', 2, { war: army.war, army: army.id, kingdom: army.kingdom, name: army.name, city: army.baseName, goal: army.goalName, goalId: army.goal, own: s.cities.get(army.goal)?.realm === army.kingdom ? 1 : 0, prey: army.prey, people: army.people, person: army.generalId, general: army.generalName }, army.x, army.y);
      return;
    }
    if (army.stage === STAGE.stand) {
      if (army.prey !== 0 ? atLair(s, army) : s.tick > army.until) this.turnBack(s, army);
      else this.rests(s, army);
      return;
    }
    if (army.stage !== STAGE.storm && this.rests(s, army)) return;
    if (this.advance(s, army)) this.arrive(s, army);
  }

  /** Is there nothing left to march for? */
  private pointless(s: Sim, army: Army): boolean {
    if (army.prey !== 0) return starved(army) || (army.stage < STAGE.stand && !worthwhile(s.dragons.get(army.prey)));
    const goal = s.cities.get(army.goal);
    if (!s.wars.get(army.war) || !goal || (army.hunger > ARMY.starves && army.stage !== STAGE.storm)) return true;
    if (army.foe === 0 && army.stage <= STAGE.march && settled(s, army, goal)) return true;
    return army.foe !== 0 && (this.get(army.foe)?.stage ?? STAGE.home) >= STAGE.home;
  }

  /** Tired people make a fire and lie down, hungry ones look for something to eat. Returns whether the army stays where it is. */
  private rests(s: Sim, army: Army): boolean {
    const [now, tired] = [s.tick - army.campedAt, army.energy <= ARMY.tired];
    // Where nothing can be found, they do not look for it all day long.
    const hungry = army.hunger > ARMY.forages && now > NIGHT * 2;
    // Nobody lies down while swords are drawn.
    if (!army.camps && ((!tired && !hungry) || army.fighting > 0)) return false;
    if (army.camps && ((army.energy >= ARMY.rested && army.hunger < ARMY.eats) || now > NIGHT)) {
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
    if (army.speed > 0 && (Math.floor(s.tick / this.every) + army.id * 3) % BEAT === 0) s.effects.sound('wardrum', army.x, army.y, Math.min(1, Math.sqrt(army.people / ARMY.drum.full)));
    return army.along >= lengthOf(army);
  }

  private arrive(s: Sim, army: Army): void {
    army.speed = 0;
    if (army.stage === STAGE.march) {
      this.enter(s, army, STAGE.stand);
      if (army.prey === 0) return s.sieges.begin(s, army);
      army.until = s.tick + secondsToTicks(DRAGON.hunt.stays);
      return this.close(s, army);
    }
    if (army.stage === STAGE.storm) return s.sieges.take(s, army);
    this.enter(s, army, STAGE.disband);
    s.events.emit('army.home', 1, { war: army.war, army: army.id, kingdom: army.kingdom, name: army.name, people: army.people, raised: army.raised }, army.x, army.y);
  }

  private enter(s: Sim, army: Army, stage: number): void {
    army.stage = stage;
    army.since = s.tick;
    army.until = s.tick + STANDS;
    army.camps = false;
  }

  /** Through the gap in the wall, along these marks. */
  charge(s: Sim, army: Army, way: Float32Array): void {
    this.enter(s, army, STAGE.storm);
    army.way = way;
    army.along = army.speed = 0;
    carry(army);
  }

  /** The army stays where it is for so many years. */
  halt(s: Sim, army: Army, years: number): void {
    this.enter(s, army, STAGE.stand);
    army.until = s.tick + yearsToTicks(years);
    army.speed = 0;
  }

  /** Those who have stood on the wall go home. */
  release(s: Sim, army: Army): void {
    army.battle = 0;
    this.enter(s, army, STAGE.disband);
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
      s.events.emit('general.fell', 2, { war: army.war, army: army.id, kingdom: army.kingdom, name: army.name, general: army.generalName, person: army.generalId, next: personName(s, band[0]) }, army.x, army.y);
    }
    army.general = pool.handle(band[0]);
    army.generalName = personName(s, band[0]);
    army.generalId = pool.who[band[0]];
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
    if (army.stage === STAGE.guard) return;
    const goal = s.cities.get(army.goal);
    if (army.foe !== 0 || !goal || army.people < army.raised * BATTLE.goesOn || !s.wars.get(army.war)) return this.turnBack(s, army);
    // Back to the siege, if there is one.
    if (s.sieges.laidBy(army)) return this.enter(s, army, STAGE.stand);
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

  /** One thought of somebody in an army. */
  follow(s: Sim, i: number, home: City | null): void {
    march(s, i, home);
  }

  /** Back to the plow, with everything that was taken along. */
  dismiss(s: Sim, i: number): void {
    const { pool } = s.animals;
    const home = s.cities.get(pool.city[i]);
    const army = this.get(pool.army[i]);
    if (home && pool.load[i] > 0) {
      // The hoard of a dragon always finds a place, however full the stores are.
      if (army && army.prey !== 0) home.stock[pool.carry[i]] += pool.load[i];
      else store(home, pool.carry[i], pool.load[i]);
    }
    pool.load[i] = 0;
    pool.step[i] = STEP.none;
    if (army) this.rest.set(army.kingdom, Math.max(this.rest.get(army.kingdom) ?? 0, s.tick + TICKS_PER_SEASON * ARMY.again));
    if ((pool.arm[i] & ARM.levy) !== 0) pool.job[i] = JOB.none;
    pool.army[i] = pool.post[i] = pool.arm[i] = 0;
    pool.tries[i] = 0;
    stay(s, i);
  }
}
