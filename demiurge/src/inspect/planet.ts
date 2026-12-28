import { FORCES, ROCKS } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { t, type StrKey } from '../engine/strings';
import { SEAM } from '../planet/Plates';
import type { InspectorRow } from './model';

const SEAM_KEYS = ['whole', 'fold', 'rift', 'slip'] as const;
/** Centimeters a year that a tile per year stands for: a plate drifts as fast as fingernails grow. */
const CM_PER_TILE = 300;

const compass = (x: number, y: number): string => t(`compass.${(Math.round(Math.atan2(y, x) / (Math.PI / 4)) + 8) % 8}` as StrKey);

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
