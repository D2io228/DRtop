import { AIM, ARMY, BLIZZARD, BRIGADE, BURIAL, CITY, COURAGE, DRAGON, ENVOY, EXPAND, FATES, FIRE, FIRST_RACE, DUST, GALE, isPerson, JOB, MIND, NERVE, NOMADS, RAID, SETTLE, SICKNESS, SIEGE, SOLDIER, TOGETHER, UNREST } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { ACTION, ACTION_KEYS, FLAG, NONE, STATE } from '../sim/Creatures';
import { DEFS, MATURITY } from '../sim/Kinds';
import { dares, quarry } from '../dragon/Slayers';
import { suffers } from '../plague/Illness';
import { raves } from '../realm/Touched';
import { foodOf, type City } from './City';
import { Lookout } from './Lookout';
import { nearestFlame } from './Quench';
import { RESTLESS } from './Settling';
import { onRoad } from './trades/trader';
import { zeal } from './Work';

const ramp = (v: number, from: number, span: number): number => (v <= from ? 0 : v >= from + span ? 1 : (v - from) / span);
/** Whoever wants this looks for company. */
const LONGING: ReadonlySet<number> = new Set([AIM.love, AIM.friends]);
/** How readily each race stands and fights: human, elf, dwarf, orc. */
const VALOR = [0, -0.05, 0.1, 0.25];

/**
 * Utility mind of people: every option gets a score from needs, dangers and duties. Changes
 * nothing, so the Inspector can ask the same question and show the answer.
 */
export class Mind {
  readonly lookout = new Lookout();
  readonly scores = new Float32Array(ACTION_KEYS.length);

  /** Fills `lookout` and `scores` for one person; returns the best option. */
  consider(s: Sim, i: number): number {
    const { pool } = s.animals;
    const { lookout, scores } = this;
    const { hunger, energy, health, action, state } = pool;
    const city = s.cities.get(pool.city[i]);
    lookout.look(s, i, city === null);
    scores.fill(0);
    scores[ACTION.wander] = MIND.idle;
    if (raves(pool, i, s.tick)) return this.rave(s, i);

    const child = pool.age[i] < MATURITY[pool.species[i]];
    if (lookout.threat !== NONE) {
      const near = 1 - lookout.threatAt / DEFS[pool.species[i]].vision;
      const chase = pool.job[i] === JOB.soldier ? SOLDIER.chase : COURAGE.chase;
      const ranks = pool.post[i] !== 0 && isPerson(pool.species[lookout.threat]);
      const cornered = lookout.threatAt < COURAGE.cornered && !isPerson(pool.species[lookout.threat]);
      // In the ranks nobody runs after enemies, or away from them, on their own.
      if (ranks) scores[ACTION.fight] = lookout.threatAt < ARMY.guard && s.armies.marching(pool.army[i]) ? 1.2 + 0.3 * near : 0;
      else if (!child && (cornered || (lookout.threatAt < chase && this.nerve(s, i) >= 0))) scores[ACTION.fight] = 1.2 + 0.3 * near;
      else if (child || lookout.threatAt < COURAGE.chase || this.nerve(s, i) < 0) scores[ACTION.flee] = 1.25 + 0.4 * near;
    }
    if (lookout.fireAt <= FIRE.fearRadius) scores[ACTION.flee] = Math.max(scores[ACTION.flee], 1.5 + 0.1 * (4 - lookout.fireAt));
    // Who has a home to lose runs toward the fire, once the dragon is farther away.
    if (city && lookout.dragon === 0 && city.flames.length > 0 && !child && health[i] > (city.adults < BRIGADE.few ? BRIGADE.careful : COURAGE.least) && nearestFlame(s, i, city) >= 0) scores[ACTION.quench] = 1.95;
    // Somebody went under the earth or the snow, and there is still air.
    if (!child && s.slopes.burials.list.length > 0 && lookout.fireAt > FIRE.fearRadius && pool.army[i] === 0 && health[i] > COURAGE.least && s.slopes.burials.nearest(s, pool.x[i], pool.y[i])) scores[ACTION.dig] = BURIAL.wish;
    if ((pool.flags[i] & FLAG.burning) !== 0) {
      scores[ACTION.flee] = 1.9;
      scores[ACTION.quench] = 0;
    }
    if (s.dragons.list.length > 0 && dares(s, i) && quarry(s, i)) {
      scores[ACTION.slay] = DRAGON.wish;
      scores[ACTION.quench] = 0;
      // Whoever fights a dragon only steps back from flames at their feet.
      if (lookout.fireAt > DRAGON.singes && (pool.flags[i] & FLAG.burning) === 0) scores[ACTION.flee] = 0;
    }
    // A fright lasts a little longer than what caused it.
    if (scores[ACTION.flee] === 0 && action[i] === ACTION.flee && s.tick < pool.until[i]) scores[ACTION.flee] = 0.9;

    const tired = 1 - energy[i];
    const asleep = state[i] === STATE.sleep || (state[i] === STATE.indoors && action[i] === ACTION.sleep);
    scores[ACTION.sleep] = asleep
      ? (energy[i] < 0.97 ? (0.6 + 0.35 * tired) * (1 - hunger[i] * 0.4) : 0)
      : tired * tired * 0.95;
    // A laid table is worth a walk; without one people look for something wild a little later.
    const away = city !== null && onRoad(s, i, city);
    const laid = city !== null && (away ? pool.rations[i] > 0.2 : foodOf(city) >= 1);
    scores[ACTION.eat] = ramp(hunger[i], laid ? CITY.hungry : NOMADS.hungry - 0.12, 0.45) * (health[i] < 0.5 ? 1.15 : 1);
    if (city) this.duties(s, i, city, away);
    else this.wanderlust(s, i, child);

    scores[action[i]] += scores[action[i]] > 0 ? MIND.hysteresis : 0;
    let best = 0;
    for (let a = 1; a < scores.length; a++) if (scores[a] > scores[best]) best = a;
    return best;
  }

