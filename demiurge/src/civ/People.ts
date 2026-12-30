import { COURAGE, FEAST, FIRE, FIRST_RACE, JOB, MIND, NEEDS, NOMADS, THINK_EVERY, TICKS_PER_YEAR, TOGETHER, isPerson, secondsToTicks } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { ACTION, FLAG, NONE, STATE } from '../sim/Creatures';
import { DREAD } from '../sim/Heat';
import { digOut } from '../physics/Burials';
import { slay } from '../dragon/Slayers';
import { MATURITY, RUN, WALK } from '../sim/Kinds';
import { crewman } from '../sea/Crews';
import { leave } from '../sim/Shelter';
import { go, goToward, idle, stay } from '../sim/Travel';
import { foodOf } from './City';
import { fight } from './Combat';
import { chat, dine, loiter, retire } from './Home';
import { Mind } from './Mind';
import { forage } from './Nomads';
import { protest } from './Protest';
import { quench } from './Quench';
import { settle } from './Settling';
import { onRoad, snack } from './trades/trader';
import { work } from './Work';

const HEAL_AFTER = secondsToTicks(NEEDS.healAfter);
const SLEEP_BREATH = 5;
/** How much half a second alone adds to loneliness. */
const MISS = THINK_EVERY / TICKS_PER_YEAR / TOGETHER.lonely;

/** The peoples of a world: their minds, and how they carry out what they have decided. */
export class People {
  readonly mind = new Mind();

  /** Half a second in the life of one person. The body has already grown older and hungrier. */
  think(s: Sim, i: number): void {
    const { pool } = s.animals;
    pool.lonely[i] = Math.min(1, pool.lonely[i] + MISS * (1 + pool.social[i]));
    if (pool.boat[i] !== 0) return crewman(s, i);
    if (this.dozes(s, i)) return this.sleep(s, i);
    // Nobody gets up from the table halfway through.
    if (pool.state[i] === STATE.indoors && pool.action[i] === ACTION.eat && s.tick < pool.until[i]) return;
    this.act(s, i, this.mind.consider(s, i));
  }

  /** Fast asleep, and nothing has happened lately. */
  private dozes(s: Sim, i: number): boolean {
    const { pool } = s.animals;
    return (
      (pool.state[i] === STATE.sleep || (pool.state[i] === STATE.indoors && pool.action[i] === ACTION.sleep)) && pool.energy[i] < 0.9 && s.tick - pool.hurtAt[i] > HEAL_AFTER &&
      Math.floor(s.tick / THINK_EVERY + i) % NEEDS.drowsy !== 0
    );
  }

  private act(s: Sim, i: number, action: number): void {
    const { pool } = s.animals;
    if (pool.action[i] !== action) {
      leave(s, i);
      pool.action[i] = action;
      pool.target[i] = NONE;
      pool.state[i] = STATE.wander;
      if (action !== ACTION.flee) stay(s, i);
    }
    const city = s.cities.get(pool.city[i]);
    switch (action) {
      case ACTION.eat:
        if (city && onRoad(s, i, city)) return pool.rations[i] > 0.2 ? snack(s, i) : forage(s, i);
        return city && (foodOf(city) >= 1 || pool.state[i] === STATE.dine || pool.state[i] === STATE.indoors) ? dine(s, i, city) : forage(s, i);
      case ACTION.work:
        if (city && city.feast >= 0 && i % FEAST.watch !== 0 && pool.load[i] === 0) return chat(s, i, city);
        return city ? work(s, i, city) : this.stroll(s, i);
      case ACTION.talk:
        return city ? chat(s, i, city) : this.stroll(s, i);
      case ACTION.quench:
        return city ? quench(s, i, city) : this.flee(s, i);
      case ACTION.dig:
        return digOut(s, i);
      case ACTION.settle:
        return pool.trek[i] !== 0 && s.treks.walk(s, i) ? undefined : settle(s, i);
      case ACTION.raid:
        return s.raids.march(s, i, city);
      case ACTION.errand:
        return pool.captive[i] !== 0 ? s.captives.walk(s, i) : s.envoys.walk(s, i, city);
      case ACTION.march:
        return s.armies.follow(s, i, city);
      case ACTION.protest:
        return city ? protest(s, i, city) : this.stroll(s, i);
      case ACTION.hide:
      case ACTION.ail:
        return this.hide(s, i);
      case ACTION.fight:
        return fight(s, i, this.mind.lookout.threat);
      case ACTION.slay:
        return slay(s, i);
      case ACTION.flee:
        return this.flee(s, i);
      case ACTION.sleep:
        return this.sleep(s, i);
      case ACTION.follow:
        return this.join(s, i);
      default:
        return this.stroll(s, i);
    }
  }

