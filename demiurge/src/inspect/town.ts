import { t } from '../engine/strings';
import type { City } from '../civ/City';
import { quartersOf } from '../town/Quarters';
import type { InspectorRow } from './model';
import { signed } from './stores';
import { percent, tone } from './tile';

/** What public buildings do for the people of a town. */
export function lifeRows(c: City): InspectorRow[] {
  return (['clean', 'care', 'joy', 'pride'] as const).map((key) => ({ label: t(`inspect.life.${key}`), value: percent(c[key]), bar: c[key], tone: tone(c[key] * (key === 'clean' ? 1 : 1.6)), why: t(`inspect.life.${key}.why`) }));
}

/** Its quarters, and what spoke for the place when the first fire was lit. */
export function placeRows(c: City): InspectorRow[] {
  const rows: InspectorRow[] = [];
  const list = quartersOf(c);
  if (list.length > 1) rows.push({ label: t('inspect.quarters'), value: list.map(({ key, n }) => `${t(`quarter.${key}`)} ${n}`).join(' · '), why: t('inspect.quarters.why') });
  const reasons = c.site.filter(({ points }) => Math.abs(points) >= 0.015).sort((a, b) => Math.abs(b.points) - Math.abs(a.points)).slice(0, 6);
  for (const { key, points } of reasons) rows.push({ label: t(`site.${key}`), value: signed(points * 100), tone: points > 0 ? 'good' : 'bad' });
  return rows;
}
