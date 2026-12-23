import { BUILDING_DEFS, GOOD, RENEW } from '../engine/config';
import { STAND, type Building } from '../world/Building';

/** Materials and strokes of the hammer that a piece of work takes. */
export interface Bill {
  readonly wood: number;
  readonly stone: number;
  readonly work: number;
}

/** Three bills per kind of building: new and simple, new and skilled, brought to the look of a new age. */
const BILLS: readonly Bill[] = BUILDING_DEFS.flatMap(({ wood, stone, work, later }) => {
  const all = wood + stone;
  const renewed = later ?? { wood: Math.ceil(wood * RENEW.wood), stone: Math.ceil(all * RENEW.stone) };
  return [{ wood, stone, work }, { ...(later ?? { wood, stone }), work }, { ...renewed, work: Math.max(2, Math.round(work * RENEW.work)) }];
});

/** What a new building of a kind takes. */
export const costOf = (type: number, look: number): Bill => BILLS[type * 3 + (look > 0 ? 1 : 0)];

/** What the work going on at a building takes: a new one, or a new look. */
export const billOf = (b: Building): Bill => BILLS[b.type * 3 + (b.next >= 0 ? 2 : b.look > 0 ? 1 : 0)];

/** Is there anything to build here, whoever lives in it meanwhile? */
export const inWork = (b: Building): boolean => b.stand === STAND.site || (b.stand === STAND.whole && b.next >= 0);

/** How far the work can go with what has been brought so far, 0..1. */
export function supplied(b: Building): number {
  const { wood, stone } = billOf(b);
  return Math.min(wood === 0 ? 1 : b.wood / wood, stone === 0 ? 1 : b.stone / stone);
}

/** What is still missing of a material. */
export function dueOf(b: Building, good: number): number {
  if (!inWork(b)) return 0;
  const { wood, stone } = billOf(b);
  return good === GOOD.wood ? Math.max(0, wood - b.wood) : good === GOOD.stone ? Math.max(0, stone - b.stone) : 0;
}
