import { CREED, OPINION, PACTS, RELATION, yearsToTicks, type ErrandKey } from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { Kingdom } from '../civ/Kingdoms';
import { stabilityOf } from './Loyalty';
import { mightOf } from './Might';
import { opinionOf, sumOf, type Reason } from './Opinions';
import { swayOf } from './Rulers';
import { leanOf } from '../culture/Culture';

export type TermKey = 'busy' | 'weary' | 'temper' | 'interest' | 'safe' | 'opinion' | 'custom' | 'caution' | 'trade' | 'trust' | 'pride' | 'threat' | 'distance' | 'noWay' | 'awe' | 'weak' | 'enough' | 'blood' | 'equal' | 'young' | 'small' | 'sworn' | 'shaky';
/** What two kingdoms can agree on. */
export type PactKey = Extract<ErrandKey, 'trade' | 'alliance' | 'vassal' | 'union' | 'pact' | 'defense' | 'guarantee'>;

const NEVER = -999;

/** The most dangerous neighbor of a kingdom that is not its friend, or null. */
export function threatTo(s: Sim, k: Kingdom): Kingdom | null {
  let worst: Kingdom | null = null;
  let most = mightOf(k) * 0.8;
  for (const id of k.met) {
    const o = s.kingdoms.get(id);
    if (!o || s.diplomacy.friends(k.id, id)) continue;
    const might = mightOf(o);
    if (might <= most || opinionOf(s, k, o) > -15) continue;
    most = might;
    worst = o;
  }
  return worst;
}

/**
 * Everything that speaks for and against a pact, in points, as `k` sees it. Agreed from 0 on. `asks`: it is
 * `k` who would send the envoy.
 */
export function weigh(s: Sim, pact: PactKey, k: Kingdom, o: Kingdom, asks: boolean): Array<Reason<TermKey>> {
  const { traits } = PACTS;
  const share = pact === 'pact' ? PACTS.pact.opinion : pact === 'guarantee' ? PACTS.guarantee.opinion : 1;
  const list: Array<Reason<TermKey>> = [{ key: 'opinion', points: opinionOf(s, k, o) * share }];
  const add = (key: TermKey, points: number): void => {
    if (Math.abs(points) >= 0.5) list.push({ key, points });
  };
  const customs = s.cultures.of(s, k.id);
  add('custom', leanOf(customs, 'isolationist') * CREED.isolationist.pact + (pact === 'trade' ? leanOf(customs, 'mercantile') * CREED.mercantile.pact : 0));
  add('caution', -(asks ? PACTS[pact].ask : PACTS[pact].accept));
  if (pact === 'trade') {
    add('trade', swayOf(k, 'trade') * traits.trade);
    const way = s.envoys.way(s, k, o);
    if (way === Infinity) add('noWay', NEVER);
    else add('distance', way * PACTS.distance);
    return list;
  }
  add('trust', swayOf(o, 'trust') * traits.trust);
  if (pact === 'pact') {
    const threat = threatTo(s, k);
    if (threat && threat !== o) add('threat', PACTS.pact.threat);
    if (mightOf(o) > mightOf(k) * OPINION.fear.from) add('awe', PACTS.pact.awe);
    if (s.diplomacy.wars(k.id) > 0) add('busy', PACTS.pact.busy);
    add('weary', Math.min(1, k.weary / 40) * PACTS.pact.weary);
    add('temper', Math.max(0, swayOf(k, 'war')) * PACTS.pact.war);
    return list;
  }
  if (pact === 'alliance' || pact === 'defense') {
    const threat = threatTo(s, k);
    if (threat && threat !== o) add('threat', pact === 'defense' ? PACTS.defense.threat : PACTS.threat);
    if (s.diplomacy.count(k.id, RELATION[pact]) >= PACTS[pact].most) add('enough', NEVER);
    return list;
  }
  if (pact === 'guarantee') {
    const [small, strong] = asks ? [o, k] : [k, o];
    const threat = threatTo(s, small);
    if (threat && threat !== strong) add(asks ? 'interest' : 'threat', PACTS.guarantee.interest);
    else add('safe', NEVER);
    if (mightOf(small) > mightOf(strong) * PACTS.guarantee.share) add('weak', NEVER);
    if (s.diplomacy.count(strong.id, RELATION.guarantee) >= PACTS.guarantee.most) add('enough', NEVER);
    return list;
  }
  if (pact === 'union') {
    const { share, shaky, years, small: weaker, sworn } = PACTS.union;
    const [small, strong] = asks ? [o, k] : [k, o];
    if (k.race !== o.race) add('blood', NEVER);
    if (mightOf(small) > mightOf(strong) * share) add('equal', NEVER);
    if (s.tick - (s.diplomacy.bond(k.id, o.id)?.since ?? s.tick) < yearsToTicks(years)) add('young', NEVER);
    if (asks) return list;
    add('pride', -swayOf(k, 'pride') * traits.pride);
    if (threatTo(s, k)) add('threat', PACTS.threat);
    add('small', Math.min(weaker[1], Math.log2(mightOf(o) / mightOf(k)) * weaker[0]));
    if (s.diplomacy.lordOf(s, k.id)) add('sworn', sworn);
    add('shaky', (50 - stabilityOf(k)) * shaky);
    return list;
  }
  // A small kingdom asks for protection; the strong one has to be able to give it.
  const [small, strong] = asks ? [k, o] : [o, k];
  if (asks) {
    if (mightOf(o) > mightOf(k) * OPINION.fear.from) add('awe', PACTS.awe);
    add('pride', -swayOf(k, 'pride') * traits.pride);
    if (threatTo(s, k)) add('threat', PACTS.threat);
  }
  if (mightOf(small) > mightOf(strong) * PACTS.vassal.share) add('weak', NEVER);
  if (s.diplomacy.count(strong.id, RELATION.vassal) >= PACTS.vassal.most) add('enough', NEVER);
  return list;
}

export const agrees = (s: Sim, pact: PactKey, k: Kingdom, o: Kingdom, asks: boolean): number => sumOf(weigh(s, pact, k, o, asks));
