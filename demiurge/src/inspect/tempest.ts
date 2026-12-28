import { CYCLONE } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import type { InspectorModel, InspectorRow } from './model';
import { comingFrom } from './weather';

/** The great storm over a place: how far its eye is, where it goes, and what feeds it. */
export function tempestSections(s: Sim, i: number): InspectorModel['sections'][number][] {
  if (s.cyclones.list.length === 0) return [];
  const [x, y] = [(i % s.world.w) + 0.5, Math.floor(i / s.world.w) + 0.5];
  const c = s.cyclones.over(x, y);
  if (!c) return [];
  const [dx, dy] = [c.x - x, c.y - y];
  const away = Math.hypot(dx, dy);
  const { vx, vy } = c.front;
  // The quarter it goes to is the one it would come from if it went the other way.
  const to = comingFrom(-vx, -vy);
  const eye: InspectorRow = away < c.radius * CYCLONE.eye
    ? { label: t('inspect.tempest.eye'), value: t('inspect.tempest.eye.here'), tone: 'plain', why: t('inspect.tempest.eye.here.why') }
    : { label: t('inspect.tempest.eye'), value: t('inspect.tempest.eye.away', { n: Math.round(away) }), why: t(dx * vx + dy * vy < 0 ? 'inspect.tempest.eye.coming' : 'inspect.tempest.eye.leaving', { to }) };
  const why = t(c.warm > c.land && c.warm > 0.4 ? 'inspect.tempest.fed' : c.land > 0.4 ? 'inspect.tempest.starved' : 'inspect.tempest.cooled');
  return [{
    label: t('inspect.tempest', { storm: c.name }),
    rows: [eye, { label: t('inspect.tempest.force'), value: t('inspect.tempest.force.value', { n: Math.round(c.force * 100) }), bar: Math.min(1, c.force / 2), tone: 'bad', why }],
  }];
}
