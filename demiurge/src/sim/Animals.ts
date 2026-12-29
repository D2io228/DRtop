import { ADULT, ARMY, AURA, BREEDING, COATS, DEAD_WALK, ECOLOGY, ENDURANCE, FATE, FATES, FIRST_RACE, isPerson, JOB, NEEDS, STAGE, THINK_EVERY, TICKS_PER_SECOND, TICKS_PER_YEAR, secondsToTicks, UNDEAD, WED, yearsToTicks } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { escape } from '../folk/Nature';
import { lament } from '../realm/Heroes';
import { prowl } from '../plague/Risen';
import { mourn } from '../realm/Rulers';
import type { World } from '../world/World';
import { perform, socialize } from './Behavior';
import { Brain, winterSleeper } from './Brain';
import { ACTION, FLAG, Creatures, STATE, type Cause } from './Creatures';
import { passable } from './Ground';
import { Groups } from './Groups';
import { DEFS, MATURITY, raceOf, SOCIAL, SWIMS } from './Kinds';
import { Pathfinder } from './Pathfinding';
import { SpatialHash } from './SpatialHash';
import { stay } from './Travel';

/** Years one thought covers. */
const STEP_YEARS = THINK_EVERY / TICKS_PER_YEAR;
/** Groups are counted this often (ticks). */
const RECOUNT = 10;
/** Tries to find a dry, free place around a point. */
const PLACE_TRIES = 12;
const HEAL_AFTER = secondsToTicks(NEEDS.healAfter);

/** All animals of a world: their bodies, minds, herds and paths. */
export class Animals implements System {
  readonly id = 'animals';
  readonly every = 1;
  readonly pool = new Creatures();
  readonly hash: SpatialHash;
  readonly groups = new Groups();
  readonly brain = new Brain();
  readonly paths: Pathfinder;
  /** Mothers whose young are born at the end of the tick: spawning may move the arrays. */
  private readonly births: number[] = [];

  constructor(world: World) {
    this.hash = new SpatialHash(world.w, world.h);
    this.paths = new Pathfinder(world);
  }

  init(s: Sim): void {
    const { rng, world } = s;
    for (const { species, x, y, group } of world.founders) {
      if (group > 0) this.groups.reserve(group);
      const i = this.spawn(s, species, x, y, group);
      if (i < 0) continue;
      // A living population: all ages, all moods, as many mothers as fathers.
      const { pool } = this;
      const odd = (s.ecology.settled[species] = (s.ecology.settled[species] + 1) & 1);
      pool.flags[i] = odd === 1 ? pool.flags[i] | FLAG.female : pool.flags[i] & ~FLAG.female;
      pool.age[i] = rng.range(0, pool.life[i] * 0.85);
      pool.hunger[i] = rng.range(0, 0.5);
      pool.energy[i] = rng.range(0.4, 1);
      pool.cooldown[i] = Math.round(rng.range(0, 0.5) * yearsToTicks(DEFS[species].cooldown));
    }
    this.groups.recount(this.pool, rng);
  }

  tick(s: Sim): void {
    const { pool } = this;
    if (s.tick % RECOUNT === 0) this.groups.recount(pool, s.rng);
    this.paths.tick(pool);
    const { count } = pool;
    // Everybody has an own turn within the period, so the work spreads evenly.
    for (let i = THINK_EVERY - 1 - ((s.tick + THINK_EVERY - 1) % THINK_EVERY); i < count; i += THINK_EVERY) {
      if (pool.alive[i] === 1) this.think(s, i);
    }
    if (this.births.length > 0) this.deliver(s);
  }

  private think(s: Sim, i: number): void {
    const { pool } = this;
    if (pool.state[i] === STATE.dead) return this.decay(s, i);
    if (pool.species[i] === UNDEAD) return pool.state[i] >= STATE.swim ? undefined : prowl(s, i);
    if (!this.live(s, i) || pool.state[i] >= STATE.swim) return;
    if (pool.species[i] >= FIRST_RACE) return s.people.think(s, i);
    if (this.dozes(s, i)) return perform(s, i, pool.action[i]);
    const action = this.brain.consider(s, i);
    if (action !== ACTION.flee) socialize(s, i);
    perform(s, i, action);
  }

  /** Fast asleep, with a reason to stay so. Fish have simple minds and think half as often. */
  private dozes(s: Sim, i: number): boolean {
    const { pool } = this;
    const { state } = pool;
    if (SWIMS[pool.species[i]] === 1 && (Math.floor(s.tick / THINK_EVERY + i) & 1) === 0) return true;
    if (state[i] !== STATE.sleep && state[i] !== STATE.hibernate) return false;
    return pool.energy[i] < 0.9 && s.tick - pool.hurtAt[i] > HEAL_AFTER && Math.floor(s.tick / THINK_EVERY + i) % NEEDS.drowsy !== 0;
  }

