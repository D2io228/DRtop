import { BUILDING, BUILDINGS, CITY, DEMAND, ERAS, FOODS, GOOD, GOODS, INDUSTRY, SOURCE_OF } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import { foodOf, goodsOf, hungerOf, usedFood, wayOf, wonFood, type City } from '../civ/City';
import { bestDeal, partners } from '../civ/Commerce';
import { countOf, craftOf, eraFor, forceOf, goalOf, knows, reasonOf } from '../civ/Supply';
import type { InspectorRow, Tone } from './model';
import { percent, tone } from './tile';

const round = (n: number): number => Math.round(n);
/** "+12" or "−3": a real minus sign, so that the numbers line up. */
export const signed = (n: number): string => (n < 0 ? `\u2212${round(-n)}` : `+${round(n)}`);
/** "+0.7": for what happens slowly. */
export const signedFine = (n: number): string => `${n < 0 ? '\u2212' : '+'}${Math.abs(n).toFixed(1)}`;
/** Share of its goal below which a store needs an explanation. */
const SHORT = 0.5;
/** Buildings where goods come from, for the explanations. */
const SOURCE: Readonly<Record<number, 'quarry' | 'mine' | 'smithy'>> = { [GOOD.stone]: 'quarry', [GOOD.ore]: 'mine', [GOOD.gold]: 'mine', [GOOD.tools]: 'smithy', [GOOD.weapons]: 'smithy' };

/** What lies in store, what is missing, and why. */
export function storeRows(s: Sim, c: City): InspectorRow[] {
  const food = foodOf(c);
  const hunger = hungerOf(c);
  const rows: InspectorRow[] = [];
  if (c.famine) rows.push({ label: t('inspect.city.famine'), value: t('inspect.city.famine.value'), why: t('inspect.city.famine.why') });
  const months = round((food / Math.max(0.1, hunger)) * 12);
  const lasts: Tone = tone(food / Math.max(0.1, hunger * CITY.reserve));
  const short = lasts === 'bad' && c.seasons >= 4 && wonFood(c) < hunger;
  rows.push({
    label: t('inspect.city.food'), value: t('inspect.city.of', { n: round(food), all: c.foodRoom }),
    bar: Math.min(1, food / Math.max(1, c.foodRoom)), tone: lasts,
    why: short ? t('inspect.city.food.hungry', { need: round(hunger), won: round(wonFood(c)) }) : t('inspect.city.food.why', { n: months }),
  });
  if (c.seasons >= 4) {
    rows.push({ label: t('inspect.city.balance'), value: t('inspect.city.perYear', { n: signed(wonFood(c) - usedFood(c)) }), why: ledger(c) });
  }
  const farms = c.buildings.some((b) => b.type === BUILDING.farm);
  if (farms) rows.push({ label: t('inspect.city.harvest'), value: percent(c.climate), bar: Math.min(1, c.climate), tone: tone(c.climate), why: t('inspect.city.harvest.why', { t: String(Math.round(s.world.temperature[s.world.at(c.x, c.y)])).replace('-', '−') }) });
  for (let g = 0; g < FOODS; g++) if (c.stock[g] >= 0.5) rows.push({ label: t(`good.${GOODS[g].key}`), value: String(round(c.stock[g])) });
  for (let g = FOODS; g < GOODS.length; g++) {
    const goal = goalOf(c, g);
    if (c.stock[g] < 0.5 && goal < 1) continue;
    const flow = c.won[g] + c.used[g] >= 1 ? t('inspect.city.flow', { won: round(c.won[g]), used: round(c.used[g]) }) : undefined;
    const label = t(`good.${GOODS[g].key}`);
    if (goal < 1) {
      rows.push({ label, value: String(round(c.stock[g])), why: flow });
      continue;
    }
    const share = c.stock[g] / goal;
    rows.push({
      label, value: share < 1 ? t('inspect.city.good', { n: round(c.stock[g]), goal: round(goal) }) : String(round(c.stock[g])), bar: Math.min(1, share), tone: tone(share),
      why: share < SHORT ? lack(s, c, g) : flow,
    });
  }
  return rows;
}

