import { BUILDING, CREDIT, JOB, MONEY, TICKS_PER_YEAR, WAGE } from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { City } from '../civ/City';
import type { Family } from '../family/Families';
import { recall } from '../mind/Recall';
import { moneyOf } from './Market';

/** Money somebody has lent to a family, or to a town. */
export interface Loan {
  /** Numbers of the families; `to` = 0: the town itself has borrowed it. */
  readonly from: number;
  readonly to: number;
  readonly city: number;
  /** What is still owed, the yearly interest, the first and the last tick. */
  left: number;
  readonly rate: number;
  readonly since: number;
  readonly due: number;
  /** Rates in a row that were not paid. */
  missed: number;
}

/** Interest a town pays for its good or bad name. */
export const interestOf = (c: City): number => CREDIT.rate + (1 - c.trust) * CREDIT.risk;

/** Loans that can be looked after in a town. */
const roomFor = (c: City): number => CREDIT.private + c.jobs[JOB.banker] * CREDIT.each;

/** Somebody rich enough to lend that much, or null. Owners of banks come first. */
function lenderFor(s: Sim, c: City, sum: number, not: number): Family | null {
  let best: Family | null = null;
  for (const f of s.families.living(c.id)) {
    if (f.id === not || f.purse < sum * CREDIT.lender) continue;
    const bank = f.estate.some((id) => s.world.buildings[id]?.type === BUILDING.bank);
    if (bank) return f;
    if (!best || f.purse > best.purse) best = f;
  }
  return best;
}

function sign(s: Sim, c: City, from: Family, to: number, sum: number): void {
  from.purse -= sum;
  s.market.loans.push({ from: from.id, to, city: c.id, left: sum, rate: interestOf(c), since: s.tick, due: s.tick + CREDIT.years * TICKS_PER_YEAR, missed: 0 });
  s.market.count.loans++;
}

/** Lends a family what it lacks. False = nobody can, or wants to. */
export function lend(s: Sim, c: City, f: Family, sum: number): boolean {
  const own = s.market.loans.filter((loan) => loan.city === c.id);
  if (own.length >= roomFor(c) || own.some(({ to }) => to === f.id)) return false;
  const from = lenderFor(s, c, sum, f.id);
  if (!from) return false;
  sign(s, c, from, f.id, sum);
  f.purse += sum;
  return true;
}

/** A town with an empty chest asks its rich families. */
export function borrow(s: Sim, c: City): void {
  if (moneyOf(c) < MONEY.indexOf('coins') || c.trust < 0.4 || c.debts > 0) return;
  const full = c.members.length * WAGE.full * c.level;
  if (c.coffer > full * CREDIT.short || c.members.length < 30) return;
  const sum = c.members.length * CREDIT.town * c.level * 0.5;
  const from = lenderFor(s, c, sum, 0);
  if (!from) return;
  sign(s, c, from, 0, sum);
  c.coffer += sum;
  c.debts = sum;
}

/** The town pays what is due this season. If it cannot for years, those who trusted it lose most of it. */
export function settleTown(s: Sim, c: City): void {
  c.trust = Math.min(1, c.trust + CREDIT.heals / 4);
  if (c.debts === 0) return;
  const { loans } = s.market;
  c.debts = 0;
  for (let n = loans.length - 1; n >= 0; n--) {
    const loan = loans[n];
    if (loan.to !== 0 || loan.city !== c.id) continue;
    const rate = loan.left * (loan.rate / 4) + loan.left / Math.max(1, ((loan.due - s.tick) / TICKS_PER_YEAR) * 4);
    const from = s.families.get(loan.from);
    if (c.coffer >= rate) {
      c.coffer -= rate;
      const interest = loan.left * (loan.rate / 4);
      loan.left -= rate - interest;
      loan.missed = 0;
      if (from) from.purse += rate;
      else c.coffer += rate;
    } else if (++loan.missed >= CREDIT.missed * 2) {
      loans.splice(n, 1);
      c.trust *= CREDIT.broken[1];
      s.market.count.defaults++;
      s.events.emit('city.defaulted', 2, { city: c.id, name: c.name, sum: Math.round(loan.left) }, c.x, c.y);
      continue;
    }
    if (loan.left < 0.5) loans.splice(n, 1);
    else c.debts += loan.left;
  }
}

/** A family pays what it owes for half a year. Whoever cannot, again and again, loses workshop or house. */
export function repay(s: Sim, f: Family, years: number): void {
  const { loans } = s.market;
  for (let n = loans.length - 1; n >= 0; n--) {
    const loan = loans[n];
    if (loan.to !== f.id) continue;
    const from = s.families.get(loan.from);
    // The family that lent it is gone, and nobody has the paper.
    if (!from || from.ended >= 0) {
      loans.splice(n, 1);
      continue;
    }
    const interest = loan.left * loan.rate * years;
    const sum = Math.min(loan.left + interest, interest + (loan.left * years) / Math.max(years, (loan.due - s.tick) / TICKS_PER_YEAR));
    if (f.purse >= sum) {
      f.purse -= sum;
      from.purse += sum;
      from.earned += interest;
      loan.left -= sum - interest;
      loan.missed = 0;
      if (loan.left < 0.5) loans.splice(n, 1);
    } else if (++loan.missed >= CREDIT.missed) {
      loans.splice(n, 1);
      ruin(s, f, from, loan);
    }
  }
}

/** The end of a business: what is left goes to the one who lent the money. */
function ruin(s: Sim, f: Family, from: Family, loan: Loan): void {
  const all = Math.min(f.purse, loan.left);
  f.purse -= all;
  from.purse += all;
  for (const id of [...f.estate]) if (s.world.buildings[id]?.type !== BUILDING.house) s.families.own(from, id, s);
  s.market.count.ruined++;
  const head = s.folk.get(f.head);
  if (head) recall(s, head, 'ruined');
  const c = s.cities.get(f.city);
  if (!c) return;
  c.trust = Math.max(0, c.trust - CREDIT.broken[0] / Math.max(1, c.members.length / 40));
  const line = s.families.line(f.line);
  if (line) s.events.emit('family.ruined', 0, { line: line.id, name: line.name, city: c.name, at: c.id }, c.x, c.y);
}
