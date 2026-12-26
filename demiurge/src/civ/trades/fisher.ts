import { BUILDING, GOOD, INDUSTRY, TRADE, WATER } from '../../engine/config';
import type { Sim } from '../../engine/Sim';
import { harborWork, tendBoat } from '../../sea/Shipyard';
import { passable } from '../../sim/Ground';
import { face } from '../../sim/Travel';
import { STAND, type Building } from '../../world/Building';
import { DX, DY } from '../../world/World';
import { foodOf, radiusOf, type City } from '../City';
import { WAY, walkTo } from '../Walk';
import { bag, finish, middleX, middleY, type Trade } from './trade';

const CHOICES = 60;

/** Water beside a tile with enough fish in it, or -1. */
export function fishingWater(s: Sim, tile: number): number {
  const { world } = s;
  const x = tile % world.w;
  const y = (tile / world.w) | 0;
  let best = -1;
  let most: number = TRADE.fish.least;
  for (let d = 0; d < 8; d++) {
    if (!world.inside(x + DX[d], y + DY[d])) continue;
    const j = tile + DY[d] * world.w + DX[d];
    if (world.water[j] === WATER.none || world.fish[j] <= most) continue;
    most = world.fish[j];
    best = j;
  }
  return best;
}

/** Water within a throw of a pier with the most fish in it, or -1. */
function pierWater(s: Sim, b: Building): number {
  const { world } = s;
  const { cast } = INDUSTRY;
  let best = -1;
  let most: number = TRADE.fish.least;
  for (let y = b.y - cast; y < b.y + b.h; y++) {
    for (let x = b.x - cast; x < b.x + b.w + cast; x++) {
      const j = y * world.w + x;
      if (!world.inside(x, y) || world.water[j] === WATER.none || world.building[j] !== 0 || world.fish[j] <= most) continue;
      most = world.fish[j];
      best = j;
    }
  }
  return best;
}

/** The pier somebody works on, if it stands. */
function pierOf(s: Sim, i: number): Building | null {
  const b = s.world.buildings[s.animals.pool.work[i]];
  return b && b.type === BUILDING.dock && b.stand === STAND.whole ? b : null;
}

/** A dry place at the water's edge, or -1. */
export function findShore(s: Sim, x: number, y: number, reach: number, land: number): number {
  const { world, rng } = s;
  let best = -1;
  let least = Infinity;
  for (let n = 0; n < CHOICES; n++) {
    const tx = Math.floor(x + rng.range(-reach, reach));
    const ty = Math.floor(y + rng.range(-reach, reach));
    if (!world.inside(tx, ty)) continue;
    const j = ty * world.w + tx;
    if (world.riverDistance[j] > 2 && !nearSea(s, tx, ty)) continue;
    if (world.water[j] !== WATER.none || world.landmass[j] !== land || !passable(world, j, false)) continue;
    const way = Math.abs(tx - x) + Math.abs(ty - y);
    if (way >= least || fishingWater(s, j) < 0) continue;
    least = way;
    best = j;
  }
  return best;
}

function nearSea({ world }: Sim, x: number, y: number): boolean {
  for (let d = 0; d < 8; d++) {
    if (world.inside(x + DX[d], y + DY[d]) && world.isDeep((y + DY[d]) * world.w + x + DX[d])) return true;
  }
  return false;
}

export const fisher: Trade = {
  begin(s, i, city: City) {
    if (harborWork(s, i, city)) return true;
    if (city.foodRoom > 0 && foodOf(city) >= city.foodRoom * 0.95) return false;
    const { pool } = s.animals;
    const land = s.world.landmass[s.world.at(city.x, city.y)];
    const pier = pierOf(s, i);
    if (pier && pierWater(s, pier) >= 0) {
      pool.spot[i] = pier.door;
      return true;
    }
    const old = pool.spot[i];
    // A good place is used again.
    if (pool.load[i] === 0 && old > 0 && old < s.world.size && s.world.water[old] === WATER.none && fishingWater(s, old) >= 0 && passable(s.world, old, false)) {
      return true;
    }
    const tile = findShore(s, city.x, city.y, radiusOf(city) + 4, land);
    if (tile < 0) return false;
    pool.spot[i] = tile;
    return true;
  },
  labor(s, i, city) {
    const { world, effects, rng } = s;
    const { pool } = s.animals;
    if (pool.spot[i] < 0) return tendBoat(s, i, city);
    const tile = pool.spot[i];
    const pier = pierOf(s, i);
    const own = pier !== null && pier.door === tile;
    // Several fishers share the planks.
    const way = walkTo(s, i, middleX(s, tile) + (own ? ((i % 3) - 1) * 0.3 : 0), middleY(s, tile) - (own ? 0.2 : 0), 0.3);
    if (way === WAY.blocked) return finish(s, i);
    if (way === WAY.going) return;
    const water = own ? pierWater(s, pier) : fishingWater(s, tile);
    if (water < 0) return finish(s, i);
    face(s, i, middleX(s, water));
    if (pool.strokes[i]++ === 0) {
      effects.burst('ring', middleX(s, water), middleY(s, water));
      effects.sound('splash', middleX(s, water), middleY(s, water), 0.2, 1.6);
    }
    if (pool.strokes[i] <= TRADE.fish.strokes) return;
    pool.strokes[i] = 0;
    world.fish[water] = Math.max(0, world.fish[water] - TRADE.fish.cost);
    bag(s, i, GOOD.fish, TRADE.fish.catch * rng.range(0.5, 1.2) * (own ? 1 + INDUSTRY.pier : 1));
    effects.burst('droplets', middleX(s, water), middleY(s, water), 1.2);
    effects.sound('fish', middleX(s, water), middleY(s, water), 0.5);
    finish(s, i);
  },
};
