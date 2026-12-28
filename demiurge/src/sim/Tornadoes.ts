import { FIRE, CROP, isRampart, REFERENCE_AREA, STAGE, TICKS_PER_SECOND, TICKS_PER_YEAR, TORNADO, WATER } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import type { Push } from '../physics/Push';
import { STAND } from '../world/Building';
import { STATE } from './Creatures';
import { passable } from './Ground';
import { type Heat, REACH, DREAD } from './Heat';
import { MASS, SWIMS } from './Kinds';
import { clearTree, isTall, uproot } from './Trees';

export interface Tornado {
  readonly id: number;
  x: number;
  y: number;
  /** A tick ago, for drawing in between. */
  prevX: number;
  prevY: number;
  /** Where it goes (radians), and how its way bends at the moment. */
  dir: number;
  bend: number;
  /** Radius on the ground. */
  readonly radius: number;
  /** 1 = turns with the clock, -1 = against it. */
  readonly spin: 1 | -1;
  /** Made of flames: it sets on fire what it touches. */
  readonly hot: boolean;
  age: number;
  /** Ticks. */
  readonly life: number;
  /** What it has done so far. */
  lifted: number;
  killed: number;
  houses: number;
  /** The city it hurt most recently, or 0. */
  city: number;
}

/** Somebody in its grip, or on the way down. */
interface Rider {
  readonly who: number;
  readonly by: Tornado;
  /** Tick at which they are flung out. */
  readonly until: number;
  flung: boolean;
}

/** Thunderstorms are over the land for about a third of the year. */
const STORMY = 3;
const DT = 1 / TICKS_PER_SECOND;
/** Ticks between two looks at the ground under it. */
const PASS = 3;
const RISE = TORNADO.rise * TICKS_PER_SECOND;
const FADE = TORNADO.fade * TICKS_PER_SECOND;
/** Ticks from one sound of it to the next. */
const ROAR = 22;

/** Whirlwinds from the first touch to the last dust: they wander, and take along what is not rooted deep enough. */
export class Tornadoes implements System {
  readonly id = 'tornadoes';
  readonly every = 1;
  readonly list: Tornado[] = [];
  private readonly riders: Rider[] = [];
  private count = 0;
  private readonly draft: Push = { x: 0, y: 0 };

  init(): void {
    this.list.length = this.riders.length = 0;
    this.count = 0;
  }

  /** `size` 0..1, from a dust devil to one that eats towns. */
  call(s: Sim, x: number, y: number, size: number, hot = false): Tornado {
    const { rng } = s;
    const [low, high] = TORNADO.radius;
    s.air.at(x, y, this.draft);
    const tornado: Tornado = {
      id: ++this.count, x, y, prevX: x, prevY: y, dir: Math.atan2(this.draft.y, this.draft.x) + rng.range(-1, 1), bend: 0,
      radius: low + (high - low) * size, spin: rng.chance(0.8) ? -1 : 1, hot, age: 0, life: Math.round((hot ? FIRE.whirl.life : 1) * rng.range(TORNADO.life[0], TORNADO.life[1]) * TICKS_PER_SECOND),
      lifted: 0, killed: 0, houses: 0, city: 0,
    };
    this.list.push(tornado);
    s.effects.scatterBirds(x, y, 14);
    s.events.emit(hot ? 'firewhirl' : 'tornado.began', 2, { size: Math.round(tornado.radius * 2) }, x, y);
    return tornado;
  }

  /** How strong it is now, 0..1. */
  strength({ age, life }: Tornado): number {
    return Math.max(0, Math.min(1, age / RISE, (life - age) / FADE));
  }

  tick(s: Sim): void {
    if (s.tick % TORNADO.natural.every === 0 && s.weather.fronts.some((f) => f.kind === 'storm')) this.nature(s);
    for (const rider of this.riders) this.carry(s, rider);
    for (let k = this.riders.length - 1; k >= 0; k--) if (this.landed(s, this.riders[k])) this.riders.splice(k, 1);
    for (let k = this.list.length - 1; k >= 0; k--) {
      const tornado = this.list[k];
      if (++tornado.age >= tornado.life) {
        // The dust settles once the last one has come down.
        if (this.riders.some(({ by }) => by === tornado)) continue;
        this.list.splice(k, 1);
        this.end(s, tornado);
        continue;
      }
      this.wander(s, tornado);
      if (tornado.age % ROAR === 1) s.effects.sound('twister', tornado.x, tornado.y, 0.35 + 0.65 * this.strength(tornado), 1.25 - tornado.radius * 0.14);
      if ((s.tick + tornado.id) % PASS !== 0) continue;
      this.tear(s, tornado);
      this.grab(s, tornado);
    }
  }

  /** Now and then a thunderstorm lets one down. */
  private nature(s: Sim): void {
    const { rng, world, weather } = s;
    const { years, thunder, size, samples, every } = TORNADO.natural;
    if (rng.float() >= (every / (years * TICKS_PER_YEAR)) * (world.size / REFERENCE_AREA) * STORMY) return;
    for (let k = 0; k < samples; k++) {
      const x = rng.range(TORNADO.margin, world.w - TORNADO.margin);
      const y = rng.range(TORNADO.margin, world.h - TORNADO.margin);
      if (world.isDeep(world.at(x, y)) || weather.thunderAt(x, y) < thunder) continue;
      this.call(s, x, y, rng.range(size[0], size[1]));
      return;
    }
  }

