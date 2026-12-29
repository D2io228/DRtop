import { GOOD, SHIPS, VEHICLES } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import type { City } from '../civ/City';
import { stallsOf } from '../civ/Supply';
import { AFLOAT } from '../sea/Fleet';
import type { InspectorRow } from './model';

const whole = (n: number): string => String(Math.floor(n));

/** Horses, carts and ships of a town; nothing while it has none of them. */
export function transportSection(s: Sim, c: City): Array<{ label: string; rows: InspectorRow[] }> {
  const rows: InspectorRow[] = [];
  const stalls = stallsOf(c);
  if (stalls > 0) {
    rows.push({
      label: t('inspect.horses'), value: t('inspect.horses.value', { horses: whole(c.stock[GOOD.horses]), foals: whole(c.foals) }), bar: Math.min(1, (c.stock[GOOD.horses] + c.foals) / stalls),
      tone: c.mettle < 0.5 ? 'bad' : undefined, why: t('inspect.horses.why', { stalls, kept: t(c.mettle < 0.5 ? 'inspect.horses.thin' : 'inspect.horses.well') }),
    });
  }
  if (c.stock[GOOD.carts] >= 1) rows.push({ label: t('inspect.carts'), value: whole(c.stock[GOOD.carts]), why: t('inspect.carts.why') });
  const { fleet } = s.boats;
  const models = new Map<number, number>();
  for (let b = 0; b < fleet.count; b++) if (fleet.alive[b] === 1 && fleet.city[b] === c.id && fleet.state[b] !== AFLOAT.sink) models.set(fleet.model[b], (models.get(fleet.model[b]) ?? 0) + 1);
  if (models.size > 0) rows.push({ label: t('inspect.boats'), value: [...models].map(([model, n]) => `${t(`ship.${SHIPS[model].key}`)} ${n}`).join(' · ') });
  return rows.length > 0 ? [{ label: t('inspect.transport'), rows }] : [];
}

/** The horse somebody rides, or the train they travel with. */
export function mountRows(s: Sim, i: number): InspectorRow[] {
  const caravan = s.trade.caravans.of(s, i);
  const rows: InspectorRow[] = [];
  if (s.animals.pool.mount[i] !== 0) rows.push({ label: t('inspect.mount'), value: t('inspect.mount.value'), why: t('inspect.mount.why') });
  if (caravan && caravan.beasts > 0) rows.push({ label: t('inspect.vehicle'), value: `${t(`inspect.vehicle.${VEHICLES[caravan.vehicle].key}`)} ${caravan.beasts}` });
  return rows;
}
