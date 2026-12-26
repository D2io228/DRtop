import { BUILDING, JOB, secondsToTicks, SHOT, SOLDIER } from '../../engine/config';
import type { Sim } from '../../engine/Sim';
import { NONE } from '../../sim/Creatures';
import { passable } from '../../sim/Ground';
import { face } from '../../sim/Travel';
import { STAND, type Building } from '../../world/Building';
import type { City } from '../City';
import { reachOf } from '../Combat';
import { within } from '../Ring';
import { intruder } from '../../plague/Risen';
import { WAY, walkTo } from '../Walk';
import { finish, middleX, middleY, type Trade } from './trade';

/** `spot` of somebody who trains instead of standing guard. */
export const TRAINING = -1;

/** A dry tile that can be stood on, or -1. */
function footing(s: Sim, x: number, y: number): number {
  const tile = s.world.at(x, y);
  return tile >= 0 && passable(s.world, tile, false) ? tile : -1;
}

/** Where a guard is needed: where the enemy is, inside a gate, or beyond the last houses. -1 = nowhere in particular. */
function post(s: Sim, i: number, city: City): number {
  const { rng, raids } = s;
  const { pool } = s.animals;
  const raider = raids.nearest(s, city, pool.x[i], pool.y[i]);
  const enemy = raider >= 0 ? raider : s.plagues.prowled(city.id) ? intruder(s, city, pool.x[i], pool.y[i]) : -1;
  if (enemy >= 0) return footing(s, pool.x[enemy], pool.y[enemy]);
  const { walls, buildings, ring } = city;
  for (let n = 0; n < 8 && walls.length > 0; n++) {
    const b = walls[rng.int(0, walls.length - 1)];
    if (b.type !== BUILDING.gate && n < 6) continue;
    for (let k = 0; k < 4; k++) {
      const tile = footing(s, b.x + 0.5 + rng.range(-2.5, 2.5), b.y + 0.5 + rng.range(-2.5, 2.5));
      if (tile >= 0 && (!ring || within(ring, tile % s.world.w, (tile / s.world.w) | 0))) return tile;
    }
  }
  if (buildings.length === 0) return -1;
  const b = buildings[rng.int(0, buildings.length - 1)];
  const dx = b.x + b.w / 2 - city.x;
  const dy = b.y + b.h / 2 - city.y;
  const d = Math.max(1, Math.hypot(dx, dy));
  return footing(s, city.x + dx + (dx / d) * SOLDIER.beyond, city.y + dy + (dy / d) * SOLDIER.beyond);
}

/** Stands guard around the town, trains at the barracks, and is where the enemy is. */
export const soldier: Trade = {
  begin(s, i, city) {
    const { pool } = s.animals;
    const b = s.world.buildings[pool.work[i]];
    if (!b || b.stand !== STAND.whole) return false;
    pool.spot[i] = s.tick >= city.alarm && s.rng.float() < SOLDIER.trains ? TRAINING : post(s, i, city);
    return true;
  },
  labor(s, i, city) {
    const { pool } = s.animals;
    const b = s.world.buildings[pool.work[i]];
    if (!b || b.city !== city.id || b.stand !== STAND.whole) return finish(s, i);
    if (pool.spot[i] === TRAINING) return train(s, i, city, b);
    if (pool.strokes[i] === 0) {
      const hurry = s.raids.under(city.id) || s.plagues.prowled(city.id) ? 1.7 : 0.9;
      const way = walkTo(s, i, middleX(s, pool.spot[i]), middleY(s, pool.spot[i]), 0.6, hurry);
      if (way === WAY.blocked) return finish(s, i);
      if (way === WAY.going) return;
      pool.strokes[i] = 1;
      pool.until[i] = s.tick + (hurry > 1 ? 0 : secondsToTicks(s.rng.range(SOLDIER.watch[0], SOLDIER.watch[1])));
      // Eyes toward the wilderness.
      face(s, i, pool.x[i] * 2 - city.x);
      return;
    }
    if (s.tick >= pool.until[i]) finish(s, i);
  },
};

/** Blows against a post, or arrows at a target. Everybody learns from the others. */
function train(s: Sim, i: number, city: City, b: Building): void {
  const { effects, rng } = s;
  const { pool } = s.animals;
  const archer = reachOf(s, i) > 0;
  const x = b.x + 0.3 + (i % 4) * 0.8;
  const way = walkTo(s, i, x, b.y + b.h + 0.6 + (i % 2) * 0.5, 0.4);
  if (way === WAY.blocked) return finish(s, i);
  if (way === WAY.going) return;
  const side = i % 2 === 0 ? 1 : -1;
  face(s, i, pool.x[i] + side);
  if (archer) {
    s.projectiles.fire(s, SHOT.arrow, i, pool.x[i] + side * 2.2, pool.y[i], NONE, 0, 'slain');
    effects.sound('bow', pool.x[i], pool.y[i], 0.5, rng.range(0.94, 1.06));
  } else {
    effects.burst('chips', pool.x[i] + side * 0.5, pool.y[i], 0.5, 0.5);
    effects.sound('chop', pool.x[i], pool.y[i], 0.4, rng.range(1.2, 1.4));
  }
  if (++pool.strokes[i] < SOLDIER.strokes) return;
  city.drill = Math.min(1, city.drill + SOLDIER.bout / Math.max(1, city.jobs[JOB.soldier]));
  finish(s, i);
}
