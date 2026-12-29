import { ALTAR, CREED, CULTURE, DEEDS, HOUSE, KINSHIP, OPINION, RELATION, TENET, TICKS_PER_YEAR, WAYS, type DeedKey, type RelationKey } from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { Kingdom } from '../civ/Kingdoms';
import { memoryOf } from './Memory';
import { mightOf } from './Might';
import { swayOf } from './Rulers';
import { leanOf } from '../culture/Culture';
import { standOf, teaches } from '../faith/Faith';

export type OpinionKey = 'kin' | 'custom' | 'house' | 'wed' | 'aloof' | 'altar.same' | 'altar.other' | 'altar.heresy' | 'altar.none' | 'mercy' | 'border' | 'fear' | 'charm' | 'mood' | 'foe' | 'raid' | 'felling' | 'routes' | `bond.${Exclude<RelationKey, 'peace'> | 'lord'}` | DeedKey;

/** One reason to like or dislike somebody, in points. */
export interface Reason<K extends string = string> {
  readonly key: K;
  readonly points: number;
}

/** What a kingdom thinks of another, reason by reason. The sum is its opinion. */
export function opinions(s: Sim, k: Kingdom, o: Kingdom): Array<Reason<OpinionKey>> {
  const list: Array<Reason<OpinionKey>> = [];
  const add = (key: OpinionKey, points: number): void => {
    if (Math.abs(points) >= 0.5) list.push({ key, points });
  };
  add('kin', KINSHIP[k.race][o.race]);
  const customs = s.cultures.of(s, k.id);
  if (k.race === o.race) add('custom', customs === s.cultures.of(s, o.id) ? CULTURE.same : CULTURE.other);
  const [ours, theirs] = [s.houses.on(k), s.houses.on(o)];
  if (ours && ours === theirs) add('house', HOUSE.same);
  else if (ours && theirs && s.houses.bound(ours.id, theirs.id)) add('wed', HOUSE.wed);
  const [creed, theirCreed] = [s.faiths.of(s, k.id), s.faiths.of(s, o.id)];
  const stand = standOf(creed, theirCreed);
  // Whoever has no faith does not mind that others have one.
  if (stand && (creed || stand !== 'none')) add(`altar.${stand}`, ALTAR.opinion[stand] * (stand !== 'same' && teaches(creed, 'purity') ? TENET.purity.opinion : 1));
  if (teaches(creed, 'mercy')) add('mercy', TENET.mercy.opinion);
  add('aloof', leanOf(customs, 'isolationist') * CREED.isolationist.opinion);
  const bond = s.diplomacy.bond(k.id, o.id);
  const kind = bond?.kind ?? RELATION.peace;
  const close = kind === RELATION.alliance || kind === RELATION.vassal || kind === RELATION.defense || kind === RELATION.guarantee || kind === RELATION.crowns;
  const { border, fear } = OPINION;
  add('border', Math.max(border.most, s.territory.border(k.id, o.id) * border.perTile) * (close ? border.allied : 1) * (1 + leanOf(customs, 'expansionist') * CREED.expansionist.border));
  const ratio = mightOf(o) / mightOf(k);
  if (!close && ratio > fear.from && k.met.has(o.id)) add('fear', Math.max(fear.most, fear.points * (ratio / fear.from)));
  add('routes', s.trade.bond(k.id, o.id));
  add('charm', swayOf(o, 'charm'));
  add('mood', swayOf(k, 'mood'));
  if (kind === RELATION.trade) add('bond.trade', OPINION.trade);
  else if (kind === RELATION.alliance) add('bond.alliance', OPINION.alliance);
  else if (kind === RELATION.truce) add('bond.truce', OPINION.truce);
  else if (kind === RELATION.war) add('bond.war', OPINION.war);
  else if (kind === RELATION.vassal) add(bond?.lord === k.id ? 'bond.lord' : 'bond.vassal', bond?.lord === k.id ? OPINION.vassal : OPINION.lord);
  else if (kind === RELATION.pact) add('bond.pact', OPINION.pact);
  else if (kind === RELATION.defense) add('bond.defense', OPINION.defense);
  else if (kind === RELATION.guarantee) add('bond.guarantee', OPINION.guarantee);
  else if (kind === RELATION.crowns) add('bond.crowns', OPINION.crowns);
  else if (kind === RELATION.embargo) add('bond.embargo', OPINION.embargo);
  if (s.diplomacy.shareFoe(k.id, o.id)) add('foe', OPINION.foe);
  const grudge = k.grudges.get(o.id);
  if (grudge && s.tick < grudge.until) {
    const left = (grudge.until - s.tick) / (WAYS[k.race].grudge * TICKS_PER_YEAR);
    add(grudge.why, OPINION[grudge.why] * grudge.weight * (0.4 + 0.6 * left));
  }
  const known = k.deeds.get(o.id);
  if (known) for (const [n, { key }] of DEEDS.entries()) add(key, known[n]);
  return list;
}

export function sumOf(list: readonly Reason[]): number {
  let sum = 0;
  for (const { points } of list) sum += points;
  return sum;
}

/** From -100 to 100. */
export const opinionOf = (s: Sim, k: Kingdom, o: Kingdom): number => Math.max(OPINION.least, Math.min(OPINION.most, sumOf(opinions(s, k, o))));

/** Years until a memory has lost two thirds of its weight. */
export const lastsFor = (k: Kingdom, deed: number): number => DEEDS[deed].years * (DEEDS[deed].points < 0 ? memoryOf(k) : 1);
