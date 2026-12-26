import { VOLCANO } from '../engine/config';
import { t } from '../engine/strings';
import { magnitudeOf, reachOf } from '../sim/Quakes';
import type { PowerDef } from './types';

/** Radius of the cone a brush of this size raises. */
export const coneOf = (size: number): number => VOLCANO.radius.base + VOLCANO.radius.perSize * size;

/** What comes from below. */
export const UPHEAVAL: readonly PowerDef[] = [
  {
    id: 'earthquake', category: 'disasters', icon: 'earthquake', nameKey: 'power.earthquake', descKey: 'power.earthquake.desc',
    input: 'click', brush: { min: 1, max: 20, shapes: ['circle'] }, cursor: 'paint',
    gauge: (size) => ({ labelKey: 'brush.quake', descKey: 'brush.quake.desc', readout: t('brush.quake.size', { size: magnitudeOf(size).toFixed(1), n: Math.round(reachOf(size)) }) }),
    canApply: ({ s }, x, y) => s.world.at(x, y) >= 0,
    preview({ brush, out }) {
      out.shape = 'target';
      out.radius = reachOf(brush.size);
      out.tint = 'danger';
    },
    apply({ s, brush, pace, paused, say }, { x, y }) {
      const { magnitude } = s.quakes.strike(s, x, y, brush.size, pace);
      say(paused ? t('label.paused') : t('label.quake', { size: magnitude.toFixed(1) }), x, y - 1, 'gold');
    },
  },
  {
    id: 'volcano', category: 'disasters', icon: 'volcano', nameKey: 'power.volcano', descKey: 'power.volcano.desc',
    input: 'click', brush: { min: 1, max: 20, shapes: ['circle'] }, cursor: 'paint',
    gauge: (size) => ({ labelKey: 'brush.volcano', descKey: 'brush.volcano.desc', readout: t('brush.volcano.size', { n: Math.round(coneOf(size) * 2) }) }),
    canApply: ({ s, brush }, x, y) => s.volcanoes.possible(s.world, x, y, coneOf(brush.size)),
    preview({ s, brush, x, y, out }) {
      // Over a sleeping volcano it shows which one would wake up.
      const old = s.volcanoes.at(x, y);
      if (old) [out.x, out.y] = [old.x, old.y];
      out.shape = 'target';
      out.radius = old?.radius ?? coneOf(brush.size);
      out.tint = 'ember';
    },
    apply({ s, brush, pace, paused, say }, { x, y }) {
      s.volcanoes.call(s, x, y, coneOf(brush.size), pace);
      if (paused) say(t('label.paused'), x, y, 'gold');
    },
  },
];
