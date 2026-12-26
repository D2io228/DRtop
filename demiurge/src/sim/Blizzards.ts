import { BLIZZARD, CROP, FIRST_RACE, KIND_COUNT, STAGE, TICKS_PER_SECOND } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { STATE } from './Creatures';
import { reachOf, type Front } from './Fronts';
import { DEFS, SWIMS } from './Kinds';

export interface Blizzard {
  /** The clouds it comes from: they are part of the weather, only slower and colder than others. */
  readonly front: Front;
  readonly radius: number;
  age: number;
  /** Ticks. */
  readonly life: number;
  /** Who has frozen in it, and how many of them were people. */
  frozen: number;
  people: number;
  crops: number;
  /** The city it went over most recently, or 0. */
  city: number;
}

const RUN = 10;
const DT = RUN / TICKS_PER_SECOND;
/** Of so many rows of tiles one is looked at per run. */
const ROWS = 6;
/** Ticks from one howl to the next, a little less than it takes. */
const HOWL = 60;
/** Share of the cold that gets through to each kind of creature. */
const THIN = Float32Array.from({ length: KIND_COUNT }, (_, k) => {
  const home: readonly string[] = DEFS[k].habitat;
  if (SWIMS[k] === 1 || (k >= FIRST_RACE && DEFS[k].key === 'undead')) return 0;
  return home.includes('snow') ? BLIZZARD.furred : home.includes('tundra') || home.includes('taiga') ? BLIZZARD.hardy : 1;
});

/** Snowstorms that stay for a while: they bury fields and roads, hold everybody back, and freeze those who find no door. */
export class Blizzards implements System {
  readonly id = 'blizzards';
  readonly every = RUN;
  readonly list: Blizzard[] = [];
  private turn = 0;

  init(): void {
    this.list.length = 0;
    this.turn = 0;
  }

  call(s: Sim, x: number, y: number, radius: number): Blizzard {
    const { rng, weather } = s;
    const front = weather.call(s, 'snow', x, y, {
      length: radius * 1.25, depth: radius, chill: BLIZZARD.chill, growing: Math.round(BLIZZARD.rise * TICKS_PER_SECOND), pace: BLIZZARD.pace, dense: BLIZZARD.dense,
    });
    const blizzard: Blizzard = { front, radius, age: 0, life: Math.round(rng.range(BLIZZARD.life[0], BLIZZARD.life[1]) * TICKS_PER_SECOND), frozen: 0, people: 0, crops: 0, city: 0 };
    this.list.push(blizzard);
    s.effects.scatterBirds(x, y, radius);
    s.events.emit('blizzard.began', 2, { size: Math.round(radius * 2) }, x, y);
    return blizzard;
  }

  /** How hard it blows and snows at a place, 0..1; 0 outside of all blizzards. */
  at(s: Sim, x: number, y: number): number {
    for (const { front } of this.list) {
      const reach = reachOf(front);
      if (Math.abs(x - front.x) < reach && Math.abs(y - front.y) < reach) return s.weather.rainAt(x, y);
    }
    return 0;
  }

  /** Share of their pace that is left to walkers. */
  pace(s: Sim, x: number, y: number): number {
    return 1 - this.at(s, x, y) * (1 - BLIZZARD.slow);
  }

  tick(s: Sim): void {
    if (this.list.length === 0) return;
    this.turn = (this.turn + 1) % ROWS;
    for (let k = this.list.length - 1; k >= 0; k--) {
      const blizzard = this.list[k];
      blizzard.age += RUN;
      // It ends when its time is over, not when it has snowed enough.
      blizzard.front.water = 1;
      if (blizzard.age >= blizzard.life) blizzard.front.leaving = true;
      if (blizzard.age % HOWL === 0) s.effects.sound('blizzard', blizzard.front.x, blizzard.front.y, 0.9 * blizzard.front.grown, s.rng.range(0.85, 1.1));
      if (s.weather.fronts.includes(blizzard.front)) {
        this.bury(s, blizzard);
        continue;
      }
      this.list.splice(k, 1);
      const town = s.cities.get(blizzard.city);
      const { front, frozen, people, crops } = blizzard;
      s.events.emit('blizzard.over', people > 0 ? 2 : 1, { name: town?.name ?? '', city: town?.id ?? 0, frozen, people, crops }, front.x, front.y);
    }
    if (this.list.length > 0) this.freeze(s);
  }

