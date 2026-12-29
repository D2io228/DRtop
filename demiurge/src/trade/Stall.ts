import { JOB, SKILL } from '../engine/config';
import type { City } from '../civ/City';
import { bargain, type Room } from '../civ/Commerce';
import { profit } from '../economy/Wages';
import type { Sim } from '../engine/Sim';
import { honorBody } from '../folk/Deeds';
import { edgeIn } from '../folk/Skill';
import { stow } from '../plague/Contagion';
import type { Load } from './TradeRoutes';

/**
 * Somebody from `c` stands at the stall, or at the quay, of `o`: goods change hands, both sides learn
 * from it, rats and prayers come along. Returns what goes home, and the gold that belongs there.
 */
export function haggle(s: Sim, i: number, c: City, o: City, good: number, amount: number, room?: Room, keen = false, sea = false): { back: Load | null; gold: number } {
  const { pool } = s.animals;
  const back = bargain(s, c, o, good, amount, edgeIn(s, i, JOB.trader) * SKILL.haggle, room, keen);
  profit(s, i, c, o, good, amount, back?.good ?? -1, back?.amount ?? 0);
  if (stow(s, i, c, o)) s.trade.sicken(s, c, o);
  honorBody(s, i, 'journey');
  const gold = s.trade.journey(s, i, c, o, amount > 0 ? { good, amount } : null, back, sea);
  s.effects.sound('coin', pool.x[i], pool.y[i], 0.6);
  s.events.emit('trade.made', 0, { from: c.id, to: o.id, sea: sea ? 1 : 0 }, pool.x[i], pool.y[i]);
  return { back, gold };
}
