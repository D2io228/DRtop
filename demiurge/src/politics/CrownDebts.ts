import { CROWN_DEBT, MONEY, TICKS_PER_YEAR } from '../engine/config';
import type { Kingdom } from '../civ/Kingdoms';
import { moneyOf } from '../economy/Market';
import type { Sim } from '../engine/Sim';
import type { Family } from '../family/Families';
import type { State } from './State';

/** What a crown owes to a rich house. */
export interface CrownDebt {
  /** Number of the family. */
  readonly from: number;
  left: number;
  /** Yearly interest: the worse its name, the more. */
  readonly rate: number;
  readonly since: number;
  readonly due: number;
  /** Rates in a row that were not paid. */
  missed: number;
}

export const owedBy = (st: State): number => st.debts.reduce((sum, { left }) => sum + left, 0);

/** How much of the shame of a broken promise is still felt, 0..1. */
export const shameOf = (s: Sim, st: State): number =>
  st.broke < 0 ? 0 : Math.max(0, 1 - (s.tick - st.broke) / (CROWN_DEBT.shame * TICKS_PER_YEAR));

/** The richest house of the realm that can spare as much and does not wait for the crown already. */
function lenderOf(s: Sim, k: Kingdom, st: State): Family | null {
  let best: Family | null = null;
  for (const c of k.cities) {
    if (c.held !== 0) continue;
    for (const f of s.families.living(c.id)) {
      if (st.debts.some(({ from }) => from === f.id) || (best && f.purse <= best.purse)) continue;
      best = f;
    }
  }
  return best;
}

/** The chest does not hold what has to be paid: is there somebody rich who still believes the crown? Returns what it got. */
export function borrowFor(s: Sim, k: Kingdom, st: State, lacks: number): number {
  const seat = s.cities.get(k.capital);
  if (!seat || moneyOf(seat) < MONEY.indexOf('coins') || st.credit < CROWN_DEBT.believes || st.debts.length >= CROWN_DEBT.most) return 0;
  // Nobody lends to a crown that owes more than it takes in for some years.
  if (st.income <= 0 || owedBy(st) > st.income * CROWN_DEBT.burden) return 0;
  const from = lenderOf(s, k, st);
  if (!from) return 0;
  const sum = Math.min(from.purse * CROWN_DEBT.share, lacks * CROWN_DEBT.ahead);
  if (sum < lacks * CROWN_DEBT.least) return 0;
  from.purse -= sum;
  st.chest += sum;
  st.debts.push({ from: from.id, left: sum, rate: CROWN_DEBT.rate + (1 - st.credit) * CROWN_DEBT.risk, since: s.tick, due: s.tick + CROWN_DEBT.years * TICKS_PER_YEAR, missed: 0 });
  return sum;
}

/** Interest and rates come before the pay of soldiers. A crown that cannot, again and again, breaks its word. */
export function settleCrown(s: Sim, k: Kingdom, st: State, years: number): void {
  st.credit = Math.min(1, st.credit + CROWN_DEBT.heals * years);
  for (let n = st.debts.length - 1; n >= 0; n--) {
    const debt = st.debts[n];
    const from = s.families.get(debt.from);
    // The house has died out: nobody asks for it any more.
    if (!from || from.ended >= 0) {
      st.debts.splice(n, 1);
      continue;
    }
    const interest = debt.left * debt.rate * years;
    const rate = interest + Math.min(debt.left, debt.left / Math.max(1, (debt.due - s.tick) / TICKS_PER_YEAR / years));
    if (st.chest >= rate) {
      st.chest -= rate;
      st.gave += rate;
      from.purse += rate;
      debt.left -= rate - interest;
      debt.missed = 0;
      if (debt.left < 0.5) st.debts.splice(n, 1);
    } else if (++debt.missed >= CROWN_DEBT.missed) return ruin(s, k, st, debt);
  }
}

/** The state is bankrupt: all that it owes is void, and nobody forgets it soon. */
function ruin(s: Sim, k: Kingdom, st: State, debt: CrownDebt): void {
  const seat = s.cities.get(k.capital);
  const house = s.families.get(debt.from);
  const line = house ? s.families.line(house.line) : null;
  const sum = Math.round(owedBy(st));
  st.debts.length = 0;
  st.credit *= CROWN_DEBT.broken;
  st.broke = s.tick;
  s.events.emit('state.broke', 2, { kingdom: k.id, name: k.name, house: line?.name ?? '', sum, ruler: k.ruler?.name ?? '' }, seat?.x, seat?.y);
}
