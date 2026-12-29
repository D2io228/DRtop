import { PACTS, RELATION, RELATIONS, type CauseKey, type ErrandKey } from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { Stance } from '../engine/snapshot';
import { t, type StrKey } from '../engine/strings';
import type { Kingdom } from '../civ/Kingdoms';
import { COURT, type Errand } from '../realm/Envoys';
import { weighWar, type WarKey } from '../realm/Causes';
import { mightOf } from '../realm/Might';
import { opinions, sumOf } from '../realm/Opinions';
import { weigh, type PactKey } from '../realm/Terms';
import { breakdown, type Breakdown } from './breakdown';

export type RelationState = (typeof RELATIONS)[number] | 'lord';

/** Another kingdom as one of them sees it. */
export interface RelationView {
  readonly id: number;
  readonly name: string;
  readonly race: number;
  readonly color: number;
  readonly state: RelationState;
  /** What each thinks of the other: this one first. */
  readonly opinions: readonly [Breakdown, Breakdown];
  /** What stands between them. */
  readonly why: string;
  /** The next pact they could agree on, as the one who offers it and the one who answers see it, and whether there will be war. */
  readonly next: readonly Breakdown[];
}

/** The word for what binds `k` to `o`, as `k` would say it. */
export function stateOf(s: Sim, k: Kingdom, o: Kingdom): RelationState {
  const bond = s.diplomacy.bond(k.id, o.id);
  if (bond?.kind === RELATION.vassal) return bond.lord === k.id ? 'vassal' : 'lord';
  return RELATIONS[bond?.kind ?? RELATION.peace];
}

/** On the map: what the land of `o` is to `k`. */
export const stanceTo = (s: Sim, k: Kingdom, o: Kingdom): Stance => (o === k ? 'own' : k.met.has(o.id) ? stateOf(s, k, o) : 'unknown');

/** Friends stand at the top of the list, enemies at the end. */
const RANK: Record<RelationState, number> = { crowns: 5, alliance: 4, defense: 3, guarantee: 3, lord: 3, vassal: 3, trade: 2, pact: 1, peace: 1, truce: 1, embargo: 0.5, war: 0 };
const NEXT: Partial<Record<RelationState, Exclude<PactKey, 'vassal'>>> = { peace: 'trade', pact: 'trade', trade: 'defense', defense: 'alliance', guarantee: 'alliance', alliance: 'union', vassal: 'union', lord: 'union' };
const verdict = (sum: number): 'good' | 'bad' => (sum >= 0 ? 'good' : 'bad');

/** Every kingdom that `k` has met. */
export function relationsOf(s: Sim, k: Kingdom): RelationView[] {
  const known = s.kingdoms.list.filter((o) => o.proclaimed && k.met.has(o.id));
  return known
    .map((o) => {
      const [ours, theirs] = [opinions(s, k, o), opinions(s, o, k)];
      const [here, there] = [{ from: k.name, to: o.name }, { from: o.name, to: k.name }];
      const state = stateOf(s, k, o);
      // Only those of the same blood can become one, and it is the stronger one who asks.
      const pact = NEXT[state] === 'union' && k.race !== o.race ? undefined : NEXT[state];
      const [asks, hears] = pact === 'union' && (state === 'lord' || (state === 'alliance' && mightOf(o) > mightOf(k))) ? [o, k] : [k, o];
      const way = asks === k ? here : there;
      const terms = (from: Kingdom, to: Kingdom, asks: boolean, label: string): Breakdown =>
        breakdown(label, weigh(s, pact as PactKey, from, to, asks), (key) => `term.${key}`, verdict);
      const bond = s.diplomacy.bond(k.id, o.id);
      const why = state !== 'truce' || !bond?.lord ? t(`relation.${state}.why`) : t(bond.lord === k.id ? 'relation.truce.owes' : 'relation.truce.pays');
      const view: RelationView = {
        why, id: o.id, name: o.name, race: o.race, color: o.color, state,
        opinions: [breakdown(t('kingdoms.thinks', here), ours, (key) => `opinion.${key}`), breakdown(t('kingdoms.thinks', there), theirs, (key) => `opinion.${key}`)],
        next: [
          ...(pact ? [terms(asks, hears, true, t(`kingdoms.offers.${pact}`, way)), terms(hears, asks, false, t(`kingdoms.accepts.${pact}`, { from: way.to, to: way.from }))] : []),
          ...(state === 'peace' ? [breakdown(t('kingdoms.war.will', here), weighWar(s, k, o), (key) => (key.startsWith('cause.') ? (key as `cause.${CauseKey}`) : `war.${key as Exclude<WarKey, `cause.${CauseKey}`>}`), (sum) => (sum >= 0 ? 'bad' : 'good'))] : []),
        ],
      };
      return { view, rank: RANK[state] * 1000 + sumOf(ours) };
    })
    .sort((a, b) => b.rank - a.rank)
    .map(({ view }) => view);
}

const WORDS: Record<ErrandKey, StrKey> = {
  trade: 'mind.errand.trade', alliance: 'mind.errand.alliance', vassal: 'mind.errand.vassal', gift: 'mind.errand.gift', insult: 'mind.errand.insult', tribute: 'mind.errand.tribute', end: 'mind.errand.end', peace: 'mind.errand.peace', union: 'mind.errand.union',
  pact: 'mind.errand.pact', defense: 'mind.errand.defense', guarantee: 'mind.errand.guarantee', embargo: 'mind.errand.embargo', buy: 'mind.errand.buy', match: 'mind.errand.match',
  news: 'mind.errand.news', spy: 'mind.errand.spy', aid: 'mind.errand.aid',
};

/** What an envoy is about, in their own words. */
export function mission({ kind, stage, toName: name, yes }: Errand): string {
  if (stage === COURT.waits) return t('mind.errand.waits', { name });
  if (stage === COURT.speaks) return t(kind === 'spy' ? 'mind.errand.spy.stays' : 'mind.errand.speaks', { name });
  if (stage === COURT.out) return t(WORDS[kind], { name });
  if (yes === null || (!(kind in PACTS) && kind !== 'peace') || kind === 'gift' || kind === 'insult' || kind === 'embargo') return t('mind.errand.back', { name });
  return t(yes ? 'mind.errand.yes' : 'mind.errand.no');
}