  /** Half a second of growing older, hungrier and more tired. Returns false if it was the last. */
  private live(s: Sim, i: number): boolean {
    const { pool } = this;
    const def = DEFS[pool.species[i]];
    const state = pool.state[i];
    pool.age[i] += STEP_YEARS;
    if (pool.age[i] >= pool.life[i]) {
      this.kill(s, i, 'age');
      return false;
    }
    const fate = s.auras.at(s.world, pool.x[i], pool.y[i]);
    const resting = state === STATE.sleep || state === STATE.hibernate || (state === STATE.indoors && pool.action[i] === ACTION.sleep);
    const appetite = state === STATE.hibernate ? NEEDS.hibernateHunger : state === STATE.sleep ? NEEDS.sleepHunger : 1;
    pool.hunger[i] = Math.min(1, pool.hunger[i] + (STEP_YEARS / def.hungerYears) * appetite * FATE.hunger[fate] * (1 - BREEDING.ease * s.ecology.rarity(pool.species[i])));
    const running = pool.pace[i] > def.run * 0.65 && (pool.flags[i] & FLAG.still) === 0;
    if (resting) pool.energy[i] = Math.min(1, pool.energy[i] + STEP_YEARS / NEEDS.restYears);
    else pool.energy[i] = Math.max(0, pool.energy[i] - (STEP_YEARS / NEEDS.tireYears) * (running ? NEEDS.runCost : 1) * (isPerson(pool.species[i]) ? ENDURANCE * (pool.army[i] === 0 ? 1 : (pool.flags[i] & FLAG.still) !== 0 ? ARMY.stands : ARMY.tires) : 1));
    pool.stamina[i] = running ? pool.stamina[i] : Math.min(def.stamina, pool.stamina[i] + (def.stamina * THINK_EVERY) / TICKS_PER_SECOND / NEEDS.breath);
    if (SWIMS[pool.species[i]] === 1) s.ecology.feedFish(s, i);
    if (pool.hunger[i] >= 1) {
      pool.health[i] -= NEEDS.starve * STEP_YEARS;
      if (pool.health[i] <= 0) {
        this.kill(s, i, 'hunger');
        return false;
      }
    } else if (pool.hunger[i] < NEEDS.healBelow && pool.health[i] < 1 && pool.ill[i] === 0 && s.tick - pool.hurtAt[i] > HEAL_AFTER) {
      pool.health[i] = Math.min(1, pool.health[i] + NEEDS.heal * FATE.heal[fate] * STEP_YEARS);
    }
    if (FATE.ebb[fate] > 0 && pool.health[i] > AURA.floor) pool.health[i] = Math.max(AURA.floor, pool.health[i] - FATE.ebb[fate] * STEP_YEARS);
    return true;
  }

  /** A carcass feeds others for half a year, then the soil. */
  private decay(s: Sim, i: number): void {
    const { pool } = this;
    if (s.tick < pool.until[i] && (pool.food[i] > 0 || pool.species[i] >= FIRST_RACE)) return;
    const tile = s.world.at(pool.x[i], pool.y[i]);
    if (tile >= 0 && !s.world.isDeep(tile)) {
      s.world.fertility[tile] = Math.min(1, s.world.fertility[tile] + ECOLOGY.carcassFertility);
    }
    pool.release(i);
  }

  /** A grown, healthy animal. Returns its slot, or -1 where it cannot live. */
  spawn(s: Sim, species: number, x: number, y: number, group = 0): number {
    const { pool } = this;
    const { rng, world } = s;
    if (!passable(world, world.at(x, y), SWIMS[species] === 1) || pool.count >= 0xffff) return -1;
    const def = DEFS[species];
    const i = pool.allocate();
    pool.species[i] = species;
    pool.x[i] = pool.prevX[i] = pool.goalX[i] = x;
    pool.y[i] = pool.prevY[i] = pool.goalY[i] = y;
    pool.health[i] = 1;
    pool.energy[i] = 1;
    pool.hunger[i] = 0.2;
    pool.stamina[i] = def.stamina;
    pool.life[i] = rng.range(def.life[0], def.life[1]);
    pool.age[i] = isPerson(species) ? ADULT[species - FIRST_RACE] * rng.range(1, WED.arrive) : def.maturity * 1.2;
    pool.flags[i] = (rng.chance(COATS.female) ? FLAG.female : 0) | (rng.chance(0.5) ? FLAG.left : 0) | FLAG.still;
    pool.variant[i] = this.coat(s, species, world.at(x, y));
    pool.group[i] = SOCIAL[species] > 0 ? group : 0;
    pool.animPhase[i] = rng.float();
    pool.hurtAt[i] = -100;
    pool.arrivedAt[i] = s.tick;
    pool.living++;
    s.ecology.counts[species]++;
    if (isPerson(species)) s.folk.expect(pool.handle(i));
    return i;
  }

