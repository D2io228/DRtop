import { BUILDING, JOB, QUARTER, QUARTER_OF, QUARTERS, TASTE, type QuarterKey } from '../engine/config';
import type { City } from '../civ/City';
import type { Family } from '../family/Families';
import type { World } from '../world/World';

const TRADES: Record<number, QuarterKey> = {
  [JOB.trader]: 'merchant', [JOB.banker]: 'merchant', [JOB.official]: 'noble', [JOB.farmer]: 'fields', [JOB.shepherd]: 'fields', [JOB.groom]: 'fields', [JOB.vintner]: 'fields', [JOB.fisher]: 'harbor', [JOB.soldier]: 'guard', [JOB.priest]: 'temple',
  [JOB.ruler]: 'noble', [JOB.smith]: 'craft', [JOB.miller]: 'craft', [JOB.baker]: 'craft', [JOB.carpenter]: 'craft', [JOB.weaver]: 'craft', [JOB.potter]: 'craft', [JOB.tanner]: 'craft',
};
/** How much a quarter keeps away from another: from * QUARTERS.length + to. */
const SHUNS = Float32Array.from({ length: QUARTERS.length ** 2 }, (_, k) => TASTE.shuns[QUARTERS[Math.floor(k / QUARTERS.length)]]?.[QUARTERS[k % QUARTERS.length]] ?? 0);
const AWAY = Float32Array.from(QUARTERS, (key) => TASTE.away[key] ?? 0);
const HIGH = Float32Array.from(QUARTERS, (key) => TASTE.high[key] ?? 0);

/** What a family owns per head compared with everybody in town: 1 = as much as usual. */
export function standing(c: City, f: Family): number {
  const usual = c.wealth / Math.max(1, c.members.length);
  return usual < 1 ? 1 : f.purse / Math.max(1, f.members.length) / usual;
}

/** Where a new building belongs. A house goes where people like its owner live: by wealth first, then by trade. */
export function quarterFor(c: City, type: number, buyer: Family | null): number {
  if (type !== BUILDING.house) return QUARTER_OF[type];
  if (!buyer) return QUARTER.poor;
  const rich = standing(c, buyer);
  if (rich >= TASTE.rich) return QUARTER.noble;
  if (rich <= TASTE.poor) return QUARTER.poor;
  return QUARTER[TRADES[buyer.trade] ?? 'craft'];
}

/** How well a place suits a quarter: near its own kind, far from what it cannot stand, high or low, close or at the edge. */
export function suits(world: World, c: City, quarter: number, x: number, y: number, away: number): number {
  let own = 0;
  let foul = 0;
  for (const b of c.buildings) {
    const d = Math.hypot(b.x + b.w / 2 - x, b.y + b.h / 2 - y);
    if (d >= TASTE.reach) continue;
    const near = 1 - d / TASTE.reach;
    if (b.quarter === quarter) own += near;
    else foul += near * SHUNS[quarter * QUARTERS.length + b.quarter];
  }
  const rise = world.height[world.at(Math.floor(x), Math.floor(y))] - world.height[world.at(Math.floor(c.x), Math.floor(c.y))];
  return Math.min(TASTE.most, own * TASTE.own * 2) - foul * 2 + AWAY[quarter] * Math.min(away, 14) + Math.max(-1.5, Math.min(1.5, rise * HIGH[quarter]));
}

/** What a quarter looks like: the houses of the rich are a step ahead of the age, those of the poor a step behind. */
export function lookFor(quarter: number, type: number, look: number): number {
  if (type !== BUILDING.house) return look;
  return quarter === QUARTER.noble ? Math.min(2, look + 1) : quarter === QUARTER.poor ? Math.max(0, look - 1) : look;
}

/** The quarters of a town and how many houses and workshops stand in each, biggest first. */
export function quartersOf(c: City): Array<{ key: QuarterKey; n: number }> {
  const n = new Array<number>(QUARTERS.length).fill(0);
  for (const b of c.buildings) n[b.quarter]++;
  return QUARTERS.map((key, k) => ({ key, n: n[k] })).filter((one) => one.n > 0 && one.key !== 'plaza').sort((a, b) => b.n - a.n);
}
