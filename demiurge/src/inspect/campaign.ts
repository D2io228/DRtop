import { ARM, CAMPAIGN, ERAS, LORE } from '../engine/config';
import { yearOf } from '../engine/Calendar';
import type { Sim } from '../engine/Sim';
import { t, type StrKey } from '../engine/strings';
import type { Kingdom } from '../civ/Kingdoms';
import type { Army } from '../war/Army';
import { countArms } from '../war/Arms';
import { weighDesertion } from '../war/Campaigns';
import { breakdown } from './breakdown';
import type { InspectorModel, InspectorRow } from './model';
import { lasted } from './teller';

/** What this host carries, what it lives on, and what speaks for walking home. */
export function campaignRows(s: Sim, army: Army): InspectorRow[] {
  const k = s.kingdoms.get(army.kingdom);
  if (!k || army.prey !== 0) return [];
  const arms = countArms(s, army.id);
  const kinds = [
    arms.riders > 0 ? t('inspect.arms.riders', { n: arms.riders }) : '', arms.pikes > 0 ? t('inspect.arms.pikes', { n: arms.pikes }) : '',
    arms.guns > 0 ? t('inspect.arms.guns', { n: arms.guns, shots: arms.shots }) : '',
  ].filter((word) => word !== '');
  const rows: InspectorRow[] = [{ label: t('inspect.arms'), value: t(`arms.${ERAS[k.ages[LORE.war]].key}`), why: [...kinds, t('inspect.arms.why')].join('. ') }];
  const lot = s.campaigns.of(army.id);
  if (!lot) return rows;
  const share = `${Math.round(lot.line * 100)} %`;
  rows.push({
    label: t('inspect.line'), value: share, bar: lot.line, tone: lot.line > 0.6 ? 'good' : lot.line > 0.25 ? 'fair' : 'bad',
    why: lot.from === '' ? t('inspect.line.none') : lot.cut !== '' ? t('inspect.line.cut', { name: lot.cut, from: lot.from }) : t('inspect.line.why', { from: lot.from, share }),
  });
  if (k.ages[LORE.economy] < CAMPAIGN.paid) rows.push({ label: t('inspect.pay'), value: t('inspect.pay.none'), why: t('inspect.pay.none.why') });
  else rows.push({ label: t('inspect.pay'), value: lot.owed < 0.15 ? t('inspect.pay.good') : t('inspect.pay.owed', { time: lasted(lot.owed) }), tone: lot.owed < 0.15 ? 'good' : lot.owed < 0.8 ? 'fair' : 'bad', why: t('inspect.pay.why', { n: Math.round(lot.paid) }) });
  if (lot.sick + lot.dead > 0) rows.push({ label: t('inspect.sick'), value: String(lot.sick), tone: lot.sick > army.people * 0.15 ? 'bad' : 'fair', why: t('inspect.sick.why', { dead: lot.dead }) });
  if (lot.left > 0) rows.push({ label: t('inspect.deserted'), value: String(lot.left), tone: 'bad', why: t('inspect.deserted.why') });
  const desert = breakdown('', weighDesertion(s, k, army, lot), (key): StrKey => `desert.${key}`);
  rows.push({ label: t('inspect.desert'), value: desert.sum, tone: desert.sum.startsWith('+') ? 'bad' : 'good', why: desert.items.slice(0, 5).map(({ label, points }) => `${label} ${points}`).join(' · ') });
  return rows;
}

/** Somebody who was led away after a battle. */
export function captiveSection(s: Sim, i: number): InspectorModel['sections'] {
  const one = s.captives.of(s, i);
  const town = one && s.cities.get(one.town);
  if (!one || !town) return [];
  const level = s.cities.get(s.animals.pool.city[i])?.level ?? 1;
  return [{ label: t('inspect.captive'), rows: [{ label: t('inspect.captive'), value: town.name, tone: 'bad', why: t('inspect.captive.why', { name: town.name, year: yearOf(one.since) + 1, price: Math.round(one.price * level) }) }] }];
}

/** Captives in the towns of a crown, and those of its own who wait far away. */
export function captiveRows(s: Sim, k: Kingdom): InspectorRow[] {
  const [here, ours] = [s.captives.list.filter(({ by }) => by === k.id).length, s.captives.list.filter(({ from }) => from === k.id).length];
  const rows: InspectorRow[] = [];
  if (here > 0) rows.push({ label: t('inspect.captives'), value: t('inspect.captives.here', { n: here }), why: t('inspect.captives.here.why') });
  if (ours > 0) rows.push({ label: t('inspect.captives'), value: t('inspect.captives.ours', { n: ours }), why: t('inspect.captives.ours.why'), tone: 'bad' });
  return rows;
}

/** The weapon in somebody's hands. */
export const weaponOf = (s: Sim, i: number): StrKey => {
  const arm = s.animals.pool.arm[i];
  return (arm & ARM.gun) !== 0 ? 'inspect.army.gun' : (arm & ARM.bow) !== 0 ? 'inspect.army.bow' : (arm & ARM.horse) !== 0 ? 'inspect.army.lance' : (arm & ARM.pike) !== 0 ? 'inspect.army.pike' : 'inspect.army.blade';
};