  /** Arctic coats in the cold, a black sheep now and then. */
  private coat(s: Sim, species: number, tile: number): number {
    const { rng, world } = s;
    if (isPerson(species)) return rng.int(0, raceOf(species).skins.length * raceOf(species).hairs.length - 1);
    const key = DEFS[species].key;
    if (key === 'wolf' || key === 'bear') return world.temperature[tile] < COATS.arcticBelow ? 2 : rng.chance(0.3) ? 1 : 0;
    if (key === 'sheep') return rng.chance(COATS.blackSheep) ? 2 : rng.chance(0.35) ? 1 : 0;
    return rng.int(0, 2);
  }

  /** Births wait for the end of the tick. */
  conceive(mother: number): void {
    this.births.push(this.pool.handle(mother));
  }

  private deliver(s: Sim): void {
    for (const handle of this.births) {
      const mother = this.pool.resolve(handle);
      if (mother < 0) continue;
      const species = this.pool.species[mother];
      const def = DEFS[species];
      const rarity = s.ecology.rarity(species);
      const least = def.litter[0] + (def.litter[1] - def.litter[0]) * rarity;
      const litter = s.rng.int(Math.round(least), def.litter[1]);
      for (let n = 0; n < litter; n++) {
        if (s.rng.float() >= s.ecology.welcome(s, mother)) continue;
        const spot = this.place(s, species, this.pool.x[mother], this.pool.y[mother], 0.7);
        if (!spot) break;
        const i = this.spawn(s, species, spot.x, spot.y, this.pool.group[mother]);
        if (i < 0) break;
        const { pool } = this;
        pool.age[i] = 0;
        pool.hunger[i] = 0.1;
        pool.mother[i] = handle;
        if (s.rng.chance(0.8)) pool.variant[i] = pool.variant[mother];
        if (rarity > 0) this.balance(s, i);
        s.ecology.births[species]++;
      }
    }
    this.births.length = 0;
  }

  /** Among the last ones of a kind the sex that is missing is born more often: chance alone would end them. */
  private balance({ rng }: Sim, i: number): void {
    const { count, alive, species, flags } = this.pool;
    let females = 0;
    let all = 0;
    for (let j = 0; j < count; j++) {
      if (alive[j] === 0 || species[j] !== species[i] || j === i) continue;
      all++;
      females += flags[j] & FLAG.female;
    }
    if (all === 0) return;
    if (rng.chance(1 - females / all)) flags[i] |= FLAG.female;
    else flags[i] &= ~FLAG.female;
  }

  /** A free spot this species can stand on, close to a point. */
  place(s: Sim, species: number, x: number, y: number, reach: number): { x: number; y: number } | null {
    const { world, rng } = s;
    for (let n = 0; n < PLACE_TRIES; n++) {
      const angle = rng.range(0, Math.PI * 2);
      const away = reach * Math.sqrt(rng.float()) * (1 + n / PLACE_TRIES);
      const px = x + Math.cos(angle) * away;
      const py = y + Math.sin(angle) * away;
      const tile = world.at(px, py);
      if (!passable(world, tile, SWIMS[species] === 1) || world.treeStage[tile] === STAGE.old) continue;
      return { x: px, y: py };
    }
    return null;
  }

  /**
   * The nearest possible partner on the same land, far beyond what can be seen. `now`: only
   * those who are willing at this moment; otherwise all grown ones without small children.
   */
  findPartner(s: Sim, i: number, reach: number, now: boolean, abroad = false): number {
    const { pool, brain } = this;
    const { count, alive, species, flags, x, y } = pool;
    const home = s.world.landmass[s.world.at(x[i], y[i])];
    let best = -1;
    let bestD = reach * reach;
    for (let j = 0; j < count; j++) {
      if (species[j] !== species[i] || alive[j] === 0 || j === i || ((flags[i] ^ flags[j]) & FLAG.female) === 0) continue;
      const d = (x[j] - x[i]) ** 2 + (y[j] - y[i]) ** 2;
      if (d >= bestD || !(now ? brain.isReady(s, j) : brain.isSingle(s, j)) || (s.world.landmass[s.world.at(x[j], y[j])] !== home) !== abroad) continue;
      best = j;
      bestD = d;
    }
    return best;
  }