  /** Those near it run. */
  scare(x: number, y: number, out: Heat): void {
    for (const tornado of this.list) {
      if (tornado.age >= tornado.life) continue;
      const dread = TORNADO.dread + tornado.radius * TORNADO.dreadPerRadius;
      // On the scale of flames, whose dread ends after a few tiles.
      const far = (Math.hypot(tornado.x - x, tornado.y - y) / dread) * REACH;
      if (far > REACH || far >= out.fireAt) continue;
      out.fireAt = far;
      out.fireX = tornado.x;
      out.fireY = tornado.y;
      out.dragon = DREAD.tornado;
    }
  }

  private wander(s: Sim, tornado: Tornado): void {
    const { world, rng } = s;
    const { draft } = this;
    const force = s.air.at(tornado.x, tornado.y, draft);
    tornado.bend = Math.max(-TORNADO.bend, Math.min(TORNADO.bend, tornado.bend * (1 - TORNADO.steady * DT) + rng.range(-1, 1) * TORNADO.whim * DT));
    tornado.dir += tornado.bend * DT + Math.sin(Math.atan2(draft.y, draft.x) - tornado.dir) * TORNADO.drift * force * DT;
    const { margin } = TORNADO;
    if (tornado.x < margin || tornado.y < margin || tornado.x > world.w - margin || tornado.y > world.h - margin) {
      tornado.dir += Math.sin(Math.atan2(world.h / 2 - tornado.y, world.w / 2 - tornado.x) - tornado.dir) * 3 * DT;
    }
    const pace = TORNADO.pace * (0.4 + 0.6 * this.strength(tornado)) * DT;
    tornado.prevX = tornado.x;
    tornado.prevY = tornado.y;
    tornado.x = Math.max(1, Math.min(world.w - 1, tornado.x + Math.cos(tornado.dir) * pace));
    tornado.y = Math.max(1, Math.min(world.h - 1, tornado.y + Math.sin(tornado.dir) * pace));
  }

  /** What stands on the ground under it. */
  private tear(s: Sim, tornado: Tornado): void {
    const { world, rng, fire } = s;
    const force = this.strength(tornado);
    const { x, y, radius } = tornado;
    const reach = radius * (0.4 + 0.6 * force);
    const span = PASS * DT * force;
    s.boats.whirl(s, x, y, reach + 0.6, span);
    s.things.whirl(x, y, radius, tornado.spin, force, PASS * DT);
    let former = 0;
    for (let ty = Math.max(0, Math.floor(y - reach)); ty <= Math.min(world.h - 1, y + reach); ty++) {
      for (let tx = Math.max(0, Math.floor(x - reach)); tx <= Math.min(world.w - 1, x + reach); tx++) {
        if (Math.hypot(tx + 0.5 - x, ty + 0.5 - y) > reach) continue;
        const i = ty * world.w + tx;
        if (world.isDeep(i)) continue;
        const { [i]: id } = world.building;
        if (id !== 0 && id !== former) this.wreck(s, tornado, (former = id), span);
        if (world.crop[i] >= CROP.sown) world.crop[i] = CROP.tilled;
        if (world.water[i] === WATER.none && world.grass[i] > 0) {
          world.grass[i] *= TORNADO.grass;
          world.touchGrass(i);
        }
        if (world.treeStage[i] !== STAGE.none && rng.float() < TORNADO.uproot * span) {
          // It turns, so on one side the trunks fall to the east, and on the other to the west.
          if (isTall(world, i)) uproot(s, i, tx, ty, (ty + 0.5 < y ? 1 : -1) * tornado.spin, 'tornado');
          else clearTree(world, i);
        }
        if (tornado.hot && rng.float() < FIRE.whirl.lights * span * 8) fire.ignite(s, i);
        if (world.fire[i] !== 0 && rng.float() < TORNADO.sparks * span) this.spark(s, tx, ty);
      }
    }
    // The last flames go out where nothing is left to burn.
    if (!tornado.hot && fire.tiles.length > 0 && world.fire[world.at(x, y)] !== 0) fire.extinguish(s, world.at(x, y));
  }

  private wreck(s: Sim, tornado: Tornado, id: number, span: number): void {
    const b = s.world.buildings[id];
    if (!b || b.stand === STAND.ruin) return;
    const wall = isRampart(b.type);
    // It is met once in every row of tiles, so a high house gets no more than a low one.
    s.buildings.damage(s, b, (TORNADO.wreck * span * (wall ? TORNADO.wall : 1)) / Math.max(1, b.h), 'storm');
    if (b.city !== 0) tornado.city = b.city;
    if (b.health <= 0 && !wall) tornado.houses++;
    else if (s.tick % (PASS * 2) === 0) s.effects.burst('debris', tornado.x, tornado.y, 0.4, 0.6);
  }

