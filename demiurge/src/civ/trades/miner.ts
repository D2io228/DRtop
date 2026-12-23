import { BUILDING, GOOD, INDUSTRY, RESOURCES, secondsToTicks } from '../../engine/config';
import type { Sim } from '../../engine/Sim';
import { STATE } from '../../sim/Creatures';
import { leave } from '../../sim/Shelter';
import { face } from '../../sim/Travel';
import { STAND, type Building } from '../../world/Building';
import { doorX, doorY, goodsOf, wayOf, type City } from '../City';
import { enter } from '../Home';
import { craftOf, isMetal, quarryYield, veinNear } from '../Supply';
import { WAY, walkTo } from '../Walk';
import { bag, finish, type Trade } from './trade';

const GEMS = RESOURCES.findIndex(({ key }) => key === 'gems');
const SHIFT = secondsToTicks(INDUSTRY.mine.seconds);
/** `strokes` while somebody is on their way out of the mine. */
const BELOW = 1;

/** Breaks stone in the quarry, or goes underground for ore and gold. */
export const miner: Trade = {
  begin(s, i, city) {
    const { pool } = s.animals;
    const b = s.world.buildings[pool.work[i]];
    if (!b || b.stand !== STAND.whole || goodsOf(city) >= city.goodsRoom) return false;
    if (b.type === BUILDING.mine && veinNear(s, city, b) < 0) return false;
    pool.spot[i] = b.id;
    return true;
  },
  labor(s, i, city) {
    const b = s.world.buildings[s.animals.pool.spot[i]];
    if (!b || b.city !== city.id || b.stand !== STAND.whole) return finish(s, i);
    if (b.type === BUILDING.mine) dig(s, i, b, city);
    else hew(s, i, b, city);
  },
};

/** Good tools bring more out of the rock. */
const skill = (city: City): number => (1 + craftOf(city)) * wayOf(city).mining;

function hew(s: Sim, i: number, b: Building, city: City): void {
  const { effects, rng, world } = s;
  const { pool } = s.animals;
  const x = b.x + 0.4 + (i % 3) * 0.6;
  const way = walkTo(s, i, x, b.y + b.h + 0.25, 0.4);
  if (way === WAY.blocked) return finish(s, i);
  if (way === WAY.going) return;
  const side = i % 2 === 0 ? 1 : -1;
  face(s, i, pool.x[i] + side);
  effects.burst('pick', pool.x[i] + side * 0.35, pool.y[i], 1, 0.35);
  effects.sound('pick', pool.x[i], pool.y[i], 0.7, rng.range(0.9, 1.1));
  if (++pool.strokes[i] < INDUSTRY.quarry.strokes) return;
  pool.strokes[i] = 0;
  bag(s, i, GOOD.stone, INDUSTRY.quarry.stone * quarryYield(world, b) * skill(city));
  finish(s, i);
}

function dig(s: Sim, i: number, b: Building, city: City): void {
  const { world } = s;
  const { pool } = s.animals;
  if (pool.strokes[i] !== BELOW || pool.inside[i] !== b.id) {
    const way = walkTo(s, i, doorX(world, b), doorY(world, b), 0.45);
    if (way === WAY.blocked) return finish(s, i);
    if (way === WAY.going) return;
    enter(s, i, b);
    pool.strokes[i] = BELOW;
    pool.until[i] = s.tick + SHIFT;
    return;
  }
  // Back in the daylight, with whatever the vein has given.
  leave(s, i);
  pool.state[i] = STATE.work;
  pool.strokes[i] = 0;
  const vein = veinNear(s, city, b);
  if (vein < 0) return finish(s, i);
  const kind = world.resource[vein];
  const { ore, gold, gems, cost } = INDUSTRY.mine;
  if (isMetal(kind)) bag(s, i, GOOD.ore, ore * skill(city));
  else bag(s, i, GOOD.gold, (kind === GEMS ? gems : gold) * skill(city));
  if (world.resourceAmount[vein] <= cost) {
    world.resourceAmount[vein] = world.resource[vein] = 0;
    world.touch(vein);
    s.events.emit('vein.exhausted', 0, { city: city.id, resource: kind }, vein % world.w, (vein / world.w) | 0);
  } else world.resourceAmount[vein] -= cost;
  finish(s, i);
}
