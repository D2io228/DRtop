import { FATE, JOB, KNOWLEDGE, LESSON, SCHOLAR, secondsToTicks } from '../../engine/config';
import type { Sim } from '../../engine/Sim';
import { STATE } from '../../sim/Creatures';
import { passable } from '../../sim/Ground';
import { leave } from '../../sim/Shelter';
import { STAND, type Building } from '../../world/Building';
import { doorX, doorY, type City } from '../City';
import { enter } from '../Home';
import { studyAt } from '../../culture/Schools';
import { learn, witOf } from '../Knowledge';
import { WAY, walkTo } from '../Walk';
import { finish, middleX, middleY, type Trade } from './trade';
import { paceOf } from '../../folk/Skill';

/** Stages of a study, kept in `strokes`. */
export const STUDY = { out: 0, watch: 1, back: 2, write: 3 } as const;
const WATCH = secondsToTicks(SCHOLAR.watch);
const WRITE = secondsToTicks(SCHOLAR.study);

/** Somewhere near the temple where there is something to look at, or -1. */
function sight(s: Sim, city: City, b: Building): number {
  const { world, rng } = s;
  // Every other time the people themselves are the riddle.
  if (city.members.length > 1 && rng.float() < 0.5) {
    const i = city.members[rng.int(0, city.members.length - 1)];
    const tile = world.at(s.animals.pool.x[i], s.animals.pool.y[i]);
    if (tile >= 0 && Math.hypot((tile % world.w) - b.x, ((tile / world.w) | 0) - b.y) < SCHOLAR.reach * 2 && passable(world, tile, false)) return tile;
  }
  for (let n = 0; n < 6; n++) {
    const angle = rng.range(0, Math.PI * 2);
    const away = rng.range(3, SCHOLAR.reach);
    const tile = world.at(b.x + b.w / 2 + Math.cos(angle) * away, b.y + b.h + Math.sin(angle) * away);
    if (tile >= 0 && passable(world, tile, false)) return tile;
  }
  return -1;
}

/** Goes out to look at the world, and back to the temple to write down what it means. */
export const scholar: Trade = {
  begin(s, i, city) {
    const { pool } = s.animals;
    const b = s.world.buildings[pool.work[i]];
    if (!b || b.stand !== STAND.whole) return false;
    const tile = sight(s, city, b);
    if (tile < 0) return false;
    pool.spot[i] = tile;
    return true;
  },
  labor(s, i, city) {
    const { pool } = s.animals;
    const b = s.world.buildings[pool.work[i]];
    if (!b || b.city !== city.id || b.stand !== STAND.whole) return finish(s, i);
    switch (pool.strokes[i]) {
      case STUDY.out: {
        const way = walkTo(s, i, middleX(s, pool.spot[i]), middleY(s, pool.spot[i]), 1.2);
        if (way === WAY.going) return;
        if (way === WAY.blocked) return finish(s, i);
        pool.strokes[i] = STUDY.watch;
        pool.until[i] = s.tick + WATCH;
        return;
      }
      case STUDY.watch:
        if (s.tick < pool.until[i]) return;
        s.effects.burst('talk', pool.x[i], pool.y[i], 1, 1.1);
        pool.strokes[i] = STUDY.back;
        return;
      case STUDY.back: {
        const way = walkTo(s, i, doorX(s.world, b), doorY(s.world, b), 0.45);
        if (way === WAY.going) return;
        if (way === WAY.blocked) return finish(s, i);
        enter(s, i, b);
        pool.strokes[i] = STUDY.write;
        pool.until[i] = s.tick + WRITE;
        return;
      }
      default: {
        // Called away in the middle of a thought: it is lost.
        if (pool.inside[i] !== b.id) return finish(s, i);
        leave(s, i);
        pool.state[i] = STATE.work;
        const realm = s.kingdoms.get(city.realm);
        if (realm) learn(s, realm, LESSON.scholars, KNOWLEDGE.study * studyAt(city, b.type) * witOf(realm) * (1 + pool.wits[i] + paceOf(s, i, JOB.scholar)) * FATE.toil[s.auras.at(s.world, pool.x[i], pool.y[i])]);
        s.effects.burst('insight', doorX(s.world, b), b.y + b.h - 0.2, 0.5, 1.6);
        finish(s, i);
      }
    }
  },
};
