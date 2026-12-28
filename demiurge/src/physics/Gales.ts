import { AIR, CROP, GALE, GUST, TICKS_PER_SEASON, TICKS_PER_SECOND, TICKS_PER_YEAR, isRampart } from '../engine/config';
import { hash01 } from '../engine/Rng';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { STATE } from '../sim/Creatures';
import { MASS, SWIMS } from '../sim/Kinds';
import { STAND, type Building } from '../world/Building';
import type { Push } from './Push';
import { bringDown, exposureOf, holdOf, loadOf, stands } from './Windthrow';

const { cell: CELL } = AIR;
const QUIET = GALE.quietS * TICKS_PER_SECOND;
/** Creatures are looked at one in so many per run. */
const CROWD = 8;

/** What a gale has cost so far. */
export interface Damage {
  trees: number;
  houses: number;
  crops: number;
  /** Who was blown off their feet. */
  thrown: number;
}
const none = (): Damage => ({ trees: 0, houses: 0, crops: 0, thrown: 0 });

/**
 * What strong wind breaks. The load of a gust goes with the square of its force; what holds less than that
 * comes down: dead trees first, then those at the windward edge of a wood, then those behind them.
 * In ordinary weather there is nothing to look at, and that is all this costs.
 */
export class Gales implements System {
  readonly id = 'gales';
  readonly every = GALE.every;
  /** Since the world began. */
  readonly total = none();
  /** Since this gale began to do harm. */
  readonly toll = none();
  private readonly wind: Push = { x: 0, y: 0 };
  private turn = 0;
  private lastAt = 0;
  private sumX = 0;
  private sumY = 0;
  private city = 0;
  /** A great storm was under way: it tells its own story. */
  private named = false;

  init(): void {
    Object.assign(this.total, none());
    this.clear();
    this.turn = 0;
  }

  tick(s: Sim): void {
    this.turn = (this.turn + 1) % (GALE.rows * GALE.turns * CROWD);
    if (this.lastAt > 0 && s.tick - this.lastAt > QUIET) this.close(s);
    const gust = s.air.peak * (1 + GUST.gain);
    if (gust * gust < GALE.from) return;
    if (s.cyclones.list.length > 0) this.named = true;
    this.land(s);
    this.towns(s);
    if (gust > GALE.feet) this.crowd(s);
  }

  /** Woods and fields, some rows of cells per run. */
  private land(s: Sim): void {
    const { air, world, seasons } = s;
    const { wind } = this;
    const { cols, rows } = air;
    const { w, h, treeStage, crop } = world;
    const season = Math.floor((s.tick % TICKS_PER_YEAR) / TICKS_PER_SEASON);
    const least = GALE.from / (1 + GUST.gain) ** 2;
    for (let cy = this.turn % GALE.rows; cy < rows; cy += GALE.rows) {
      for (let cx = 0, c = cy * cols; cx < cols; cx++, c++) {
        const vx = air.x[c];
        const vy = air.y[c];
        const square = vx * vx + vy * vy;
        if (square < least) continue;
        const force = Math.sqrt(square);
        const gust = force * (1 + GUST.gain * air.gust((cx + 0.5) * CELL, (cy + 0.5) * CELL));
        const load = gust * gust;
        if (load < GALE.from) continue;
        const dirX = vx / force;
        const dirY = vy / force;
        for (let y = cy * CELL, y1 = Math.min(h, y + CELL); y < y1; y++) {
          for (let i = y * w + cx * CELL, i1 = Math.min(y * w + w, i + CELL); i < i1; i++) {
            if (crop[i] >= CROP.sown) this.lodge(s, i, load);
            if (treeStage[i] === 0 || !stands(world, i)) continue;
            const cold = season === 3 && seasons.airAt(world, i) < GALE.bareBelow;
            // The cheap question first: would it stand even in the open?
            const hold = holdOf(world, i);
            if (loadOf(world, i, gust, 1, cold) <= hold) continue;
            if (loadOf(world, i, gust, exposureOf(world, i % w, y, dirX, dirY), cold) <= hold) continue;
            wind.x = vx;
            wind.y = vy;
            bringDown(s, i, wind, force);
            this.count(s, 'trees', i % w, y, world.owner[i]);
          }
        }
      }
    }
  }

  /** Stalks are laid flat, ripe ones first. */
  private lodge(s: Sim, i: number, load: number): void {
    const { world, rng, effects } = s;
    const over = load - GALE.crop[world.crop[i] >= CROP.ripe ? 1 : 0];
    if (over <= 0 || rng.float() >= over * GALE.lodge) return;
    world.crop[i] = CROP.tilled;
    world.touch(i);
    const x = i % world.w;
    const y = Math.floor(i / world.w);
    effects.burst('leaves', x + 0.5, y + 0.5, 0.6, 0.6);
    this.count(s, 'crops', x, y, world.owner[i]);
  }

