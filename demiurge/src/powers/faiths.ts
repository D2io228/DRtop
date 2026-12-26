import { ADULT, FAITH, FIRST_RACE, isPerson, REVELATION } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import { STATE } from '../sim/Creatures';
import type { PowerDef } from './types';

/** The one who would hear a god speak at a place: grown up, awake to it, and no prophet yet. Returns the slot, or -1. */
export function hearerAt(s: Sim, x: number, y: number): number {
  if (s.faiths.living() >= FAITH.most) return -1;
  const { hash, pool } = s.animals;
  let best = -1;
  let near: number = REVELATION.reach;
  for (let row = hash.low(y, near); row <= hash.highY(y, REVELATION.reach); row++) {
    for (let cell = row * hash.cols + hash.low(x, REVELATION.reach); cell <= row * hash.cols + hash.highX(x, REVELATION.reach); cell++) {
      for (let k = hash.start[cell]; k < hash.start[cell + 1]; k++) {
        const { [k]: i } = hash.items;
        const race = pool.species[i] - FIRST_RACE;
        const far = Math.hypot(pool.x[i] - x, pool.y[i] - y);
        if (!isPerson(pool.species[i]) || far >= near || pool.alive[i] === 0 || pool.state[i] === STATE.dead || pool.age[i] < ADULT[race] || s.faiths.isProphet(s.folk.of(s, i))) continue;
        near = far;
        best = i;
      }
    }
  }
  return best;
}

/** A god speaks, and somebody listens. */
export const REVELATIONS: readonly PowerDef[] = [
  {
    id: 'revelation', category: 'peoples', icon: 'revelation', nameKey: 'power.revelation', descKey: 'power.revelation.desc',
    input: 'click', cursor: 'paint',
    canApply: ({ s }, x, y) => hearerAt(s, x, y) >= 0,
    preview({ s, x, y, out }) {
      const i = hearerAt(s, x, y);
      out.shape = 'pick';
      out.tint = 'gold';
      if (i < 0) return;
      out.x = s.animals.pool.x[i];
      out.y = s.animals.pool.y[i] - 0.4;
    },
    apply({ s, say }, { x, y }) {
      const i = hearerAt(s, x, y);
      if (i < 0) return;
      const { pool } = s.animals;
      const p = s.folk.of(s, i);
      s.effects.beam(pool.x[i], pool.y[i], -1);
      s.effects.sound('revelation', pool.x[i], pool.y[i]);
      s.faiths.arise(s, i, 'revelation', s.faiths.get(p.faith));
      say(t('label.revelation', { name: p.name }), pool.x[i], pool.y[i] - 3.2, 'gold');
    },
  },
];
