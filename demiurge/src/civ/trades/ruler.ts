import { BUILDING, RULER, secondsToTicks } from '../../engine/config';
import type { Sim } from '../../engine/Sim';
import { STATE } from '../../sim/Creatures';
import { leave } from '../../sim/Shelter';
import { face } from '../../sim/Travel';
import { STAND, type Building } from '../../world/Building';
import { inWork } from '../Bill';
import { doorX, doorY, radiusOf, type City } from '../City';
import { enter } from '../Home';
import { travelTo, WAY, walkTo } from '../Walk';
import { finish, type Trade } from './trade';

/** Stages of a round, kept in `strokes`. */
export const ROUND = { home: 0, court: 1, sits: 2, visit: 3, listens: 4 } as const;

/** Somewhere worth a look: a building site before anything else. */
function sight(s: Sim, city: City): Building | null {
  const { buildings } = city;
  if (buildings.length === 0) return null;
  for (let n = 0; n < 5; n++) {
    const b = buildings[s.rng.int(0, buildings.length - 1)];
    if (inWork(b)) return b;
  }
  return buildings[s.rng.int(0, buildings.length - 1)];
}

const hallOf = (city: City): Building | null => city.buildings.find((b) => b.type === BUILDING.hall && b.stand === STAND.whole) ?? null;

/** Holds court in the hall, and walks through the town to see how things are going. */
export const ruler: Trade = {
  begin(s, i, city) {
    const { pool } = s.animals;
    if (Math.hypot(pool.x[i] - city.x, pool.y[i] - city.y) > radiusOf(city) + 4) {
      // Crowned far away: the way to the throne comes first.
      pool.spot[i] = 0;
      return true;
    }
    const hall = hallOf(city);
    const court = hall !== null && s.rng.float() < RULER.courts;
    const b = court ? hall : sight(s, city);
    if (!b) return false;
    pool.spot[i] = b.id;
    return true;
  },
  labor(s, i, city) {
    const { pool } = s.animals;
    if (pool.spot[i] === 0) {
      const way = travelTo(s, i, city, city.x, city.y + 1, 2.5);
      if (way !== WAY.going) finish(s, i);
      return;
    }
    const b = s.world.buildings[pool.spot[i]];
    if (!b || b.city !== city.id || b.stand === STAND.ruin) return finish(s, i);
    if (pool.strokes[i] === ROUND.home) pool.strokes[i] = b.type === BUILDING.hall && b.stand === STAND.whole ? ROUND.court : ROUND.visit;
    if (pool.strokes[i] === ROUND.court) return toCourt(s, i, b);
    if (pool.strokes[i] === ROUND.visit) return visit(s, i, b);
    if (s.tick < pool.until[i]) {
      if (pool.strokes[i] === ROUND.listens && s.rng.float() < 0.2) s.effects.burst('talk', pool.x[i], pool.y[i], 1, 1.1);
      return;
    }
    if (pool.strokes[i] === ROUND.sits) {
      leave(s, i);
      pool.state[i] = STATE.work;
    }
    finish(s, i);
  },
};

function toCourt(s: Sim, i: number, b: Building): void {
  const { pool } = s.animals;
  const way = walkTo(s, i, doorX(s.world, b), doorY(s.world, b), 0.45, 0.85);
  if (way === WAY.going) return;
  if (way === WAY.blocked) return finish(s, i);
  enter(s, i, b);
  pool.strokes[i] = ROUND.sits;
  pool.until[i] = s.tick + secondsToTicks(s.rng.range(RULER.court[0], RULER.court[1]));
}

function visit(s: Sim, i: number, b: Building): void {
  const { pool } = s.animals;
  const way = walkTo(s, i, b.x + b.w / 2, b.y + b.h + 0.8, 0.8, 0.85);
  if (way === WAY.going) return;
  if (way === WAY.blocked) return finish(s, i);
  face(s, i, b.x + b.w / 2);
  pool.strokes[i] = ROUND.listens;
  pool.until[i] = s.tick + secondsToTicks(s.rng.range(RULER.visit[0], RULER.visit[1]));
}