  /** Burning pieces come down somewhere else. */
  private spark(s: Sim, x: number, y: number): void {
    const { rng, world, fire } = s;
    const angle = rng.range(0, Math.PI * 2);
    const far = rng.range(2, TORNADO.throws);
    const i = world.at(x + 0.5 + Math.cos(angle) * far, y + 0.5 + Math.sin(angle) * far);
    if (i >= 0 && fire.flammability(world, i) > 0) fire.ignite(s, i, fire.open());
  }

  /** Whoever is near is dragged toward it, and whoever is too close loses the ground under their feet. */
  private grab(s: Sim, tornado: Tornado): void {
    const { animals, rng, bodies, world } = s;
    const { pool, hash } = animals;
    const grip = tornado.radius * TORNADO.grip;
    const reach = tornado.radius * TORNADO.suction;
    const drag = TORNADO.drag * this.strength(tornado) * PASS * DT;
    const chance = TORNADO.lift * this.strength(tornado) * PASS * DT;
    const [low, high] = TORNADO.hold;
    const x1 = hash.highX(tornado.x, reach);
    const y1 = hash.highY(tornado.y, reach);
    for (let cy = hash.low(tornado.y, reach); cy <= y1; cy++) {
      const row = cy * hash.cols;
      for (let k = hash.start[row + hash.low(tornado.x, reach)], end = hash.start[row + x1 + 1]; k < end; k++) {
        const i = hash.items[k];
        if (pool.alive[i] === 0 || pool.state[i] === STATE.dead || pool.state[i] === STATE.held || pool.state[i] === STATE.indoors || pool.state[i] === STATE.airborne) continue;
        const far = Math.hypot(pool.x[i] - tornado.x, pool.y[i] - tornado.y);
        if (far > reach) continue;
        const heavy = Math.max(0.4, MASS[pool.species[i]]);
        if (far > grip) {
          const step = (drag * (1 - (far - grip) / (reach - grip))) / heavy / far;
          const [nx, ny] = [pool.x[i] + (tornado.x - pool.x[i]) * step, pool.y[i] + (tornado.y - pool.y[i]) * step];
          if (!passable(world, world.at(nx, ny), SWIMS[pool.species[i]] === 1)) continue;
          pool.x[i] = nx;
          pool.y[i] = ny;
          continue;
        }
        if (this.riders.length >= TORNADO.riders || rng.float() > chance / heavy) continue;
        bodies.launch(s, i, 0, 0, TORNADO.climb);
        this.riders.push({ who: pool.handle(i), by: tornado, until: s.tick + Math.round(rng.range(low, high) * TICKS_PER_SECOND), flung: false });
        tornado.lifted++;
        s.effects.sound('hurt', pool.x[i], pool.y[i], 0.5);
      }
    }
  }

  /** Around and up, on an orbit that gets wider with the height, until it lets go. */
  private carry(s: Sim, rider: Rider): void {
    const { by: tornado } = rider;
    if (rider.flung) return;
    const { pool } = s.animals;
    const i = pool.resolve(rider.who);
    if (i < 0) return;
    const dx = pool.x[i] - tornado.x;
    const dy = pool.y[i] - tornado.y;
    const far = Math.max(0.05, Math.hypot(dx, dy));
    const [ux, uy] = [dx / far, dy / far];
    const force = this.strength(tornado);
    if (s.tick >= rider.until || force < 0.25) {
      rider.flung = true;
      const out = s.rng.range(TORNADO.fling[0], TORNADO.fling[1]) * (0.4 + 0.6 * force);
      s.bodies.launch(s, i, ux * out * 0.5 - uy * tornado.spin * out, uy * out * 0.5 + ux * tornado.spin * out, 2);
      return;
    }
    const height = Math.min(1, pool.z[i] / TORNADO.top);
    const orbit = tornado.radius * (0.7 + height * 1.1);
    const pull = (orbit - far) * 5;
    const spin = TORNADO.spin * (0.5 + 0.5 * force);
    s.bodies.launch(s, i, ux * pull - uy * tornado.spin * spin, uy * pull + ux * tornado.spin * spin, TORNADO.climb * (1.15 - height) + 1.5);
  }

  /** Has somebody come down again, one way or the other? */
  private landed(s: Sim, rider: Rider): boolean {
    const { pool } = s.animals;
    const i = pool.resolve(rider.who);
    if (i < 0) {
      rider.by.killed++;
      return true;
    }
    if (!rider.flung || pool.state[i] === STATE.airborne || pool.z[i] > 0) return false;
    if (pool.state[i] === STATE.dead) rider.by.killed++;
    return true;
  }

  private end(s: Sim, { x, y, lifted, killed, houses, city, hot }: Tornado): void {
    if (hot && houses + killed === 0) return;
    const town = s.cities.get(city);
    s.events.emit('tornado.over', houses + killed > 0 ? 2 : 1, { name: town?.name ?? '', city: town?.id ?? 0, houses, lifted, killed }, x, y);
  }
}
