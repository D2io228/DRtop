import { RELATION, RELATIONS, type ErrandKey } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { t, type StrKey } from '../engine/strings';
import type { Kingdom } from '../civ/Kingdoms';
import { COURT, type Errand } from '../realm/Envoys';
import { opinionOf, opinions, type Reason } from '../realm/Opinions';
import type { InspectorRow, Tone } from './model';

/** "+12" or "−3". */
export const points = (n: number): string => `${n < 0 ? '−' : '+'}${Math.abs(Math.round(n))}`;

export const feeling = (n: number): Tone => (n >= 12 ? 'good' : n > -18 ? 'fair' : 'bad');

/** Reasons in one line, the weightiest first: "Their people +16 · Shared border −9". */
export function spell<K extends string>(reasons: ReadonlyArray<Reason<K>>, word: (key: K) => StrKey): string {
  if (reasons.length === 0) return t('opinion.none');
  return [...reasons].sort((a, b) => Math.abs(b.points) - Math.abs(a.points)).map((r) => t('opinion.item', { reason: t(word(r.key)), points: points(r.points) })).join(' · ');
}

/** The word for what binds `k` to `o`, as `k` would say it. */
export function bondWord(s: Sim, k: Kingdom, o: Kingdom): 'lord' | (typeof RELATIONS)[number] {
  const bond = s.diplomacy.bond(k.id, o.id);
  if (bond?.kind === RELATION.vassal) return bond.lord === k.id ? 'vassal' : 'lord';
  return RELATIONS[bond?.kind ?? RELATION.peace];
}

/** What a kingdom thinks of all the others it knows, and why. */
export function relationRows(s: Sim, k: Kingdom): InspectorRow[] {
  const rows: InspectorRow[] = [];
  for (const o of s.kingdoms.list) {
    if (!o.proclaimed || !k.met.has(o.id)) continue;
    const sum = opinionOf(s, k, o);
    rows.push({
      label: o.name, value: t('inspect.relations.value', { relation: t(`relation.${bondWord(s, k, o)}`), points: points(sum) }),
      bar: (sum + 100) / 200, tone: feeling(sum), why: spell(opinions(s, k, o), (key) => `opinion.${key}`),
    });
  }
  if (rows.length === 0) rows.push({ label: t('inspect.relations.none'), value: t('inspect.relations.none.value'), why: t('inspect.relations.none.why') });
  const errand = s.envoys.of(k.id);
  if (errand) rows.push({ label: t('inspect.relations.envoy'), value: '', why: mission(errand) });
  return rows;
}

const WORDS: Record<ErrandKey, StrKey> = {
  trade: 'mind.errand.trade', alliance: 'mind.errand.alliance', vassal: 'mind.errand.vassal', gift: 'mind.errand.gift', insult: 'mind.errand.insult', tribute: 'mind.errand.tribute', end: 'mind.errand.end',
};

/** What an envoy is about, in their own words. */
export function mission({ kind, stage, toName: name, yes }: Errand): string {
  if (stage === COURT.waits) return t('mind.errand.waits', { name });
  if (stage === COURT.speaks) return t('mind.errand.speaks', { name });
  if (stage === COURT.out) return t(WORDS[kind], { name });
  if (yes === null || !(kind === 'trade' || kind === 'alliance' || kind === 'vassal')) return t('mind.errand.back', { name });
  return t(yes ? 'mind.errand.yes' : 'mind.errand.no');
}