  /** Out of their mind: they know nobody any more, and strike at whoever is near. Only fire still frightens them. */
  private rave(s: Sim, i: number): number {
    const { lookout, scores } = this;
    if ((s.animals.pool.flags[i] & FLAG.burning) !== 0 || lookout.fireAt <= 1.5) scores[ACTION.flee] = 1.9;
    if (lookout.threat !== NONE && lookout.threatAt < FATES.madness.chase) scores[ACTION.fight] = 1.6;
    return scores[ACTION.flee] > 0 ? ACTION.flee : scores[ACTION.fight] > 0 ? ACTION.fight : ACTION.wander;
  }

  /** Life in a settlement: work, and a word with the others. */
  private duties(s: Sim, i: number, city: City, away: boolean): void {
    const { pool } = s.animals;
    const { scores } = this;
    if (pool.raid[i] !== 0) {
      scores[ACTION.raid] = RAID.wish[s.raids.get(pool.raid[i])?.stage ?? 0];
      return;
    }
    if (pool.army[i] !== 0) {
      scores[ACTION.march] = s.armies.wish(s, i);
      return;
    }
    if (pool.errand[i] !== 0 || pool.captive[i] !== 0) {
      scores[ACTION.errand] = ENVOY.wish;
      return;
    }
    if (!away && suffers(pool, i, s.tick)) {
      scores[ACTION.ail] = SICKNESS.wish;
      return;
    }
    // Behind a door one waits, until there is nothing but hunger left to think of.
    const patience = pool.hunger[i] > MIND.fasts ? MIND.famished : 1;
    if (s.sieges.of(city.id)) {
      scores[ACTION.hide] = SIEGE.hide * patience;
      return;
    }
    if (!away && s.blizzards.list.length > 0 && s.blizzards.at(s, pool.x[i], pool.y[i]) > BLIZZARD.dread) {
      scores[ACTION.hide] = BLIZZARD.hide * patience;
      return;
    }
    if (!away && s.planet.dust.covers > 0 && s.planet.dust.at(pool.x[i], pool.y[i]) > DUST.dread) {
      scores[ACTION.hide] = DUST.hide * patience;
      return;
    }
    if (!away && s.gales.howls(s, pool.x[i], pool.y[i])) {
      scores[ACTION.hide] = GALE.hide * patience;
      return;
    }
    if (!away && pool.job[i] !== JOB.soldier && pool.job[i] !== JOB.ruler && s.unrest.joins(s, i, city)) scores[ACTION.protest] = UNREST.crowd.wish;
    if (pool.job[i] !== JOB.none) scores[ACTION.work] = zeal(s, i);
    if (city.members.length > 1 && !away) scores[ACTION.talk] = pool.lonely[i] * TOGETHER.score * (LONGING.has(s.folk.get(pool.who[i])?.aim ?? 0) ? 1.3 : 1);
  }

  /** Life on the road: stay together, and look for a place to stay. */
  private wanderlust(s: Sim, i: number, child: boolean): void {
    const { pool } = s.animals;
    const { lookout, scores } = this;
    if (pool.trek[i] !== 0) {
      scores[ACTION.settle] = EXPAND.wish;
      return;
    }
    if (lookout.companion !== NONE && lookout.companionAt > NOMADS.together) {
      scores[ACTION.follow] = Math.min(0.5, 0.2 + 0.05 * (lookout.companionAt - NOMADS.together));
    }
    if (!child && s.tick - pool.arrivedAt[i] > RESTLESS) scores[ACTION.settle] = SETTLE.wish;
  }

  /** Above 0 a person stands and fights: health, friends and foes nearby, the trade, the temper of the race and their own. */
  nerve(s: Sim, i: number): number {
    const { pool } = s.animals;
    const { friends, foes } = this.lookout;
    if (pool.hero[i] !== 0) return 1;
    if (pool.health[i] < COURAGE.least) return -1;
    const trade = pool.job[i] === JOB.soldier ? NERVE.soldier : foes > 0 ? -NERVE.peasant : 0;
    return pool.health[i] - 1 + COURAGE.alone * 0.5 + friends * COURAGE.friend - foes * NERVE.foe + trade + VALOR[pool.species[i] - FIRST_RACE] + pool.heart[i] - 0.2;
  }
}