  private towns(s: Sim): void {
    const { list } = s.buildings;
    for (let k = list.length - 1 - (this.turn % GALE.turns); k >= 0; k -= GALE.turns) this.strain(s, list[k]);
  }

  /** Roofs go first; in the end the walls lie among them. */
  private strain(s: Sim, b: Building): void {
    const { air, effects, rng, things } = s;
    const x = b.x + b.w / 2;
    const y = b.y + b.h / 2;
    const gust = air.gustAt(x, y);
    const load = gust * gust;
    if (load < GALE.from) return;
    const over = load - standOf(b);
    if (over <= 0) return;
    const force = air.at(x, y, this.wind);
    s.buildings.damage(s, b, GALE.wreck * over, 'storm');
    const { wind } = this;
    effects.burst('debris', x + wind.x, y, 0.4, 0.8);
    if (rng.float() < over * 0.25) things.drop(s, b.look === 0 ? 'thatch' : 'plank', x, y, 1.4, wind.x * 5, wind.y * 5, 2 + force);
    if (b.health > 0) return;
    if (!isRampart(b.type)) this.count(s, 'houses', x, y, b.city);
  }

  /** Share of the pace that is left to a walker who goes this way (unit vector): against the wind less, with it a little more. */
  pace({ air }: Sim, x: number, y: number, dx: number, dy: number): number {
    const along = air.along(x, y, dx, dy);
    if (along > -GALE.calmly && along < GALE.calmly) return 1;
    const force = (Math.abs(along) - GALE.calmly) / (1 - GALE.calmly);
    return along > 0 ? 1 + GALE.along * Math.min(1.5, force) : Math.max(GALE.slowest, 1 - GALE.against * force);
  }

  /** Does it blow so hard at a place that everybody would rather be somewhere else? */
  howls({ air }: Sim, x: number, y: number, from: number = GALE.dread): boolean {
    return air.peak > from && air.forceAt(x, y) > from;
  }

  /** The light ones lose their feet. */
  private crowd(s: Sim): void {
    const { animals, air, bodies, rng } = s;
    const { pool } = animals;
    const { wind } = this;
    for (let i = this.turn % CROWD; i < pool.count; i += CROWD) {
      if (pool.alive[i] === 0 || pool.boat[i] !== 0) continue;
      const species = pool.species[i];
      const state = pool.state[i];
      if (SWIMS[species] === 1 || state === STATE.dead || state === STATE.held || state === STATE.indoors || state === STATE.airborne || state === STATE.dizzy || state === STATE.swim) continue;
      const x = pool.x[i];
      const y = pool.y[i];
      const over = air.gustAt(x, y) - GALE.feet - MASS[species] * GALE.perMass;
      if (over <= 0 || rng.float() >= GALE.tumble * over) continue;
      const force = air.at(x, y, wind);
      const along = (GALE.toss[0] * (1 + over)) / Math.max(0.1, force);
      bodies.launch(s, i, wind.x * along, wind.y * along, GALE.toss[1]);
      this.count(s, 'thrown', x, y, 0);
    }
  }

  private count(s: Sim, what: keyof Damage, x: number, y: number, city: number): void {
    this.total[what]++;
    if (what === 'thrown') return;
    this.toll[what]++;
    this.sumX += x;
    this.sumY += y;
    this.lastAt = s.tick;
    // The city that lost a house is told of rather than one that lost a tree.
    if (city !== 0 && (this.city === 0 || what === 'houses')) this.city = city;
  }

  /** It is over: was it worth a word? */
  private close(s: Sim): void {
    const { trees, houses, crops } = this.toll;
    const { worth } = GALE;
    const town = s.cities.get(this.city);
    if (!this.named && (trees >= worth.trees || houses >= worth.houses || (town !== null && crops >= worth.crops))) {
      const n = trees + houses + crops;
      s.events.emit('gale.over', houses > 0 ? 2 : 1, { name: town?.name ?? '', city: town?.id ?? 0, trees, houses, crops }, this.sumX / n, this.sumY / n);
    }
    this.clear();
  }

  private clear(): void {
    Object.assign(this.toll, none());
    this.lastAt = this.sumX = this.sumY = this.city = 0;
    this.named = false;
  }
}

/** Load a building stands: how it is built, by whom, and how much of it is left. */
export function standOf(b: Building): number {
  const [least, range] = GALE.odd;
  const built = GALE.house[Math.min(2, b.look)] * (GALE.race[b.race] ?? 1) * (least + range * hash01(b.x, b.y, 7127));
  const sound = 1 - GALE.worn * (1 - Math.max(0, b.health));
  return built * sound * (isRampart(b.type) ? GALE.rampart : 1) * (b.stand === STAND.site ? GALE.site : 1);
}
