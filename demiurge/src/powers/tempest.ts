import { CYCLONE } from '../engine/config';
import { t } from '../engine/strings';
import { forceOf, radiusOf } from '../physics/Cyclones';
import type { PowerDef } from './types';

/** A great storm that is on its way to a place. */
export const TEMPEST: PowerDef = {
  id: 'tempest', category: 'disasters', icon: 'tempest', nameKey: 'power.tempest', descKey: 'power.tempest.desc',
  input: 'click', brush: { min: 1, max: 20, shapes: ['circle'] }, cursor: 'paint',
  gauge: (size) => ({ labelKey: 'gauge.tempest', descKey: 'gauge.tempest.desc', readout: t('gauge.tempest.value', { n: Math.round(radiusOf(size) * 2), f: Math.round(forceOf(size) * 100) }) }),
  canApply: ({ s }, x, y) => s.world.at(x, y) >= 0 && s.cyclones.list.length < CYCLONE.most,
  preview({ brush, out }) {
    out.shape = 'target';
    out.radius = radiusOf(brush.size);
    out.tint = 'danger';
  },
  apply({ s, brush, paused, say }, { x, y }) {
    if (!s.cyclones.call(s, x, y, brush.size)) return;
    s.effects.sound('tempest', x, y);
    if (paused) say(t('label.paused'), x, y, 'gold');
  },
};
