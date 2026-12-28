import { BODY, LOADS, LOOSE, ROAD, THINGS } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import { bearing } from '../physics/Loads';
import { KIND, type Loose } from '../physics/Loose';
import { onBridge } from '../physics/Wading';
import type { InspectorRow } from './model';
import { percent } from './tile';

const TONS = 0.064;
const { gravity: GRAVITY } = BODY;
/** Slope at which a body that the ground holds with this force begins to move, in degrees. */
const holds = (force: number): number => Math.round((Math.atan((force * LOOSE.hold) / GRAVITY) * 180) / Math.PI);

/** What stands on a bridge or on ice, and what it would take to break it. */
export function loadRows(s: Sim, i: number): InspectorRow[] {
  const most = bearing(s.world, i);
  if (most === Infinity) return [];
  const load = s.loads.on(i);
  const share = Math.min(1, load / most);
  const bridge = onBridge(s.world, i);
  return [{
    label: t('inspect.bears'), value: t('inspect.bears.value', { n: (load * TONS).toFixed(1), most: (most * TONS).toFixed(1) }), bar: share, tone: share > LOADS.creaks ? 'bad' : 'plain',
    why: bridge ? t('inspect.bears.bridge', { kind: t(s.world.road[i] === ROAD.stone ? 'inspect.bears.stone' : 'inspect.bears.wood') }) : t('inspect.bears.ice'),
  }];
}

/** What a loose body is like: how it swims, breaks, rolls and bounces. */
export function bodyRows(p: Loose, i: number): InspectorRow[] {
  const { [i]: kind } = p.kind;
  const { [kind]: density } = KIND.density;
  const { [kind]: breaks } = KIND.breaks;
  const rolls = KIND.roll[kind] < KIND.slide[kind] || THINGS[kind] === 'boulder';
  return [
    { label: t('thing.floats'), value: density < 1 ? t('thing.floats.yes', { n: percent(density) }) : t('thing.floats.no', { n: density.toFixed(1) }) },
    { label: t('thing.strength'), value: breaks === 0 ? t('thing.strength.tough') : t('thing.strength.breaks', { n: Math.round(breaks) }) },
    { label: t('thing.friction'), value: t(rolls ? 'thing.friction.rolls' : 'thing.friction.slides', { n: holds(KIND.roll[kind]) }) },
    { label: t('thing.bounce'), value: percent(KIND.bounce[kind]), bar: KIND.bounce[kind], tone: 'plain', why: t('thing.bounce.why') },
  ];
}
