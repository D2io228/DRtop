import { CROP, GOOD, STAGE, TRADE } from '../../engine/config';
import { hash01 } from '../../engine/Rng';
import type { Sim } from '../../engine/Sim';
import { cropPace } from '../../sim/Seasons';
import type { City } from '../City';
import { harvestOf } from '../Supply';
import { WAY, walkTo } from '../Walk';
import { bag, finish, middleX, middleY, type Trade } from './trade';
import { chop } from './woodcutter';

/** Nobody sows into frozen ground. */
const isFrozen = (s: Sim, tile: number): boolean => cropPace(s.seasons.airAt(s.world, tile)) === 0;

/** The tile of a farm that needs a hand the most, or -1. Ripe grain cannot wait. */
function nextTile(s: Sim, i: number): number {
  const { world } = s;
  const { pool } = s.animals;
  const farm = world.buildings[pool.work[i]];
  if (!farm) return -1;
  let best = -1;
  let least = Infinity;
  for (const j of farm.land) {
    const crop = world.crop[j];
    const ripe = crop >= CROP.ripe;
    if (!ripe && (crop >= CROP.sown || world.fire[j] !== 0 || isFrozen(s, j))) continue;
    const dx = middleX(s, j) - pool.x[i];
    const dy = middleY(s, j) - pool.y[i];
    // Two farmers rarely walk to the same tile: each likes some better than others.
    const way = Math.sqrt(dx * dx + dy * dy) + hash01(j, i, 7) * 1.6 - (ripe ? 3 : 0);
    if (way >= least) continue;
    least = way;
    best = j;
  }
  return best;
}

function turn({ world }: Sim, tile: number, crop: number): void {
  world.crop[tile] = crop;
  world.grass[tile] = 0;
  world.touchGrass(tile);
}

export const farmer: Trade = {
  begin(s, i, _city: City) {
    const tile = nextTile(s, i);
    if (tile < 0) return false;
    s.animals.pool.spot[i] = tile;
    return true;
  },
  labor(s, i, city) {
    const { world, effects, rng } = s;
    const { pool } = s.animals;
    const tile = pool.spot[i];
    if (world.field[tile] !== pool.work[i]) return finish(s, i);
    if (world.treeStage[tile] !== STAGE.none) {
      if (chop(s, i, tile)) finish(s, i);
      return;
    }
    const ripe = world.crop[tile] >= CROP.ripe;
    // Somebody else was faster, or the first frost: no reason to walk any farther.
    if (!ripe && (world.crop[tile] >= CROP.sown || isFrozen(s, tile))) return finish(s, i);
    const way = walkTo(s, i, middleX(s, tile), middleY(s, tile), 0.4);
    if (way === WAY.blocked) return finish(s, i);
    if (way === WAY.going) return;
    effects.burst(ripe ? 'straw' : 'clods', pool.x[i] + 0.3, pool.y[i], 0.5, 0.1);
    effects.sound(ripe ? 'rustle' : 'dig', pool.x[i], pool.y[i], 0.6, rng.range(0.9, 1.1));
    if (++pool.strokes[i] < (ripe ? TRADE.farm.reap : TRADE.farm.sow)) return;
    pool.strokes[i] = 0;
    // A wide throw of seed, or a sweep of the scythe, reaches the furrows on both sides.
    for (let j = tile - 1; j <= tile + 1; j++) {
      if (world.field[j] !== pool.work[i] || world.treeStage[j] !== STAGE.none || world.fire[j] !== 0) continue;
      if (ripe !== world.crop[j] >= CROP.ripe || (!ripe && (world.crop[j] >= CROP.sown || isFrozen(s, j)))) continue;
      if (ripe) bag(s, i, GOOD.grain, TRADE.farm.grain * harvestOf(city) * (0.5 + world.fertilityAt(j)));
      turn(s, j, ripe ? CROP.tilled : CROP.sown);
    }
    finish(s, i);
  },
};
