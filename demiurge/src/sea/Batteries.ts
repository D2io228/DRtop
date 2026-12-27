import { BUILDING, JOB, secondsToTicks, SIEGE } from '../engine/config';
import { radiusOf, type City } from '../civ/City';
import type { Sim } from '../engine/Sim';
import { STATE } from '../sim/Creatures';
import { STAND } from '../world/Building';
import { shootAt } from './Gunnery';
import { atWar, realmOf, underWay } from './Waters';

/** Tiles from the middle of a town, besides its own radius, within which its towers are looked at. */
const NEAR = 14;
const EVERY = secondsToTicks(SIEGE.tower.every);

/** Towers near the shore shoot at enemy ships that come too close. `ticks` = since the last look. */
export function shoreGuns(s: Sim, ticks: number): void {
  const { fleet } = s.boats;
  const { range, force, high } = SIEGE.tower;
  for (const c of s.cities.list) {
    if (c.held !== 0 || c.walls.length === 0 || s.diplomacy.wars(c.realm) === 0) continue;
    for (let b = 0; b < fleet.count; b++) {
      if (!underWay(s, b) || Math.hypot(fleet.x[b] - c.x, fleet.y[b] - c.y) > radiusOf(c) + NEAR || !atWar(s, c.realm, realmOf(s, b))) continue;
      for (const tower of c.walls) {
        if (tower.type !== BUILDING.tower || tower.stand !== STAND.whole || (s.tick + tower.id * 7) % EVERY >= ticks) continue;
        const [x, y] = [tower.x + 0.5, tower.y + 0.5];
        const hand = Math.hypot(fleet.x[b] - x, fleet.y[b] - y) > range ? -1 : handOf(s, c, tower.id);
        if (hand < 0) continue;
        shootAt(s, hand, b, { x, y, z: high }, force);
        s.navy.fights.shelled(s, c.realm, b);
      }
    }
  }
}

/** Somebody who could stand on a tower. */
function handOf(s: Sim, c: City, from: number): number {
  const { pool } = s.animals;
  for (let n = 0; n < c.members.length; n++) {
    const i = c.members[(from + n) % c.members.length];
    if (pool.alive[i] === 1 && pool.city[i] === c.id && pool.state[i] <= STATE.indoors && pool.army[i] === 0 && pool.boat[i] === 0 && pool.job[i] !== JOB.none) return i;
  }
  return -1;
}
