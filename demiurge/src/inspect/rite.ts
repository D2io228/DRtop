import { TENETS } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import type { City } from '../civ/City';
import { RITE, riteOf, templeOf } from '../civ/trades/priest';

/** Where a priest stands between plaza and temple, or on a mission. */
export function rite(s: Sim, i: number, city: City): string {
  const { pool } = s.animals;
  const stage = riteOf(pool.strokes[i]);
  const goal = s.cities.get(pool.spot[i]);
  const away = goal && goal !== city;
  if (stage === RITE.preach) {
    const tenets = s.faiths.get(s.folk.of(s, i).faith)?.tenets ?? [];
    const tenet = tenets[Math.floor(s.tick / 40) % Math.max(1, tenets.length)];
    return tenet === undefined ? t('mind.work.priest') : t('mind.work.priest.preach', { tenet: t(`tenet.${TENETS[tenet]}`).toLowerCase() });
  }
  if (stage === RITE.pray) return t('mind.work.priest.pray');
  if (stage === RITE.back) return away ? t('mind.work.priest.return') : t(templeOf(city) ? 'mind.work.priest.back' : 'mind.work.priest.home');
  return away ? t('mind.work.priest.mission', { city: goal.name, n: Math.max(1, Math.round(Math.hypot(goal.x - pool.x[i], goal.y - pool.y[i]))) }) : t('mind.work.priest');
}
