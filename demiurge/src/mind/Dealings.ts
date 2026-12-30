import { mannerOf } from '../culture/Customs';
import { MIND_OF, REMEMBER } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { blame, recall } from './Recall';
import { leansTo } from './Temper';
import { isRival, tieOf, warm } from '../folk/Ties';
import type { Person } from '../folk/Person';
import { bladeOf } from '../civ/Combat';
import { knob } from '../politics/State';
import { wrong } from '../society/Order';

/** Two have met. Now and then one helps the other, takes them in, or raises a hand against them: it depends on what they are like. */
export function deal(s: Sim, i: number, j: number, a: Person, b: Person): void {
  const { pool } = s.animals;
  const tie = tieOf(a, b.id);
  if (tie && isRival(tie)) return quarrel(s, i, j, a, b);
  const heart = leansTo(a, 'empathy');
  const need = Math.max(pool.hunger[j], 1 - pool.health[j], pool.home[j] === 0 ? 0.8 : 0, pool.lonely[j] * 0.6);
  if (need > 0.45 && s.rng.float() < MIND_OF.help * (1 + heart * 2)) {
    pool.lonely[j] = Math.max(0, pool.lonely[j] - 0.3);
    pool.health[j] = Math.min(1, pool.health[j] + 0.1);
    recall(s, b, 'helped', a.name, a.id);
    return warm(s, a, b, REMEMBER.helped, 'help');
  }
  const guile = leansTo(a, 'greed') - heart - leansTo(a, 'loyalty') * 0.5;
  if (guile > 0.1 && s.rng.float() < MIND_OF.fraud * guile * 3 * orderAt(s, i)) {
    recall(s, b, 'cheated', a.name, a.id);
    s.clans.between(s, a, b, 'fraud');
    wrong(s, s.cities.get(pool.city[i]), 'fraud');
    warm(s, a, b, REMEMBER.cheated, 'fraud');
  }
}

/** Laws and judges keep people from what they would do otherwise. */
function orderAt(s: Sim, i: number): number {
  const c = s.cities.get(s.animals.pool.city[i]);
  return c ? knob(c, 'crime') : 1;
}

/** Rivals with hot blood come to blows, and seldom one of them does not get up again. */
function quarrel(s: Sim, i: number, j: number, a: Person, b: Person): void {
  const { pool } = s.animals;
  const blood = b.memories.some(({ who }) => who === a.id) || a.memories.some(({ who }) => who === b.id) ? 2 : 1;
  const heat = 0.5 + leansTo(a, 'aggression') * 2;
  if (heat <= 0 || pool.army[i] !== 0 || pool.army[j] !== 0 || s.rng.float() > MIND_OF.blows * heat * blood * orderAt(s, i) * mannerOf(s, a, 'blows')) return;
  strike(s, i, j, a, b);
}

/** A blow, and what comes of it. */
export function strike(s: Sim, i: number, j: number, a: Person, b: Person): void {
  const { pool } = s.animals;
  s.effects.sound('quarrel', pool.x[i], pool.y[i], 1, 0.8);
  s.effects.burst('anger', pool.x[i], pool.y[i], 1, 1.1);
  recall(s, b, 'struck', a.name, a.id);
  warm(s, a, b, MIND_OF.struck, 'blood');
  s.animals.hurt(s, j, MIND_OF.blow * s.rng.range(0.5, 1.5) * Math.min(2, bladeOf(s, i) / Math.max(0.01, bladeOf(s, j))), 'slain');
  wrong(s, s.cities.get(pool.city[i]), b.died < 0 ? 'blow' : 'killing');
  if (b.died < 0) return s.clans.between(s, a, b, 'blow');
  blame(s, b, a);
  s.clans.between(s, a, b, 'blood');
  s.events.emit('person.slew', 2, { person: a.id, name: a.name, other: b.name, otherId: b.id, race: a.race, city: s.cities.get(pool.city[i])?.name ?? '' }, pool.x[i], pool.y[i]);
}