  /** Nothing to do: a few steps, a pause, a word. */
  private stroll(s: Sim, i: number): void {
    const { rng, effects } = s;
    const { pool } = s.animals;
    pool.state[i] = STATE.wander;
    const kind = pool.species[i];
    if (rng.float() < 0.006) effects.sound(VOICES[kind - FIRST_RACE], pool.x[i], pool.y[i], 0.6, voiceOf(s, i));
    const city = s.cities.get(pool.city[i]);
    if (city) return loiter(s, i, city.x, city.y, pool.age[i] < MATURITY[kind] && pool.job[i] === JOB.none);
    if (!idle(s, i)) return;
    const standing = (pool.flags[i] & FLAG.still) !== 0;
    if (standing && s.tick < pool.until[i]) return;
    if (!standing) {
      stay(s, i);
      pool.until[i] = s.tick + secondsToTicks(rng.range(MIND.linger[0], MIND.linger[1]));
      return;
    }
    goToward(s, i, rng.range(-1, 1), rng.range(-1, 1), rng.range(MIND.stroll[0], MIND.stroll[1]), WALK[kind] * 0.75, MIND.patience);
  }

  private flee(s: Sim, i: number): void {
    const { rng } = s;
    const { pool } = s.animals;
    const { lookout } = this.mind;
    pool.state[i] = STATE.flee;
    if (lookout.dragon === DREAD.water && (pool.flags[i] & FLAG.burning) === 0 && s.waterWatch.climb(s, i)) return;
    let dx = 0;
    let dy = 0;
    if (lookout.fireAt <= FIRE.fearRadius + 1) {
      dx += ((pool.x[i] - lookout.fireX) / Math.max(0.3, lookout.fireAt)) * 1.5;
      dy += ((pool.y[i] - lookout.fireY) / Math.max(0.3, lookout.fireAt)) * 1.5;
    }
    if (lookout.threat >= 0) {
      dx += (pool.x[i] - pool.x[lookout.threat]) / Math.max(0.3, lookout.threatAt);
      dy += (pool.y[i] - pool.y[lookout.threat]) / Math.max(0.3, lookout.threatAt);
      const city = s.cities.get(pool.city[i]);
      if (city && !isPerson(pool.species[lookout.threat])) {
        // Home, where fire and voices keep beasts away, unless this one stands in the way.
        const hx = city.x - pool.x[i];
        const hy = city.y - pool.y[i];
        const far = Math.hypot(hx, hy);
        if (far > 1 && far < COURAGE.homeward && (hx * dx + hy * dy) / far > -0.5) {
          dx = dx * 0.5 + (hx / far) * 1.5;
          dy = dy * 0.5 + (hy / far) * 1.5;
        }
      }
    }
    pool.target[i] = lookout.threat < 0 ? NONE : pool.handle(lookout.threat);
    if (dx === 0 && dy === 0) {
      if ((pool.flags[i] & FLAG.burning) === 0 && !idle(s, i)) return;
      dx = pool.vx[i] || 1;
      dy = pool.vy[i];
    }
    dx += rng.range(-0.25, 0.25);
    dy += rng.range(-0.25, 0.25);
    goToward(s, i, dx, dy, 7, RUN[pool.species[i]] * (pool.stamina[i] > 0 ? 1 : 0.7), MIND.panic);
  }

  /** Behind the own door, or with the others on the plaza, until it is over: a siege, or a fever. */
  private hide(s: Sim, i: number): void {
    const { pool } = s.animals;
    const city = s.cities.get(pool.city[i]);
    if (!city || retire(s, i)) return;
    pool.state[i] = STATE.wander;
    loiter(s, i, city.x, city.y, false);
  }

  private sleep(s: Sim, i: number): void {
    const { pool } = s.animals;
    const city = s.cities.get(pool.city[i]);
    if (city && !onRoad(s, i, city) && retire(s, i)) {
      if (pool.state[i] !== STATE.indoors) pool.state[i] = STATE.wander;
      return;
    }
    if (pool.state[i] !== STATE.sleep) {
      stay(s, i);
      pool.state[i] = STATE.sleep;
    }
    if (((s.tick / THINK_EVERY) | 0) % SLEEP_BREATH === i % SLEEP_BREATH) s.effects.burst('zzz', pool.x[i] + 0.2, pool.y[i], 1, 0.7);
  }

  /** Back to the others. */
  private join(s: Sim, i: number): void {
    const { rng } = s;
    const { pool } = s.animals;
    const { companion } = this.mind.lookout;
    pool.state[i] = STATE.follow;
    if (companion < 0) return;
    const spread = NOMADS.together * 0.5;
    const x = pool.x[companion] + rng.range(-spread, spread);
    const y = pool.y[companion] + rng.range(-spread, spread);
    if (!go(s, i, x, y, WALK[pool.species[i]], MIND.patience)) {
      goToward(s, i, x - pool.x[i], y - pool.y[i], spread, WALK[pool.species[i]], MIND.patience);
    }
  }
}

const VOICES = ['human', 'elf', 'dwarf', 'orc'] as const;

/** Women and children speak higher; everybody a little differently. */
export function voiceOf(s: Sim, i: number): number {
  const { pool } = s.animals;
  const child = pool.age[i] < 12 ? 1.35 : 1;
  return child * ((pool.flags[i] & FLAG.female) !== 0 ? 1.28 : 0.92) * (0.94 + (i % 7) * 0.02);
}
