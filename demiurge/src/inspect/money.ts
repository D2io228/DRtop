import { BUILDING, CREDIT, GOODS, MONEY, RECIPE_LIST, TICKS_PER_YEAR, WAGE, type GoodKey } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import type { City } from '../civ/City';
import { goalOf } from '../civ/Supply';
import { interestOf } from '../economy/Credit';
import { moneyOf, ratioOf } from '../economy/Market';
import { rateOf } from '../economy/Wages';
import type { Family } from '../family/Families';
import type { Building } from '../world/Building';
import { lineLink } from './line';
import type { InspectorRow } from './model';
import { percent, tone } from './tile';

const good = (g: number): string => t(`good.${GOODS[g].key as GoodKey}`);
/** From which distance to the usual price somebody mentions it. */
const TOLD = 0.25;

/** A sum in the money of a town: "worth 40 grain", "40 coins", "40 florins". */
export function sumIn(s: Sim, c: City | null, worth: number): string {
  const n = Math.round(worth);
  if (!c || moneyOf(c) < MONEY.indexOf('coins')) return t('sum.kind', { n });
  const coin = s.kingdoms.get(c.realm)?.coin ?? '';
  return coin === '' ? t('sum.coins', { n }) : t('sum.own', { n, coin: n === 1 ? coin : plural(coin) });
}
const plural = (coin: string): string => (coin === 'penny' ? 'pence' : coin === 'leaf' ? 'leaves' : `${coin}s`);

/** Prices, wages and money of a town. */
export function marketRows(s: Sim, c: City): InspectorRow[] {
  const kind = MONEY[moneyOf(c)];
  const realm = s.kingdoms.get(c.realm);
  const coin = realm?.coin ?? '';
  const known = coin === '' && (kind === 'currency' || kind === 'banks') ? 'coins' : kind;
  const seen = GOODS.map((_, g) => g).filter((g) => c.stock[g] >= 1 || goalOf(c, g) >= 1);
  const list = (test: (ratio: number) => boolean, way: number): string =>
    seen.filter((g) => test(ratioOf(c, g))).sort((a, b) => (ratioOf(c, b) - ratioOf(c, a)) * way).slice(0, 4).map((g) => t('inspect.price', { good: good(g), n: Math.round(ratioOf(c, g) * 100) })).join(' · ');
  const [dear, cheap] = [list((r) => r > 1 + TOLD, 1), list((r) => r < 1 - TOLD, -1)];
  const rate = rateOf(c);
  const rows: InspectorRow[] = [
    { label: t('inspect.money'), value: t(`money.${known}`, { coin }), why: t(`money.${known}.why`, { realm: realm?.name ?? '', trust: Math.round(c.trust * 100) }) },
    { label: t('inspect.chest'), value: sumIn(s, c, c.coffer), bar: Math.min(1, rate), tone: tone(rate), why: t('inspect.chest.why', { n: Math.round(rate * 100) }) },
    { label: t('inspect.level'), value: percent(c.level), why: t('inspect.level.why', { city: c.name, n: Math.round(c.level * 100) }) },
  ];
  if (dear !== '' || cheap === '') rows.push({ label: t('inspect.dear'), value: dear || t('inspect.prices.even'), why: t('inspect.prices.why') });
  if (cheap !== '') rows.push({ label: t('inspect.cheap'), value: cheap, why: dear === '' ? t('inspect.prices.why') : undefined });
  rows.push({ label: t('inspect.comfort'), value: percent(c.comfort), bar: c.comfort, tone: tone(c.comfort), why: t('inspect.comfort.why') });
  if (c.debts > 0) rows.push({ label: t('inspect.debts'), value: sumIn(s, c, c.debts), tone: 'fair', why: t('inspect.debts.why', { rate: Math.round(interestOf(c) * 100) }) });
  let homes = 0;
  let richest: Family | null = null;
  for (const f of s.families.living(c.id)) {
    homes++;
    if (!richest || f.purse > richest.purse) richest = f;
  }
  const line = richest ? s.families.line(richest.line) : null;
  if (line) rows.push({ label: t('inspect.city.families'), value: '', links: [lineLink(line)], why: t('inspect.city.families.why', { n: homes, name: line.name, gold: sumIn(s, c, c.richest), poor: sumIn(s, c, c.poorest) }) });
  return rows;
}

/** Whose a building is, what is made there, and what a bank has lent. */
export function ownerRows(s: Sim, b: Building, c: City | null): InspectorRow[] {
  const rows: InspectorRow[] = [];
  const recipes = RECIPE_LIST.filter(({ at }) => at === b.type);
  const all = (list: ReadonlyArray<readonly [number, number]>): string => list.map(([g]) => good(g).toLowerCase()).join(', ');
  if (recipes.length > 0) {
    rows.push({ label: t('inspect.building.craft'), value: recipes.map(({ takes, makes }) => (takes.length === 0 ? all(makes) : t('inspect.building.craft.item', { takes: all(takes), makes: all(makes) }))).join('; ') });
  }
  const f = s.families.get(b.owner);
  const line = f ? s.families.line(f.line) : null;
  if (f && line) {
    rows.push({
      label: t('inspect.building.owner'), value: '', links: [lineLink(line)],
      why: b.type === BUILDING.house ? t('inspect.building.owner.home') : t('inspect.building.owner.why', { n: f.members.length, wage: Math.round(WAGE.hired * 100), share: Math.round(WAGE.owner * 100) }),
    });
  }
  if (b.type === BUILDING.bank && c) {
    const loans = s.market.loans.filter(({ city }) => city === c.id);
    rows.push({ label: t('inspect.building.loans'), value: String(loans.length), why: t('inspect.building.loans.why', { sum: sumIn(s, c, loans.reduce((sum, { left }) => sum + left, 0)), n: CREDIT.each }) });
  }
  return rows;
}

/** Income, debts and loans of a household. */
export function incomeRows(s: Sim, f: Family): InspectorRow[] {
  const c = s.cities.get(f.city);
  const rows: InspectorRow[] = [{ label: t('family.income'), value: t('family.income.value', { sum: sumIn(s, c, f.income) }), why: t('family.income.why', { n: Math.round(f.comfort * 100) }) }];
  const debt = s.market.loans.find(({ to }) => to === f.id);
  if (debt) {
    const lender = s.families.line(s.families.get(debt.from)?.line ?? 0);
    rows.push({ label: t('family.debt'), value: sumIn(s, c, debt.left), why: t('family.debt.why', { name: lender?.name ?? '', rate: Math.round(debt.rate * 100), years: Math.max(1, Math.ceil((debt.due - s.tick) / TICKS_PER_YEAR)) }) });
  }
  const lent = s.market.loans.filter(({ from }) => from === f.id);
  if (lent.length > 0) rows.push({ label: t('family.lent'), value: sumIn(s, c, lent.reduce((sum, { left }) => sum + left, 0)), why: t('family.lent.why', { n: lent.length }) });
  return rows;
}
