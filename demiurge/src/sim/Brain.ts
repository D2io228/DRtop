import { BREEDING, FIRE, HUNT, MIND, SPECIE, TICKS_PER_SEASON, TICKS_PER_YEAR } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { ACTION, ACTION_KEYS, FLAG, NONE, STATE } from './Creatures';
import { groupRadius } from './Herding';
import { DEFS } from './Kinds';
import { IS_PREDATOR, Senses } from './Senses';

const ramp = (v: number, from: number, span: number): number => (v <= from ? 0 : v >= from + span ? 1 : (v - from) / span);

export const seasonOfTick = (tick: number): number => Math.floor((tick % TICKS_PER_YEAR) / TICKS_PER_SEASON);

/** Bears sleep through the winter where it freezes. */
export function winterSleeper(s: Sim, i: number): boolean {
  const { pool } = s.animals;
  if (pool.species[i] !== SPECIE.bear || seasonOfTick(s.tick) !== 3) return false;
  const tile = s.world.at(pool.x[i], pool.y[i]);
  return tile >= 0 && s.world.temperature[tile] < 9;
}

/**
 * Utility AI: every possible action gets a score from needs and senses; the best one wins.
 * `consider` changes nothing, so the Inspector can ask the same question and show the answer.
 */
export class Brain {
  readonly senses = new Senses();
  readonly scores = new Float32Array(ACTION_KEYS.length);

  /** Fills `senses` and `scores` for one creature; returns the best action. */
  consider(s: Sim, i: number): number {
    const { pool, groups } = s.animals;
    const { senses, scores } = this;
    const { hunger, energy, species, state, action, group, x, y } = pool;
    const kind = species[i];
    const def = DEFS[kind];
    const h = hunger[i];
    senses.look(s, i);
    scores.fill(0);
    scores[ACTION.wander] = MIND.idle;

    // Danger outranks everything.
    let fear = 0;
    if (senses.threat !== NONE && !this.standsGround(s, i, senses.threat)) fear = 1.25 + 0.4 * (1 - senses.threatAt / def.vision);
    if (senses.fireAt <= FIRE.fearRadius) fear = Math.max(fear, 1.3 + 0.1 * (4 - senses.fireAt));
    if (senses.alarm !== NONE) fear = Math.max(fear, 1.12);
    if ((pool.flags[i] & FLAG.burning) !== 0) fear = 1.7;
    // A fright lasts a little longer than what caused it.
    if (fear === 0 && action[i] === ACTION.flee && s.tick < pool.until[i]) fear = 0.9;
    scores[ACTION.flee] = fear;

    if (winterSleeper(s, i)) scores[ACTION.hibernate] = 1.1;

    const tired = 1 - energy[i];
    const asleep = state[i] === STATE.sleep;
    scores[ACTION.sleep] = asleep ? (energy[i] < 0.97 ? (0.55 + 0.35 * tired) * (1 - h * 0.4) : 0) : tired * tired * 0.95;

    if (kind === SPECIE.fish) scores[ACTION.graze] = 0;
    else if (!def.diet.prey || def.diet.berries) {
      // Bears prefer berries and fish, but not when there are none around.
      const taste = !def.diet.prey ? 1 : s.tick < pool.barrenUntil[i] ? 0.6 : 0.9;
      scores[ACTION.graze] = ramp(h, MIND.hungerFrom, MIND.hungerSpan) * taste;
    }
    if (def.diet.prey) {
      const appetite = ramp(h, MIND.huntFrom, MIND.huntSpan) * (def.diet.berries && h < MIND.healthyHunger ? MIND.reluctance : 1);
      if (senses.carcass !== NONE && h > MIND.scavengeFrom) {
        const close = 1 - senses.carcassAt / (def.vision * HUNT.nose);
        const rich = 0.4 + 0.6 * Math.min(1, pool.food[senses.carcass]);
        scores[ACTION.scavenge] = ramp(h, MIND.scavengeFrom, MIND.scavengeSpan) * rich + 0.2 * close;
      }
      const rested = s.tick >= pool.breathAt[i];
      const chasing = action[i] === ACTION.hunt && pool.resolve(pool.target[i]) >= 0;
      const pack = group[i] !== 0 && pool.resolve(groups.prey[group[i]]) >= 0;
      if (chasing) scores[ACTION.hunt] = Math.max(MIND.commitment, appetite);
      else if (rested && senses.prey !== NONE) scores[ACTION.hunt] = appetite * (0.8 + 0.2 * (1 - senses.preyAt / def.vision));
      else if (rested) scores[ACTION.hunt] = appetite * (pack ? 0.9 : 0.72);
    }

    if (senses.partner !== NONE) scores[ACTION.mate] = 0.5 + 0.12 * (1 - senses.partnerAt / BREEDING.call);
    else if (action[i] === ACTION.mate && pool.resolve(pool.mate[i]) >= 0) scores[ACTION.mate] = 0.55;
    else if (senses.match === NONE && (group[i] === 0 || groups.size[group[i]] < 2) && this.isSingle(s, i)) {
      scores[ACTION.mate] = BREEDING.loneliness * (1 - h);
    }

    scores[ACTION.follow] = this.belonging(s, i, x[i], y[i]);

    scores[action[i]] += scores[action[i]] > 0 ? MIND.hysteresis : 0;
    let best = 0;
    for (let a = 1; a < scores.length; a++) if (scores[a] > scores[best]) best = a;
    return best;
  }

