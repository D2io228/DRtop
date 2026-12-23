import { COURAGE, FIRE, FIRST_RACE, MIND, NOMADS } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { ACTION, ACTION_KEYS, FLAG, NONE, STATE } from '../sim/Creatures';
import { DEFS, MATURITY } from '../sim/Kinds';
import { Lookout } from './Lookout';

const ramp = (v: number, from: number, span: number): number => (v <= from ? 0 : v >= from + span ? 1 : (v - from) / span);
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
    lookout.look(s, i, true);
    scores.fill(0);
    scores[ACTION.wander] = MIND.idle;

    const child = pool.age[i] < MATURITY[pool.species[i]];
    if (lookout.threat !== NONE) {
      const near = 1 - lookout.threatAt / DEFS[pool.species[i]].vision;
      if (!child && this.nerve(s, i) >= 0) scores[ACTION.fight] = 1.2 + 0.3 * near;
      else scores[ACTION.flee] = 1.25 + 0.4 * near;
    }
    if (lookout.fireAt <= FIRE.fearRadius) scores[ACTION.flee] = Math.max(scores[ACTION.flee], 1.5 + 0.1 * (4 - lookout.fireAt));
    if ((pool.flags[i] & FLAG.burning) !== 0) scores[ACTION.flee] = 1.9;
    // A fright lasts a little longer than what caused it.
    if (scores[ACTION.flee] === 0 && action[i] === ACTION.flee && s.tick < pool.until[i]) scores[ACTION.flee] = 0.9;

    const tired = 1 - energy[i];
    scores[ACTION.sleep] = state[i] === STATE.sleep
      ? (energy[i] < 0.97 ? (0.6 + 0.35 * tired) * (1 - hunger[i] * 0.4) : 0)
      : tired * tired * 0.95;
    scores[ACTION.eat] = ramp(hunger[i], NOMADS.hungry - 0.12, 0.45) * (health[i] < 0.5 ? 1.15 : 1);

    if (lookout.companion !== NONE && lookout.companionAt > NOMADS.together) {
      scores[ACTION.follow] = Math.min(0.5, 0.2 + 0.05 * (lookout.companionAt - NOMADS.together));
    }

    scores[action[i]] += scores[action[i]] > 0 ? MIND.hysteresis : 0;
    let best = 0;
    for (let a = 1; a < scores.length; a++) if (scores[a] > scores[best]) best = a;
    return best;
  }

  /** Above 0 a person stands and fights: health, friends nearby, and the temper of the race. */
  nerve(s: Sim, i: number): number {
    const { pool } = s.animals;
    if (pool.health[i] < COURAGE.least) return -1;
    return pool.health[i] - 1 + COURAGE.alone * 0.5 + this.lookout.friends * COURAGE.friend + VALOR[pool.species[i] - FIRST_RACE] - 0.2;
  }
}