  /** Whoever is out in it gets colder, and in the end lies down. */
  private freeze(s: Sim): void {
    const { animals, world, seasons, weather, rng } = s;
    const { pool } = animals;
    for (let i = 0; i < pool.count; i++) {
      if (pool.alive[i] === 0 || THIN[pool.species[i]] === 0) continue;
      const state = pool.state[i];
      if (state === STATE.dead || state === STATE.indoors || state === STATE.held || state === STATE.hibernate) continue;
      const { [i]: x } = pool.x;
      const { [i]: y } = pool.y;
      const force = this.at(s, x, y);
      const tile = world.at(x, y);
      if (force <= 0 || tile < 0 || world.fire[tile] !== 0) continue;
      const cold = Math.min(1, (BLIZZARD.chill - seasons.airAt(world, tile)) / BLIZZARD.frost);
      if (cold <= 0) continue;
      const lee = world.treeStage[tile] >= STAGE.sapling || this.byTheFire(s, i, x, y) ? BLIZZARD.lee : 1;
      pool.health[i] -= BLIZZARD.bite * THIN[pool.species[i]] * force * weather.snowShare(s, tile) * cold * lee * DT;
      pool.hurtAt[i] = s.tick;
      if (rng.float() < 0.05 * force) s.effects.burst('breath', x, y - 0.6, 0.5);
      if (pool.health[i] > 0) continue;
      const blizzard = this.nearest(x, y);
      blizzard.frozen++;
      if (pool.species[i] >= FIRST_RACE) blizzard.people++;
      animals.kill(s, i, 'cold');
    }
  }

  /** In the middle of every settlement burns a fire. */
  private byTheFire({ animals, cities }: Sim, i: number, x: number, y: number): boolean {
    const city = cities.get(animals.pool.city[i]);
    return city !== null && Math.hypot(city.x - x, city.y - y) < BLIZZARD.fire;
  }

  private nearest(x: number, y: number): Blizzard {
    let [best] = this.list;
    for (const b of this.list) if (Math.hypot(b.front.x - x, b.front.y - y) < Math.hypot(best.front.x - x, best.front.y - y)) best = b;
    return best;
  }

  /** Crops break below the snow. */
  private bury(s: Sim, blizzard: Blizzard): void {
    const { world, rng, weather } = s;
    const { front } = blizzard;
    const reach = reachOf(front);
    const chance = BLIZZARD.crops * DT * ROWS;
    const x0 = Math.max(0, Math.floor(front.x - reach));
    const x1 = Math.min(world.w - 1, Math.floor(front.x + reach));
    const y1 = Math.min(world.h - 1, Math.floor(front.y + reach));
    let y = Math.max(0, Math.floor(front.y - reach));
    y += (this.turn - (y % ROWS) + ROWS) % ROWS;
    for (; y <= y1; y += ROWS) {
      for (let i = y * world.w + x0, end = y * world.w + x1; i <= end; i++) {
        if (world.owner[i] !== 0 && world.drift[i] > 0) blizzard.city = world.owner[i];
        if (world.crop[i] < CROP.sown || world.drift[i] < BLIZZARD.buries * 255 || rng.float() > chance) continue;
        if (weather.rainAt((i % world.w) + 0.5, y + 0.5) <= 0) continue;
        world.crop[i] = CROP.tilled;
        blizzard.crops++;
      }
    }
  }
}
