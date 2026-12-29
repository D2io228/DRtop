import { AIM, BUILDING, BUILDING_DEFS, CREDIT, JOB, MONEY, RECIPE_LIST, TEMPER, TOWN, VENTURE, WORKSHOPS } from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { City } from '../civ/City';
import { recall } from '../mind/Recall';
import { leansTo } from '../mind/Temper';
import type { Building } from '../world/Building';
import type { Family } from '../family/Families';
import { t } from '../engine/strings';
import { lend } from './Credit';
import { moneyOf } from './Market';

/** Trades that belong to a building, for families who know them. */
const PRIVATE: ReadonlySet<number> = new Set([...WORKSHOPS, BUILDING.smithy, BUILDING.house, BUILDING.farm, BUILDING.bank, BUILDING.market, BUILDING.shop, BUILDING.tavern, BUILDING.manufactory]);

/** Trades that are done in a kind of building. */
const tradesAt = (type: number): readonly number[] =>
  type === BUILDING.smithy ? [JOB.smith] : type === BUILDING.farm ? [JOB.farmer] : type === BUILDING.market || type === BUILDING.shop || type === BUILDING.tavern ? [JOB.trader] : type === BUILDING.bank ? [JOB.banker, JOB.trader] : RECIPE_LIST.filter(({ at }) => at === type).map(({ job }) => job);

/** What somebody pays who has a building put up. */
export function costOfBuilding(c: City, type: number): number {
  const { wood, stone, work } = BUILDING_DEFS[type];
  return (wood * VENTURE.wood + stone * VENTURE.stone + work * VENTURE.work) * c.level;
}

/** How much a family wants to own such a building. */
function eagerness(s: Sim, f: Family, type: number, trades: readonly number[]): number {
  const head = s.folk.get(f.head);
  if (!head) return 0;
  if (type === BUILDING.house) {
    const has = f.estate.some((id) => s.world.buildings[id]?.type === BUILDING.house);
    return has ? 0 : VENTURE.least + leansTo(head, 'greed') * VENTURE.greed + (head.aim === AIM.home ? VENTURE.wish : 0) + f.members.length * 0.05;
  }
  return leansTo(head, 'enterprise') * VENTURE.enterprise + leansTo(head, 'greed') * VENTURE.greed + (trades.includes(f.trade) ? VENTURE.trade : 0)
    + (head.aim === AIM.riches || head.aim === AIM.mastery ? VENTURE.wish : 0) - f.estate.length * 0.12;
}

/** The family that takes a new building of this kind into its own hands, or null. Whoever lacks a part of the money can borrow it. */
export function buyerFor(s: Sim, c: City, type: number): Family | null {
  if (!PRIVATE.has(type)) return null;
  const cost = costOfBuilding(c, type);
  const trades = tradesAt(type);
  const credit = moneyOf(c) >= MONEY.indexOf('coins');
  let best: Family | null = null;
  let most: number = VENTURE.least;
  for (const f of s.families.living(c.id)) {
    if (f.purse < cost * (credit ? 1 - CREDIT.most : 1) * VENTURE.spare) continue;
    const points = eagerness(s, f, type, trades) + Math.min(0.2, f.purse / cost / 20);
    if (points <= most) continue;
    most = points;
    best = f;
  }
  return best;
}

/** A rich family that wants to live like one, or null. */
export function manorFor(s: Sim, c: City): { type: number; family: Family } | null {
  if (c.era < BUILDING_DEFS[BUILDING.manor].era || c.famine) return null;
  let n = 0;
  for (const b of c.buildings) if (b.type === BUILDING.manor) n++;
  if (n >= 1 + Math.floor(c.members.length / TOWN.manors)) return null;
  const cost = costOfBuilding(c, BUILDING.manor) * TOWN.manor;
  let family: Family | null = null;
  for (const f of s.families.living(c.id)) {
    if (f.purse < cost || (family && f.purse <= family.purse) || f.estate.some((id) => s.world.buildings[id]?.type === BUILDING.manor)) continue;
    family = f;
  }
  return family ? { type: BUILDING.manor, family } : null;
}

/** A building has been staked out: the family pays for it, and owns it. */
export function buy(s: Sim, c: City, b: Building, f: Family): boolean {
  const cost = costOfBuilding(c, b.type);
  const lacks = cost * VENTURE.spare - f.purse;
  if (lacks > 0 && !lend(s, c, f, lacks)) return false;
  f.purse -= cost;
  c.coffer += cost;
  s.families.own(f, b.id, s);
  if (b.type === BUILDING.house || b.type === BUILDING.manor) {
    s.market.count.homes++;
    return true;
  }
  s.market.count.workshops++;
  const head = s.folk.get(f.head);
  if (head) {
    recall(s, head, 'founded', t(`building.${BUILDING_DEFS[b.type].key as 'mill'}`).toLowerCase());
    head.temper[TEMPER.enterprise] = Math.min(1, head.temper[TEMPER.enterprise] + 0.02);
  }
  return true;
}
