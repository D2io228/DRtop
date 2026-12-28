import { FALLS, LOOSEN } from '../engine/config';
import { t } from '../engine/strings';
import type { PowerDef } from './types';

const reachOf = (size: number): number => LOOSEN.radius[0] + ((LOOSEN.radius[1] - LOOSEN.radius[0]) * (size - 1)) / 19;

/** Where it would run, filled anew for every preview. */
const course = { x: 0, y: 0, toX: 0, toY: 0, kind: 0 };

/** What lies loose on a slope comes down: snow, rock or earth, whatever is there. */
export const SLIDE_POWER: PowerDef = {
  id: 'slide', category: 'nature', icon: 'slide', nameKey: 'power.slide', descKey: 'power.slide.desc',
  input: 'click', brush: { min: 1, max: 20, shapes: ['circle'] }, cursor: 'paint',
  gauge: (size) => ({ labelKey: 'gauge.slide', descKey: 'gauge.slide.desc', readout: t('gauge.slide.value', { n: Math.round(reachOf(size) * 2) }) }),
  canApply: ({ s, brush }, x, y) => s.world.at(x, y) >= 0 && s.slopes.forecast(s, x, y, reachOf(brush.size), course),
  preview({ s, brush, x, y, out }) {
    out.shape = 'target';
    out.radius = reachOf(brush.size);
    out.tint = 'danger';
    if (!s.slopes.forecast(s, x, y, out.radius, course)) return;
    out.toX = course.toX;
    out.toY = course.toY;
  },
  apply({ s, brush, paused, say }, { x, y }) {
    const radius = reachOf(brush.size);
    if (!s.slopes.forecast(s, x, y, radius, course) || !s.slopes.loosen(s, x, y, radius)) return;
    say(t(paused ? 'label.paused' : `label.slide.${FALLS[course.kind]}`), x, y, paused ? 'gold' : 'danger');
  },
};
