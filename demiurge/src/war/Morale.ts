import { BATTLE, FATES, HOSTS } from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { Reason } from '../realm/Opinions';
import type { Army } from './Army';

export type MoraleKey = 'spirit' | 'general' | 'poor' | 'fallen' | 'gains' | 'fewer' | 'more' | 'tired' | 'home' | 'leaderless' | 'alone' | 'inspired';

/** What holds an army together, in points of 100. */
export function moraleOf(s: Sim, army: Army): Array<Reason<MoraleKey>> {
  const { morale } = BATTLE;
  const list: Array<Reason<MoraleKey>> = [{ key: 'spirit', points: HOSTS[army.race].spirit * 100 }];
  const add = (key: MoraleKey, points: number): void => {
    if (Math.abs(points) >= 0.5) list.push({ key, points });
  };
  add(army.skill >= 1 ? 'general' : 'poor', (army.skill - 1) * morale.general);
  if (s.tick < army.shaken) add('leaderless', morale.leaderless);
  if (army.energy < 0.25) add('tired', morale.tired);
  if (army.foe !== 0) add('home', morale.home);
  if ((s.kingdoms.get(army.kingdom)?.inspired ?? 0) > 0) add('inspired', FATES.inspire.morale);
  const battle = s.battles.get(army.battle);
  add('fallen', (1 - army.people / Math.max(1, battle ? army.strength : army.raised)) * morale.fallen * (battle ? 1 : 0.4));
  if (!battle) return list;
  const own = battle.sides[0].includes(army.id) ? 0 : 1;
  const [ours, theirs] = [battle.now[own], battle.now[1 - own]];
  add('gains', (1 - theirs / Math.max(1, battle.began[1 - own])) * morale.gains);
  // Twice as many is as good as half as many is bad.
  const odds = Math.log2(Math.max(1, ours) / Math.max(1, theirs));
  add(odds > 0 ? 'more' : 'fewer', Math.max(-1.3, Math.min(0.8, odds)) * morale.odds);
  if (battle.sides[own].length < battle.joined[own]) add('alone', morale.alone);
  return list;
}
