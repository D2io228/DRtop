import { SCORES, TICKS_PER_YEAR, WAR, type ScoreKey } from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { Kingdom } from '../civ/Kingdoms';
import { forcesOf } from './Causes';
import { sumOf, type Reason } from './Opinions';
import { swayOf } from './Rulers';
import { grants, priceOf, treatyOf } from './Treaty';
import type { Side, War } from './Wars';

export type StandingKey = ScoreKey | 'held' | 'capital';
export type WearyKey = 'past' | 'time' | 'fallen' | 'cities' | 'famine';
export type PeaceKey = 'resolve' | 'weary' | 'losing' | 'winning' | 'goal' | 'loss' | 'pride' | 'temper' | 'stronger' | 'weaker';

/** How a war stands: points for the side of the attacker, from -100 to 100. */
export function standing(s: Sim, war: War): Array<Reason<StandingKey>> {
  const list: Array<Reason<StandingKey>> = [];
  for (const [n, key] of SCORES.entries()) if (war.marks[n] !== 0) list.push({ key, points: war.marks[n] });
  let [held, capital] = [0, 0];
  for (const c of s.cities.list) {
    if (c.held === 0) continue;
    const [holder, owner] = [s.wars.party(war, c.held), s.wars.party(war, c.realm)];
    const realm = s.kingdoms.get(c.realm);
    if (!holder || !owner || !realm || holder.side === owner.side) continue;
    const sign = holder.side === 0 ? 1 : -1;
    held += sign * WAR.score.held * (0.6 + c.members.length / Math.max(1, realm.people));
    if (realm.capital === c.id) capital += sign * WAR.score.capital;
  }
  if (held !== 0) list.push({ key: 'held', points: held });
  if (capital !== 0) list.push({ key: 'capital', points: capital });
  return list;
}

export const scoreOf = (s: Sim, war: War): number => Math.max(-100, Math.min(100, sumOf(standing(s, war))));

/** How tired of a war a kingdom is, from 0 to 100. */
export function weariness(s: Sim, war: War, k: Kingdom): Array<Reason<WearyKey>> {
  const party = s.wars.party(war, k.id);
  if (!party) return [];
  const { exhaustion } = WAR;
  let [lost, hungry] = [0, 0];
  for (const c of k.cities) {
    if (c.held !== 0) lost++;
    if (c.famine) hungry++;
  }
  const list: Array<Reason<WearyKey>> = [
    { key: 'past', points: k.weary },
    { key: 'time', points: ((s.tick - party.since) / TICKS_PER_YEAR) * exhaustion.year },
    { key: 'fallen', points: Math.min(45, (party.fallen / party.people) * exhaustion.fallen) },
    { key: 'cities', points: lost * exhaustion.city },
    { key: 'famine', points: hungry * exhaustion.famine },
  ];
  return list.filter(({ points }) => points >= 0.5);
}

/** Everything that speaks for and against peace as the leader of a side sees it. From 0 on they give in. */
export function weighPeace(s: Sim, war: War, k: Kingdom): Array<Reason<PeaceKey>> {
  const { peace } = WAR;
  const list: Array<Reason<PeaceKey>> = [{ key: 'resolve', points: peace.base }];
  const add = (key: PeaceKey, points: number): void => {
    if (Math.abs(points) >= 0.5) list.push({ key, points });
  };
  const side: Side = s.wars.party(war, k.id)?.side ?? 0;
  const foe = s.wars.leader(s, war, side === 0 ? 1 : 0);
  add('weary', Math.min(100, sumOf(weariness(s, war, k))));
  const score = scoreOf(s, war) * (side === 0 ? 1 : -1);
  if (score < 0) add('losing', -score * peace.losing);
  else add('winning', score * peace.winning);
  const treaty = treatyOf(s, war);
  if (treaty.winner === side && (side === 0 || war.goal === 'throne') && grants(war, treaty)) add('goal', peace.goal);
  if (treaty.winner !== side) add('loss', priceOf(treaty) * peace.loss);
  add('pride', swayOf(k, 'pride') * peace.pride);
  add('temper', swayOf(k, 'war') * peace.war);
  if (foe) {
    const lead = Math.max(-2, Math.min(2, Math.log2(forcesOf(s, foe, k) / forcesOf(s, k, foe)))) * peace.might;
    add(lead < 0 ? 'stronger' : 'weaker', lead);
  }
  return list;
}
