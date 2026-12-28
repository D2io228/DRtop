import { ROCKS, WATER } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import { firmnessAt } from '../planet/Firmness';
import { hazardsAt, PERILS } from '../planet/Hazards';
import type { InspectorRow } from './model';
import { percent } from './tile';

/** Chances below this are not worth a word. */
const LEAST = 0.03;
const NAMED = 3;
const chances = new Float32Array(PERILS.length);

/** How firm a place is, and what may strike it. */
export function perilRows(s: Sim, i: number): InspectorRow[] {
  const { world } = s;
  const rows: InspectorRow[] = [];
  if (world.water[i] === WATER.none) {
    const firm = firmnessAt(world, i);
    rows.push({ label: t('inspect.firm'), value: percent(firm), bar: firm, tone: firm < 0.3 ? 'bad' : firm < 0.5 ? 'fair' : 'good', why: t('inspect.firm.why', { rock: t(`rock.${ROCKS[world.rock[i]].key}`) }) });
  }
  const risk = hazardsAt(s, i, chances);
  if (risk < LEAST) return rows;
  const list = PERILS.map((peril, k) => ({ peril, chance: chances[k] }))
    .filter(({ chance }) => chance >= LEAST)
    .sort((a, b) => b.chance - a.chance)
    .slice(0, NAMED)
    .map(({ peril, chance }) => t('inspect.perils.one', { peril: t(`peril.${peril}`), n: percent(Math.min(0.99, chance)) }))
    .join(', ');
  rows.push({ label: t('inspect.perils'), value: t('inspect.perils.value', { n: percent(risk) }), bar: risk, tone: risk < 0.25 ? 'good' : risk < 0.55 ? 'fair' : 'bad', why: t('inspect.perils.why', { list }) });
  return rows;
}
