import { BLIZZARD, METEOR, NP_NEAR, STRIKE, TORNADO } from '../engine/config';
import { dragonAt } from '../dragon/Dragon';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import { STATE } from '../sim/Creatures';
import { spotOf, strike } from '../sim/Strike';
import { isTall } from '../sim/Trees';
import { ANY_BRUSH, anyTile, area, eachTile } from './common';
import { GREAT_WAVE_POWER } from './greatWave';
import { TEMPEST } from './tempest';
import type { PowerDef } from './types';
import { UPHEAVAL } from './upheaval';

const meteorRadius = (size: number): number => Math.min(METEOR.max, METEOR.base + METEOR.perSize * size);

/** Lightning takes the highest way down: a dragon, else a tree, else a creature, else the bare ground. */
function highest(s: Sim, x: number, y: number): [x: number, y: number] {
  const { world, animals } = s;
  const { reach } = STRIKE;
  const dragon = dragonAt(s.dragons.list, x, y, NP_NEAR * 2);
  if (dragon) return [dragon.x, dragon.y];
  let best = Infinity;
  let spot: [number, number] = [x, y];
  for (let ty = Math.floor(y - reach); ty <= y + reach; ty++) {
    for (let tx = Math.floor(x - reach); tx <= x + reach; tx++) {
      if (!world.inside(tx, ty) || !isTall(world, ty * world.w + tx)) continue;
      const d = Math.hypot(tx + 0.5 - x, ty + 0.5 - y);
      if (d >= best || d > reach) continue;
      best = d;
      spot = spotOf(world, ty * world.w + tx);
    }
  }
  if (best < Infinity) return spot;
  const { pool } = animals;
  for (let i = 0; i < pool.count; i++) {
    if (pool.alive[i] === 0 || pool.state[i] === STATE.dead) continue;
    const d = Math.hypot(pool.x[i] - x, pool.y[i] - y);
    if (d >= best || d > reach) continue;
    best = d;
    spot = [pool.x[i], pool.y[i]];
  }
  return spot;
}

const blizzardRadius = (size: number): number => BLIZZARD.radius[0] + ((BLIZZARD.radius[1] - BLIZZARD.radius[0]) * (size - 1)) / 19;
const tornadoSize = (size: number): number => (size - 1) / 19;
const tornadoRadius = (size: number): number => TORNADO.radius[0] + (TORNADO.radius[1] - TORNADO.radius[0]) * tornadoSize(size);

const inWorld = ({ s }: { s: Sim }, x: number, y: number): boolean => s.world.at(x, y) >= 0;

export const DISASTERS: readonly PowerDef[] = [
  {
    id: 'fire', category: 'disasters', icon: 'fire', nameKey: 'power.fire', descKey: 'power.fire.desc',
    input: 'paint', brush: ANY_BRUSH, cursor: 'paint',
    canApply: (ctx) => anyTile(ctx, (i) => ctx.s.fire.flammability(ctx.s.world, i) > 0),
    preview: (ctx) => area(ctx, 'ember', (i) => ctx.s.fire.flammability(ctx.s.world, i) > 0),
    apply(ctx, sample) {
      const { s, stroke } = ctx;
      const { fire, effects, world } = s;
      let lit = 0;
      eachTile(ctx, (i) => {
        if (!stroke.fresh(i) || fire.flammability(world, i) <= 0) return;
        stroke.blaze ??= fire.open();
        if (!fire.ignite(s, i, stroke.blaze)) return;
        if (lit++ % 3 === 0) effects.burst('sparks', (i % world.w) + 0.5, ((i / world.w) | 0) + 0.5, 0.5);
      });
      if (lit > 0 && stroke.pace(sample.dt, 0.12)) effects.sound('ignite', sample.x, sample.y, 0.9);
    },
  },
  {
    id: 'lightning', category: 'disasters', icon: 'lightning', nameKey: 'power.lightning', descKey: 'power.lightning.desc',
    input: 'click', cursor: 'paint',
    canApply: inWorld,
    preview({ s, x, y, out }) {
      [out.x, out.y] = highest(s, x, y);
      out.shape = 'pick';
      out.tint = 'info';
    },
    apply({ s, later }, { x, y }) {
      const [tx, ty] = highest(s, x, y);
      s.effects.darken(STRIKE.darkenMs, tx, ty);
      later(STRIKE.darkenMs, () => strike(s, tx, ty));
    },
  },
  {
    id: 'meteor', category: 'disasters', icon: 'meteor', nameKey: 'power.meteor', descKey: 'power.meteor.desc',
    input: 'click', brush: { min: 1, max: 20, shapes: ['circle'] }, cursor: 'paint',
    gauge: (size) => ({ labelKey: 'gauge.crater', descKey: 'gauge.crater.desc', readout: t('gauge.crater.value', { n: Math.round(meteorRadius(size) * 2) }) }),
    canApply: inWorld,
    preview({ brush, out }) {
      out.shape = 'target';
      out.radius = meteorRadius(brush.size);
      out.tint = 'danger';
    },
    apply({ s, brush, pace, paused, say }, { x, y }) {
      s.meteors.call(x, y, meteorRadius(brush.size), pace);
      if (paused) say(t('label.paused'), x, y, 'gold');
    },
  },
  ...UPHEAVAL,
  {
    id: 'tornado', category: 'disasters', icon: 'tornado', nameKey: 'power.tornado', descKey: 'power.tornado.desc',
    input: 'click', brush: { min: 1, max: 20, shapes: ['circle'] }, cursor: 'paint',
    gauge: (size) => ({ labelKey: 'gauge.tornado', descKey: 'gauge.tornado.desc', readout: t('gauge.tornado.value', { n: Math.round(tornadoRadius(size) * 2) }) }),
    canApply: inWorld,
    preview({ brush, out }) {
      out.shape = 'target';
      out.radius = tornadoRadius(brush.size) * TORNADO.grip;
      out.tint = 'danger';
    },
    apply({ s, brush, paused, say }, { x, y }) {
      s.tornadoes.call(s, x, y, tornadoSize(brush.size));
      s.effects.burst('dustRing', x, y, 1);
      s.effects.sound('whoosh', x, y, 1.2, 0.6);
      if (paused) say(t('label.paused'), x, y, 'gold');
    },
  },
  {
    id: 'blizzard', category: 'disasters', icon: 'blizzard', nameKey: 'power.blizzard', descKey: 'power.blizzard.desc',
    input: 'click', brush: { min: 1, max: 20, shapes: ['circle'] }, cursor: 'paint',
    gauge: (size) => ({ labelKey: 'gauge.tornado', descKey: 'gauge.blizzard.desc', readout: t('gauge.tornado.value', { n: Math.round(blizzardRadius(size) * 2) }) }),
    canApply: ({ s }, x, y) => s.world.at(x, y) >= 0 && s.blizzards.list.length < BLIZZARD.most,
    preview({ brush, out }) {
      out.shape = 'target';
      out.radius = blizzardRadius(brush.size);
      out.tint = 'info';
    },
    apply({ s, brush, paused, say }, { x, y }) {
      s.blizzards.call(s, x, y, blizzardRadius(brush.size));
      s.effects.burst('snow', x, y, 2);
      s.effects.sound('blizzard', x, y);
      say(t(paused ? 'label.paused' : 'label.blizzard'), x, y, 'info');
    },
  },
  TEMPEST,
  GREAT_WAVE_POWER,
];