  /** A healthy hunter does not run from another one that is no bigger: bears ignore wolves. */
  private standsGround(s: Sim, i: number, threat: number): boolean {
    const { pool } = s.animals;
    return IS_PREDATOR[pool.species[i]] === 1 && pool.health[i] > 0.5 && DEFS[pool.species[i]].mass >= DEFS[pool.species[threat]].mass;
  }

  /** The young stay with their mother, the herd with its leader. */
  private belonging(s: Sim, i: number, x: number, y: number): number {
    const { pool, groups } = s.animals;
    const def = DEFS[pool.species[i]];
    if (pool.age[i] < def.maturity) {
      const mother = pool.resolve(pool.mother[i]);
      if (mother >= 0 && pool.state[mother] !== STATE.dead) {
        const d = Math.hypot(pool.x[mother] - x, pool.y[mother] - y);
        return d > 1.6 ? Math.min(0.8, 0.3 + 0.05 * d) : 0.1;
      }
    }
    const g = pool.group[i];
    if (g === 0 || def.social === 0 || groups.size[g] < 2) return 0;
    const away = Math.hypot(groups.x[g] - x, groups.y[g] - y) - groupRadius(groups.size[g]);
    // An empty stomach is stronger than the herd.
    return away > 0 ? Math.min(0.72, 0.18 + 0.055 * away * def.social) * (1 - 0.6 * pool.hunger[i]) : 0;
  }

  /** Grown, not too old, and rested from the last litter. */
  isSingle(s: Sim, i: number): boolean {
    const { pool } = s.animals;
    return (
      pool.age[i] >= DEFS[pool.species[i]].maturity &&
      pool.age[i] < pool.life[i] * BREEDING.tooOld &&
      s.tick >= pool.cooldown[i] &&
      pool.state[i] !== STATE.dead
    );
  }

  /** Single, fed, in season and not busy with worse things. */
  isReady(s: Sim, i: number): boolean {
    const { pool } = s.animals;
    const def = DEFS[pool.species[i]];
    return (
      this.isSingle(s, i) &&
      pool.hunger[i] < BREEDING.maxHunger + (BREEDING.maxHungerRare - BREEDING.maxHunger) * s.ecology.rarity(pool.species[i]) &&
      def.mating[seasonOfTick(s.tick)] &&
      pool.state[i] < STATE.swim &&
      pool.state[i] !== STATE.flee
    );
  }
}
