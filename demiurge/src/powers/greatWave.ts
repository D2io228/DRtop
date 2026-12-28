import { FORCES } from '../engine/config';
import { t } from '../engine/strings';
import { waveForce, waveHeight, waveLength } from '../physics/GreatWaves';
import type { PowerDef } from './types';

/** The bottom of the sea springs up below the hand. */
export const GREAT_WAVE_POWER: PowerDef = {
  id: 'greatWave', category: 'disasters', icon: 'greatWave', nameKey: 'power.greatWave', descKey: 'power.greatWave.desc',
  input: 'click', brush: { min: 1, max: 20, shapes: ['circle'] }, cursor: 'paint',
  gauge: (size) => ({ labelKey: 'gauge.greatWave', descKey: 'gauge.greatWave.desc', readout: t('gauge.greatWave.value', { n: Math.round(waveHeight(waveForce(size)) * FORCES.meters), m: Math.round(waveLength(waveForce(size)) * 2) }) }),
  canApply: ({ s }, x, y) => s.world.at(x, y) >= 0 && s.world.isDeep(s.world.at(x, y)),
  preview({ brush, out }) {
    out.shape = 'target';
    out.radius = waveLength(waveForce(brush.size));
    out.tint = 'danger';
  },
  apply({ s, brush, paused, say }, { x, y }) {
    // The rift lies across the way to the middle of the world, where the land is.
    const angle = Math.atan2(s.world.h / 2 - y, s.world.w / 2 - x) + Math.PI / 2;
    if (s.greatWaves.rise(s, x, y, waveForce(brush.size), 'god', angle) && paused) say(t('label.paused'), x, y, 'gold');
  },
};