  /** The next living animal of a species after slot `after` that belongs to another group, or -1. */
  nextOf(species: number, after: number): number {
    const { pool } = this;
    const { count } = pool;
    const former = after >= 0 && after < count ? pool.group[after] : 0;
    let any = -1;
    for (let n = 1; n <= count; n++) {
      const i = (after + n) % count;
      if (pool.alive[i] === 0 || pool.species[i] !== species || pool.state[i] === STATE.dead) continue;
      if (pool.group[i] !== former || former === 0) return i;
      any = i;
    }
    return any;
  }

  /** `share` of full health. Kills when none is left. */
  hurt(s: Sim, i: number, share: number, cause: Cause): void {
    const { pool } = this;
    if (pool.state[i] === STATE.dead) return;
    pool.health[i] -= share * FATE.harm[s.auras.at(s.world, pool.x[i], pool.y[i])] * (pool.hero[i] !== 0 ? FATES.hero.harm : 1) * (1 + pool.frail[i]) * (cause === 'fire' && pool.species[i] === UNDEAD ? DEAD_WALK.burns : 1);
    // Burning and drowning go on for a while: one wince a second is enough.
    const lingering = cause === 'fire' || cause === 'drowned';
    if (!lingering || s.tick - pool.hurtAt[i] >= TICKS_PER_SECOND) {
      pool.hurtAt[i] = s.tick;
      if (!lingering) s.effects.burst('fur', pool.x[i], pool.y[i], 0.6, pool.z[i] + 0.4);
      s.effects.sound('hurt', pool.x[i], pool.y[i], 0.5, 1.4 / (0.7 + DEFS[pool.species[i]].mass * 0.5));
    }
    if (pool.health[i] <= 0 && pool.luck[i] > 0 && s.rng.float() < pool.luck[i]) escape(s, i);
    if (pool.health[i] <= 0) this.kill(s, i, cause);
    else if (winterSleeper(s, i)) pool.state[i] = STATE.wander;
  }

  /** All of one species vanish. Returns how many there were. */
  eraseAll(s: Sim, species: number): number {
    const { pool } = this;
    let n = 0;
    for (let i = 0; i < pool.count; i++) {
      if (pool.alive[i] === 0 || pool.species[i] !== species || pool.state[i] === STATE.dead) continue;
      this.kill(s, i, 'erased');
      n++;
    }
    return n;
  }

  /** Somebody leads it into a stable: it is not dead, and no longer in the wild. */
  tame(s: Sim, i: number): void {
    this.pool.living--;
    s.ecology.counts[this.pool.species[i]]--;
    this.pool.release(i);
  }

  /** Death leaves a carcass, except when erased. */
  kill(s: Sim, i: number, cause: Cause): void {
    const { pool } = this;
    if (pool.state[i] === STATE.dead) return;
    const species = pool.species[i];
    if (s.dragons.list.length > 0) cause = s.dragons.blame(s, i, cause);
    pool.living--;
    s.ecology.recordDeath(species, cause);
    const home = s.cities.get(pool.city[i]);
    if (home) home.deaths++;
    if (s.cyclones.list.length > 0) s.cyclones.mourn(pool.x[i], pool.y[i], cause, isPerson(species), pool.city[i]);
    if (s.greatWaves.list.length > 0) s.greatWaves.mourn(s, pool.x[i], pool.y[i], cause, isPerson(species), pool.city[i]);
    if (home) s.waterWatch.mourn(s, home.id, pool.x[i], pool.y[i], cause);
    if (isPerson(species)) s.folk.close(s, i, cause);
    if (species === UNDEAD) s.plagues.laid(s, i, cause);
    else if (pool.ill[i] !== 0) s.plagues.fell(s, i, cause);
    if (pool.job[i] === JOB.ruler) mourn(s, i, cause);
    if (pool.hero[i] !== 0) lament(s, i, cause);
    if (cause === 'erased') {
      pool.release(i);
      return;
    }
    stay(s, i);
    pool.state[i] = STATE.dead;
    pool.health[i] = 0;
    // Nobody feeds on people; they lie in peace for a moment and fade away.
    const prime = isPerson(species) ? 0 : cause === 'age' || cause === 'hunger' ? ECOLOGY.leanMeat : 1;
    pool.food[i] = DEFS[species].meat * prime * (pool.age[i] < MATURITY[species] ? 0.5 : 1);
    pool.until[i] = s.tick + yearsToTicks(species >= FIRST_RACE ? ECOLOGY.graveYears : ECOLOGY.carcassYears);
    pool.hurtAt[i] = s.tick;
    pool.flags[i] &= ~FLAG.burning;
    s.effects.burst('dust', pool.x[i], pool.y[i], 0.4);
  }
}
