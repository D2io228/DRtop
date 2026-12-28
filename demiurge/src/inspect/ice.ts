import { ICE } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import { freezesAt } from '../physics/Ice';
import type { InspectorRow } from './model';

/** The ice on a tile of water: how thick it is, whether it carries anybody, and whether it grows. */
export function iceRows(s: Sim, i: number): InspectorRow[] {
  const { world, seasons } = s;
  const { [i]: thick } = world.ice;
  if (thick === 0) return [];
  const grows = seasons.airAt(world, i) < freezesAt(world, i);
  const firm = thick >= ICE.bears;
  return [{
    label: t('inspect.ice'), value: t('inspect.ice.value', { n: Math.max(1, Math.round(thick * ICE.cm)) }), bar: Math.min(1, thick / 255), tone: firm ? 'plain' : 'bad',
    why: `${t(firm ? 'inspect.ice.firm' : 'inspect.ice.thin')} ${t(grows ? 'inspect.ice.grows' : 'inspect.ice.melts')}`,
  }];
}