/** Last year's food, item by item. */
function ledger(c: City): string {
  const parts: string[] = [];
  for (let g = 0; g < FOODS; g++) if (c.won[g] >= 0.5) parts.push(t('inspect.city.item', { good: t(`good.${GOODS[g].key}`), n: signed(c.won[g]) }));
  parts.push(t('inspect.city.item', { good: t('inspect.city.eaten'), n: signed(-usedFood(c)) }));
  return parts.join(' · ');
}

/** Why there is so little of a good. */
export function lack(s: Sim, c: City, good: number): string {
  if (goodsOf(c) > c.goodsRoom * 0.95) return t('lack.room');
  const { [good]: recipe } = SOURCE_OF;
  if (recipe && reasonOf(s.world, c, good) === 'input') return t('lack.input.of', { building: t(`building.${BUILDINGS[recipe.at].key}`).toLowerCase(), what: recipe.takes.map(([g]) => t(`good.${GOODS[g].key}`).toLowerCase()).join(', ') });
  const source = recipe ? (BUILDINGS[recipe.at].key as 'mill') : SOURCE[good];
  const building = source ? t(`building.${source}`).toLowerCase() : '';
  return t(`lack.${reasonOf(s.world, c, good)}`, { city: c.name, good: t(`good.${GOODS[good].key}`).toLowerCase(), building, n: source ? Math.ceil(DEMAND[source].from / wayOf(c).earth) : 0, era: source ? t(`era.${ERAS[eraFor(c.race, BUILDING[source])].key}`) : '' });
}

/** Tools, weapons and trade: what industry does for the people. */
export function craftRows(s: Sim, c: City): InspectorRow[] {
  const { wear } = INDUSTRY;
  return [
    {
      label: t('inspect.city.equipped'), value: percent(c.equipped), bar: c.equipped, tone: 'plain',
      why: t('inspect.city.equipped.why', { n: round(craftOf(c) * 100), used: round(c.hands * wear.tools) }),
    },
    { label: t('inspect.city.armed'), value: percent(c.armed), bar: c.armed, tone: 'plain', why: t('inspect.city.armed.why', { n: round(forceOf(c) * 100) }) },
    { label: t('inspect.city.trade'), value: c.visits === 0 ? t('inspect.city.trade.none') : c.visits === 1 ? t('inspect.city.trade.visit') : t('inspect.city.trade.visits', { n: c.visits }), why: trade(s, c) },
  ];
}

/** The best journey a trader could make right now, or what stands in the way. */
function trade(s: Sim, c: City): string {
  if (countOf(c, BUILDING.market) === 0) {
    if (!knows(c, BUILDING.market)) return t('lack.era', { city: c.name, building: t('building.market').toLowerCase(), era: t(`era.${ERAS[eraFor(c.race, BUILDING.market)].key}`) });
    return c.members.length < DEMAND.market.from ? t('inspect.city.trade.young', { n: DEMAND.market.from }) : countOf(c, BUILDING.market, true) > 0 ? t('inspect.city.trade.market') : t('lack.planned', { building: t(`building.${BUILDINGS[BUILDING.market].key}`).toLowerCase() });
  }
  if (s.trade.merchants.hasOffer(c.id) && !bestDeal(s, c)) return t('inspect.city.trade.sea');
  if (partners(s, c).next().done) return t('inspect.city.trade.alone');
  const deal = bestDeal(s, c);
  const other = deal && s.cities.get(deal.city);
  if (!deal || !other) return t('inspect.city.trade.idle');
  return deal.good < 0 ? t('inspect.city.trade.fetch', { city: other.name }) : t('inspect.city.trade.soon', { city: other.name, good: t(`good.${GOODS[deal.good].key}`).toLowerCase() });
}
