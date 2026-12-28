import { FORCES, MEANDER, ROCKS, WATER } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { t, type StrKey } from '../engine/strings';
import { fallAt } from '../planet/Falls';
import { SEAM } from '../planet/Plates';
import { Relief } from '../planet/Relief';
import { downstream } from '../world/WorldGen';
import type { InspectorRow } from './model';

const SEAM_KEYS = ['whole', 'fold', 'rift', 'slip'] as const;
/** Centimeters a year that a tile per year stands for: a plate drifts as fast as fingernails grow. */
const CM_PER_TILE = 300;

export const compass = (x: number, y: number): string => t(`compass.${(Math.round(Math.atan2(y, x) / (Math.PI / 4)) + 8) % 8}` as StrKey);

/** How a river deals with the ground it runs over. */
export function riverRows(s: Sim, i: number): InspectorRow[] {
  const { world, planet: { crust } } = s;
  if (world.water[i] !== WATER.river) return [];
  const rock = crust.rockAt(world, i);
  const name = t(`rock.${ROCKS[rock].key}`);
  const falls = fallAt(world, i);
  if (falls > 0) return [{ label: t('inspect.fall'), value: t('inspect.fall.value', { n: Math.max(1, Math.round(falls * FORCES.meters)) }), why: t('inspect.fall.why', { rock: name.toLowerCase() }) }];
  const next = downstream(world, i);
  const flat = next >= 0 && Math.abs(world.height[i] - world.height[next]) <= MEANDER.slope;
  const size = world.flow[i] / s.kit.hydrology.riverThreshold();
  return [flat && size >= MEANDER.flow
    ? { label: t('inspect.bed'), value: t('inspect.bed.wander', { n: Relief.yearsToMove(rock, size) }), why: t('inspect.bed.wander.why') }
    : { label: t('inspect.bed'), value: t('inspect.bed.cut'), why: t('inspect.bed.cut.why', { rock: name }) }];
}

/** What a place is made of, and what the crust below it is about to do. */
export function crustRows(s: Sim, i: number): InspectorRow[] {
  const { world, planet: { crust } } = s;
  const rock = ROCKS[crust.rockAt(world, i)];
  const { map, tension } = crust;
  const c = crust.cellAt(i % world.w, (i / world.w) | 0);
  const seam = SEAM_KEYS[map.seam[c]];
  const plate = map.plates[map.plate[c]];
  const rows: InspectorRow[] = [{
    label: t('inspect.rock'),
    value: t(`rock.${rock.key}`),
    why: t('inspect.rock.why', {
      dense: rock.dense.toFixed(1),
      hard: t(rock.hard < 0.3 ? 'inspect.rock.soft' : rock.hard < 0.75 ? 'inspect.rock.firm' : 'inspect.rock.hard'),
      pores: t(rock.pores >= 1 ? 'inspect.rock.open' : 'inspect.rock.tight'),
    }),
  }];
  if (seam === 'whole') {
    rows.push({ label: t('inspect.plate'), value: t('inspect.plate.whole'), why: t('inspect.plate.whole.why', { way: compass(plate.vx, plate.vy), cm: Math.round(Math.hypot(plate.vx, plate.vy) * CM_PER_TILE) }) });
    return rows;
  }
  const mm = Math.max(1, Math.round(Math.abs(map.lift[c]) * FORCES.meters * 1000));
  const tense = Math.min(1, tension[c]);
  const last = crust.broke.get(c);
  const what = t(map.seam[c] === SEAM.slip ? 'inspect.plate.slip.why' : map.lift[c] < 0 ? 'inspect.plate.sink.why' : 'inspect.plate.fold.why', { mm });
  rows.push({
    label: t('inspect.plate'), value: t(`inspect.plate.${seam}`), bar: tense, tone: tense > 0.85 ? 'bad' : tense > 0.6 ? 'fair' : 'plain',
    why: `${t('inspect.plate.why', { n: Math.round(tense * 100), what })}${last === undefined ? '' : ` ${t('inspect.plate.last', { year: last })}`}`,
  });
  return rows;
}
