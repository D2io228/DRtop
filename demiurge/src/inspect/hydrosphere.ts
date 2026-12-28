import { AQUIFER, FORCES, TICKS_PER_YEAR, TIDE, WATER } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import { tideAt, totalOf } from '../planet/Hydrosphere';
import { streamAt } from '../planet/Whirlpools';
import type { Push } from '../physics/Push';
import type { InspectorRow } from './model';
import { compass } from './planet';

const push: Push = { x: 0, y: 0 };

const meters = (n: number): string => (Math.abs(n) * FORCES.meters).toFixed(1);
const share = (part: number, all: number): string => {
  const n = (part / Math.max(1e-9, all)) * 100;
  return n >= 10 ? `${Math.round(n)}` : n.toFixed(1);
};

/** The level of the sea, where the rest of the water is, and the tide at this moment. */
export function seaRows(s: Sim, i: number): InspectorRow[] {
  if (s.world.water[i] !== WATER.ocean) return [];
  const { books, level } = s.planet.sea;
  const all = totalOf(books);
  const now = tideAt(s.tick);
  const rises = tideAt(s.tick + 2) > now;
  return [
    ...streamRows(s, (i % s.world.w) + 0.5, ((i / s.world.w) | 0) + 0.5),
    {
      label: t('inspect.sea.level'),
      value: Math.abs(level) * FORCES.meters < 0.1 ? t('inspect.sea.same') : t(level > 0 ? 'inspect.sea.up' : 'inspect.sea.down', { n: meters(level) }),
      why: t('inspect.sea.level.why', { sea: share(books.sea, all), ice: share(books.ice, all), ground: share(books.ground, all), land: share(books.lakes + books.soil + books.snow, all) }),
    },
    {
      label: t('inspect.tide'),
      value: t(rises ? 'inspect.tide.flood' : 'inspect.tide.ebb', { n: meters(now) }),
      bar: (now / TIDE.height + 1) / 2,
      why: t('inspect.tide.why', { n: (TICKS_PER_YEAR / TIDE.ticks).toFixed(1) }),
    },
  ];
}

function streamRows(s: Sim, x: number, y: number): InspectorRow[] {
  streamAt(s, x, y, push);
  const speed = Math.hypot(push.x, push.y);
  const warm = s.kit.climate.currents.heatAt(x, y);
  const rows: InspectorRow[] = [{
    label: t('inspect.stream'),
    value: speed < 0.06 ? t('inspect.stream.still') : t('inspect.stream.value', { n: speed.toFixed(1), way: compass(push.x, push.y) }),
    why: Math.abs(warm) < 0.8 ? t('inspect.stream.even') : t(warm > 0 ? 'inspect.stream.warm' : 'inspect.stream.cold', { n: Math.round(Math.abs(warm)) }),
  }];
  const whirl = s.planet.whirlpools.at(x, y);
  if (whirl) rows.unshift({ label: t('inspect.whirl'), value: t('inspect.whirl.value', { n: Math.round(whirl.radius * 2 * FORCES.meters * 0.1) }), why: t('inspect.whirl.why') });
  return rows;
}

/** What a well would find here, and the ice above. */
export function groundRows(s: Sim, i: number): InspectorRow[] {
  const { world, planet: { glaciers } } = s;
  if (world.water[i] === WATER.ocean) return [];
  const fill = world.groundAt(i);
  const rows: InspectorRow[] = [{
    label: t('inspect.wells'),
    value: t(fill > 0.72 ? 'inspect.wells.full' : fill > 0.38 ? 'inspect.wells.usual' : fill > 0.18 ? 'inspect.wells.low' : 'inspect.wells.dry'),
    bar: fill,
    tone: fill > 0.38 ? 'good' : fill > 0.18 ? 'fair' : 'bad',
    why: t('inspect.wells.why', { n: Math.round((AQUIFER.feeds[0] + AQUIFER.feeds[1] * fill) * 100) }),
  }];
  const ice = glaciers.over(world, i);
  if (ice > 0.0005) rows.push({ label: t('inspect.glacier'), value: t('inspect.glacier.value', { n: Math.max(1, Math.round(ice * FORCES.meters)) }), why: t('inspect.glacier.why') });
  return rows;
}
