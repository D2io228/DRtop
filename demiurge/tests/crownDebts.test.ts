import { describe, expect, it } from 'vitest';
import { CROWN_DEBT, ESTATE, TICKS_PER_YEAR } from '../src/engine/config';
import type { Sim } from '../src/engine/Sim';
import type { City } from '../src/civ/City';
import type { Kingdom } from '../src/civ/Kingdoms';
import type { Family } from '../src/family/Families';
import { governmentView } from '../src/inspect/politics';
import { borrowFor, owedBy, settleCrown, shameOf } from '../src/politics/CrownDebts';
import { weighMood } from '../src/politics/Estates';
import { weighAuthority } from '../src/politics/Standing';
import type { State } from '../src/politics/State';
import { keepBooks } from '../src/politics/Treasury';
import { aged, flat, realmOf, run, town } from './worlds';

/** A kingdom that knows coins, with one house that is very rich and an income to speak of. */
function realm(era = 7): { s: Sim; c: City; k: Kingdom; st: State; rich: Family } {
  const s = flat();
  const c = town(s, 40, 100, 100, 0, era);
  run(s, 320);
  const k = realmOf(s, c);
  const st = s.states.of(k.id);
  if (!st) throw new Error('nobody rules');
  aged(k, era);
  const all = [...s.families.living(c.id)];
  const rich = all[0];
  for (const f of all) f.purse = 1;
  rich.purse = 1000;
  st.chest = 0;
  st.income = 400;
  st.debts.length = 0;
  st.unpaid = 0;
  return { s, c, k, st, rich };
}

describe('Debts of a crown', () => {
  it('are made with the richest house when the chest is empty', () => {
    const { s, k, st, rich } = realm();
    const got = borrowFor(s, k, st, 100);
    expect(got).toBeCloseTo(100 * CROWN_DEBT.ahead);
    expect(rich.purse).toBeCloseTo(1000 - got);
    expect(st.chest).toBeCloseTo(got);
    expect(st.debts[0]).toMatchObject({ from: rich.id, left: got, missed: 0 });
    // The same house does not lend twice, and the others have nothing.
    expect(borrowFor(s, k, st, 100)).toBe(0);
  });

  it('are not made without coins, without a good name, or by a state without income', () => {
    const early = realm(1);
    expect(borrowFor(early.s, early.k, early.st, 100)).toBe(0);
    const { s, k, st } = realm();
    st.credit = CROWN_DEBT.believes - 0.01;
    expect(borrowFor(s, k, st, 100)).toBe(0);
    st.credit = 1;
    st.income = 0;
    expect(borrowFor(s, k, st, 100)).toBe(0);
    st.income = 400;
    st.debts.push({ from: 1, left: st.income * CROWN_DEBT.burden + 1, rate: 0.1, since: 0, due: 9999, missed: 0 });
    expect(borrowFor(s, k, st, 100)).toBe(0);
  });

  it('are paid back with interest', () => {
    const { s, k, st, rich } = realm();
    const got = borrowFor(s, k, st, 100);
    const before = rich.purse;
    for (let n = 0; n < CROWN_DEBT.years * 4 + 2; n++) {
      st.chest = 500;
      settleCrown(s, k, st, 0.25);
      s.tick += TICKS_PER_YEAR / 4;
    }
    expect(st.debts).toHaveLength(0);
    expect(rich.purse).toBeGreaterThan(before + got * 1.1);
    expect(st.broke).toBe(-1);
  });

  it('end in bankruptcy when nothing comes in, and nobody forgets it soon', () => {
    const { s, k, st, rich } = realm();
    let broke = 0;
    s.events.on('state.broke', () => broke++);
    borrowFor(s, k, st, 100);
    const [mood, purse] = [weighMood(s, k, st, ESTATE.merchants).find(({ key }) => key === 'broke'), rich.purse];
    expect(mood).toBeUndefined();
    for (let n = 0; n < CROWN_DEBT.missed; n++) {
      st.chest = 0;
      settleCrown(s, k, st, 0.25);
    }
    s.events.flush();
    expect(broke).toBe(1);
    expect([st.debts.length, owedBy(st), rich.purse]).toEqual([0, 0, purse]);
    expect(st.credit).toBeLessThan(CROWN_DEBT.believes);
    expect(shameOf(s, st)).toBe(1);
    expect(weighAuthority(s, k, st).find(({ key }) => key === 'broke')?.points).toBeCloseTo(-CROWN_DEBT.weak);
    expect(weighMood(s, k, st, ESTATE.merchants).find(({ key }) => key === 'broke')?.points).toBeCloseTo(-CROWN_DEBT.anger.merchants);
    expect(borrowFor(s, k, st, 100)).toBe(0);
    s.tick += CROWN_DEBT.shame * TICKS_PER_YEAR;
    expect(shameOf(s, st)).toBe(0);
  });

  it('are void when the house has died out', () => {
    const { s, k, st, rich } = realm();
    borrowFor(s, k, st, 100);
    rich.ended = s.tick;
    settleCrown(s, k, st, 0.25);
    expect(st.debts).toHaveLength(0);
    expect(st.broke).toBe(-1);
  });

  it('pay for soldiers and stand on the card of the kingdom', () => {
    const { s, k, st } = realm();
    k.proclaimed = true;
    const labels = (): string[] => (governmentView(s, k)?.chest ?? []).map(({ label }) => label);
    expect(labels()).not.toContain('Owes');
    for (const c of k.cities) c.taxed = 0;
    keepBooks(s, k, st, 0.25);
    expect(st.debts).toHaveLength(1);
    expect(st.unpaid).toBeLessThan(0.01);
    expect(labels()).toEqual(expect.arrayContaining(['Owes', 'Its name with lenders']));
    st.debts[0].missed = 2;
    expect(governmentView(s, k)?.chest.find(({ label }) => label === 'Owes')?.why).toMatch(/missed in a row: 2\./);
  });
});
