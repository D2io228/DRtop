import { ARM, BUILDING, GOOD, JOB, RIDING, STEP, TICKS_PER_SEASON } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { radiusOf } from '../civ/City';
import { STATE } from '../sim/Creatures';
import { STAND, type Building } from '../world/Building';
import { TRIP } from '../trade/Caravans';
import { HORSE, keep } from './Herd';

/** Horses under riders, stables, and the lights that ships steer by. */
export class Transport implements System {
  readonly id = 'transport';
  readonly every = RIDING.every;
  /** Lighthouses that burn; people on horseback right now, and loads that went by cart since the world began. */
  readonly lights: Building[] = [];
  riders = 0;
  carted = 0;

  init(s: Sim): void {
    this.riders = this.carted = 0;
    this.look(s);
  }

  tick(s: Sim): void {
    this.look(s);
    this.ride(s);
    const turn = Math.floor(s.tick / RIDING.every);
    const seasons = Math.floor(TICKS_PER_SEASON / RIDING.every);
    for (const c of s.cities.list) if ((turn + c.id) % seasons === 0) keep(s, c);
  }

  private look(s: Sim): void {
    this.lights.length = 0;
    for (const c of s.cities.list) for (const b of c.buildings) if (b.type === BUILDING.lighthouse && b.stand === STAND.whole) this.lights.push(b);
  }

  /** Does somebody keep a fire for ships near this place? */
  lit(x: number, y: number): boolean {
    for (const b of this.lights) if (Math.abs(b.x - x) < RIDING.shines && Math.abs(b.y - y) < RIDING.shines && Math.hypot(b.x - x, b.y - y) < RIDING.shines) return true;
    return false;
  }

  /** Whoever sets out alone on a long way takes a horse from the stable, and brings it back. */
  private ride(s: Sim): void {
    const { pool } = s.animals;
    this.riders = 0;
    for (let i = 0; i < pool.count; i++) {
      if (pool.alive[i] === 0) continue;
      const far = pool.errand[i] !== 0 || (pool.army[i] !== 0 && (pool.arm[i] & ARM.horse) !== 0) || (pool.task[i] === JOB.trader && pool.step[i] === STEP.labor && (pool.strokes[i] === TRIP.away || pool.strokes[i] === TRIP.back) && !s.trade.caravans.of(s, i));
      if (far) s.tidings.lodge(s, i);
      if (pool.mount[i] === 0 && !far) continue;
      if (pool.state[i] === STATE.dead || pool.boat[i] !== 0) {
        if (pool.mount[i] !== 0) this.loose(s, i);
        continue;
      }
      const c = s.cities.get(pool.city[i]);
      const home = c && Math.hypot(pool.x[i] - c.x, pool.y[i] - c.y) < radiusOf(c) ? c : null;
      if (pool.mount[i] === 0) {
        if (!home || home.stock[GOOD.horses] < 1 || pool.state[i] === STATE.sleep) continue;
        home.stock[GOOD.horses]--;
        pool.mount[i] = 1 + (pool.variant[i] % 3);
      } else if (!far) {
        if (home) {
          home.stock[GOOD.horses]++;
          pool.mount[i] = 0;
        } else if (!c) this.loose(s, i);
      }
      if (pool.mount[i] !== 0) this.riders++;
    }
  }

  /** Nobody holds the reins any more: it runs. */
  private loose(s: Sim, i: number): void {
    const { pool } = s.animals;
    pool.mount[i] = 0;
    s.animals.spawn(s, HORSE, pool.x[i], pool.y[i]);
  }
}
