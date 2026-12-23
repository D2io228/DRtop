import { GOOD, STAGE, TRADE } from '../../engine/config';
import type { Sim } from '../../engine/Sim';
import { passable } from '../../sim/Ground';
import { isBare } from '../../sim/Planting';
import { setTree, uproot } from '../../sim/Trees';
import { radiusOf, wayOf, type City } from '../City';
import { wrong } from '../Grudges';
import { WAY, walkTo } from '../Walk';
import { bag, finish, middleX, middleY, type Trade } from './trade';

/** Tiles compared before one tree is chosen. */
const CHOICES = 60;
/** Wood in a trunk by stage. */
const WOOD = new Float32Array(8);
WOOD[STAGE.sapling] = TRADE.chop.sapling;
WOOD[STAGE.mature] = TRADE.chop.mature;
WOOD[STAGE.old] = TRADE.chop.old;
WOOD[STAGE.snag] = TRADE.chop.mature;
WOOD[STAGE.charred] = TRADE.chop.mature * 0.4;
WOOD[STAGE.log] = TRADE.chop.mature * 0.6;

/** The best tree to fell around a city, or -1: not far from the person, not far from home. */
function findTree(s: Sim, i: number, city: City): number {
  const { world, rng } = s;
  const { x, y } = s.animals.pool;
  const reach = radiusOf(city) + 6;
  const land = world.landmass[world.at(city.x, city.y)];
  let best = -1;
  let least = Infinity;
  for (let n = 0; n < CHOICES; n++) {
    // The first tries are close by: a forest is worked from its edge.
    const span = reach * (0.35 + (0.65 * n) / CHOICES);
    const tx = Math.floor(city.x + rng.range(-span, span));
    const ty = Math.floor(city.y + rng.range(-span, span));
    if (!world.inside(tx, ty)) continue;
    const j = ty * world.w + tx;
    if (WOOD[world.treeStage[j]] < 2 || world.landmass[j] !== land || world.fire[j] !== 0 || !passable(world, j, false)) continue;
    const way = Math.abs(tx - x[i]) + Math.abs(ty - y[i]) + (Math.abs(tx - city.x) + Math.abs(ty - city.y)) * 0.8 - WOOD[world.treeStage[j]];
    if (way >= least) continue;
    least = way;
    best = j;
  }
  return best;
}

/** Goes to a tree and swings the axe. Returns true once it lies on the ground, or cannot be reached. */
export function chop(s: Sim, i: number, tile: number): boolean {
  const { world, effects, rng } = s;
  const { pool } = s.animals;
  const wood = WOOD[world.treeStage[tile]];
  if (wood === 0) return true;
  const x = middleX(s, tile);
  const y = middleY(s, tile);
  const way = walkTo(s, i, x, y + 0.1, 0.85);
  if (way === WAY.blocked) return true;
  if (way === WAY.going) return false;
  effects.burst('chips', (pool.x[i] + x) / 2, y, 1, 0.5);
  effects.sound('chop', x, y, 0.8, rng.range(0.92, 1.08));
  if (++pool.strokes[i] < (wood < 2 ? 1 : TRADE.chop.strokes)) return false;
  pool.strokes[i] = 0;
  bag(s, i, GOOD.wood, wood);
  uproot(s, tile, x, y, pool.x[i] < x ? 1 : -1);
  return true;
}

/** Neighbors of a stump where young trees may stand, the stump itself first. */
const AROUND = [[0, 0], [1, 1], [-1, 1], [1, -1], [-1, -1], [2, 0], [-2, 0], [0, 2]] as const;

/** Puts young trees of the same kind into the ground where an old one stood. */
function replant(s: Sim, i: number, tile: number, species: number, most: number): void {
  const { world, effects } = s;
  const { w } = world;
  let left = most;
  for (const [dx, dy] of AROUND) {
    const x = (tile % w) + dx;
    const y = ((tile / w) | 0) + dy;
    if (left === 0) break;
    if (!world.inside(x, y) || !isBare(world, y * w + x)) continue;
    setTree(world, y * w + x, species, STAGE.sapling);
    effects.burst('leaves', x + 0.5, y + 0.6, 0.5, 0.2);
    left--;
  }
  effects.sound('dig', s.animals.pool.x[i], s.animals.pool.y[i], 0.7, 1.1);
}

/** Strangers with axes on the land of those who love their trees make enemies. */
function offend(s: Sim, city: City, tile: number): void {
  const owner = s.cities.get(s.world.owner[tile]);
  if (owner && owner.realm !== city.realm && wayOf(owner).forest) wrong(s, s.kingdoms.get(owner.realm), s.kingdoms.get(city.realm), 'felling');
}

export const woodcutter: Trade = {
  begin(s, i, city) {
    if (city.goodsRoom > 0 && city.stock[GOOD.wood] >= city.goodsRoom * 0.6) return false;
    const tile = findTree(s, i, city);
    if (tile < 0) return false;
    s.animals.pool.spot[i] = tile;
    return true;
  },
  labor(s, i, city) {
    const { pool } = s.animals;
    const tile = pool.spot[i];
    const before = s.world.treeStage[tile];
    const species = s.world.treeSpecies[tile];
    if (!chop(s, i, tile)) return;
    if (before !== STAGE.none && s.world.treeStage[tile] === STAGE.none) {
      offend(s, city, tile);
      const { replant: most } = wayOf(city);
      if (most > 0) replant(s, i, tile, species, most);
    }
    finish(s, i);
  },
};

