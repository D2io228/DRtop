import { COMMERCE, FOODS, GOOD, GOODS, JOB, RAID } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { foodOf, hungerOf, wayOf, type City } from './City';
import { resents } from './Grudges';
import { forceOf } from './Supply';
import { wallState } from './Walls';

const { price } = COMMERCE;
/** What warriors look for first. */
const BY_WORTH = GOODS.map((_, g) => g).sort((a, b) => price[b] - price[a]);

export const worthOfLoad = (good: number, amount: number): number => price[good] * amount;

/** What a raider would take now, or -1 when there is nothing worth the trouble. */
export function prize(c: City, debt: boolean): number {
  if (debt && c.stock[GOOD.gold] >= 1) return GOOD.gold;
  let best = -1;
  let most = 3;
  for (let g = 0; g < GOODS.length; g++) {
    // Nobody drags logs and boulders through a battle.
    if (g === GOOD.wood || g === GOOD.stone) continue;
    const worth = worthOfLoad(g, Math.min(c.stock[g], RAID.bag / (g < FOODS ? 1 : 2)));
    if (worth <= most) continue;
    most = worth;
    best = g;
  }
  return best;
}

/** What `n` warriors could carry away. */
function haul(c: City, n: number, hungry: boolean): number {
  let hands = n;
  let worth = 0;
  for (const g of BY_WORTH) {
    if (g === GOOD.wood || g === GOOD.stone || hands <= 0) continue;
    const bag = RAID.bag / (g < FOODS ? 1 : 2);
    const loads = Math.min(hands, c.stock[g] / bag);
    hands -= loads;
    worth += worthOfLoad(g, loads * bag) * (g < FOODS && hungry ? 2 : 1);
  }
  return worth;
}

/** What stands in the way of a raid: guards, their weapons, and walls. */
export function defenseOf(s: Sim, c: City): number {
  const { whole, all } = wallState(s, c);
  return c.jobs[JOB.soldier] * RAID.guard * (1 + forceOf(c)) + (all === 0 ? 0 : (whole / all) * RAID.wall);
}

/** The most rewarding city to march on with `n` warriors, or null. */
export function bestTarget(s: Sim, c: City, n: number): City | null {
  const { world } = s;
  const way = wayOf(c);
  const realm = s.kingdoms.get(c.realm);
  const land = world.landmass[world.at(c.x, c.y)];
  const hungry = foodOf(c) < hungerOf(c) * 0.4;
  let best: City | null = null;
  let most: number = RAID.least;
  if (!realm || !way.marches) return null;
  for (const o of s.cities.list) {
    if (o.realm === c.realm || Math.hypot(o.x - c.x, o.y - c.y) > RAID.reach || o.members.length === 0 || world.landmass[world.at(o.x, o.y)] !== land) continue;
    if (s.diplomacy.friends(c.realm, o.realm)) continue;
    // After a raid they are awake there, and the stores are bare.
    if (s.tick < o.alarm || (way.marches === 'debt' && !resents(s, realm, o.realm))) continue;
    // Guards who outnumber the band are not worth a try.
    if (o.jobs[JOB.soldier] * (1 + forceOf(o)) > n * (1 + forceOf(c)) * 1.3) continue;
    const d = s.routes.between(s, c, o);
    if (d > RAID.reach) continue;
    const worth = haul(o, n, hungry) * (way.marches === 'debt' ? 2 : 1) - defenseOf(s, o) - d * RAID.perTile;
    if (worth <= most) continue;
    most = worth;
    best = o;
  }
  return best;
}
