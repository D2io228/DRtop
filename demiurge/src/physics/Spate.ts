import { BUILDINGS, FLOOD, FORCES, isRampart, ROAD, SPATE, TICKS_PER_SECOND, WATER } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { FLAG, STATE } from '../sim/Creatures';
import { MASS, RUN, SWIMS } from '../sim/Kinds';
import { leave } from '../sim/Shelter';
import { stay } from '../sim/Travel';
import { STAND, type Building } from '../world/Building';
import type { World } from '../world/World';
import { onBridge } from './Wading';

/** Ticks between two looks at houses and ways, and at who has lost their feet. */
const LOOK = 10;
const SECONDS = LOOK / TICKS_PER_SECOND;
const HOLD = Float32Array.from(MASS, (mass) => Math.pow(mass, SPATE.heavy));

/** What moving water does: it takes the feet from under people and animals, gnaws at houses, and tears bridges and ways away. */
export class Spate {
  private readonly push = { x: 0, y: 0 };
  /** Those the water carries, by handle. */
  private readonly carried: number[] = [];

  clear(): void {
    this.carried.length = 0;
  }

  /** How hard the water of a tile pulls at the legs: 1 = a body of mass 1 loses its footing. */
  pullAt(s: Sim, i: number): number {
    const deep = s.waters.depthAt(i) * FORCES.meters;
    if (deep <= 0) return 0;
    const lift = deep / SPATE.floats;
    return (deep * s.waters.currentAt(i, this.push)) / SPATE.footing + lift * lift * lift;
  }

  /** Is this body in water that carries it? Asked for everybody who stands in a flood. */
  takes(s: Sim, c: number, tile: number): boolean {
    const { pool } = s.animals;
    if (SWIMS[pool.species[c]] === 1 || onBridge(s.world, tile)) return false;
    const swept = pool.state[c] === STATE.swim;
    const lost = this.pullAt(s, tile) > HOLD[pool.species[c]] * (swept ? SPATE.regains : 1);
    if (lost && !swept) {
      leave(s, c);
      stay(s, c);
      this.carried.push(pool.handle(c));
      s.effects.burst('splash', pool.x[c], pool.y[c], 0.7);
      s.effects.sound('splash', pool.x[c], pool.y[c], 0.6);
      // A wall of water full of planks and stones hits as hard as it runs.
      const speed = s.waters.currentAt(tile, this.push);
      const blow = SPATE.blow * (s.waters.depthAt(tile) * FORCES.meters * speed * speed - SPATE.felt);
      if (blow > 0) s.animals.hurt(s, c, blow, 'drowned');
    }
    return lost;
  }

  tick(s: Sim, ticks: number): void {
    if (this.carried.length > 0) this.carry(s, ticks / TICKS_PER_SECOND);
    if (s.tick % LOOK >= ticks) return;
    this.houses(s);
    this.ways(s);
  }

  /** Whoever has lost their feet goes with the water, and swims for the bank. */
  private carry(s: Sim, dt: number): void {
    const { pool } = s.animals;
    const { world } = s;
    for (let k = this.carried.length - 1; k >= 0; k--) {
      const c = pool.resolve(this.carried[k]);
      const tile = c < 0 ? -1 : world.at(pool.x[c], pool.y[c]);
      if (tile < 0 || (pool.state[c] !== STATE.swim && pool.state[c] !== STATE.dead) || world.flood[tile] === 0) {
        this.carried[k] = this.carried[this.carried.length - 1];
        this.carried.pop();
        continue;
      }
      const speed = s.waters.currentAt(tile, this.push);
      const nx = pool.x[c] + this.push.x * SPATE.drags * dt;
      const ny = pool.y[c] + this.push.y * SPATE.drags * dt;
      if (free(world, world.at(nx, pool.y[c]))) pool.x[c] = nx;
      if (free(world, world.at(pool.x[c], ny))) pool.y[c] = ny;
      if (pool.state[c] === STATE.dead) continue;
      if (pool.food[c] > SPATE.breath) s.animals.hurt(s, c, SPATE.batters * speed * (0.5 + s.waters.depthAt(tile) * FORCES.meters * 0.5) * dt, 'drowned');
      if (pool.alive[c] === 1 && (s.tick + c) % 6 === 0) this.struggle(s, c, tile);
    }
  }

  /** Dry land that can be reached, seen from the water: a little downstream of the nearest bank. */
  private struggle(s: Sim, c: number, tile: number): void {
    const { world } = s;
    const { pool } = s.animals;
    const x = tile % world.w;
    const y = (tile / world.w) | 0;
    const r = SPATE.bank;
    const { x: ax, y: ay } = this.push;
    let best = -1;
    let least = Infinity;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (!world.inside(x + dx, y + dy)) continue;
        const i = (y + dy) * world.w + x + dx;
        if (world.landmass[i] <= 0 || world.solid[i] !== 0 || world.flood[i] >= FLOOD.wet || (world.water[i] === WATER.river && world.flood[i] > 0)) continue;
        const far = Math.hypot(dx - ax * 0.6, dy - ay * 0.6);
        if (far >= least) continue;
        least = far;
        best = i;
      }
    }
    if (best < 0) return;
    pool.goalX[c] = (best % world.w) + 0.5;
    pool.goalY[c] = Math.floor(best / world.w) + 0.5;
    pool.pathLength[c] = 0;
    pool.pace[c] = RUN[pool.species[c]];
    pool.flags[c] &= ~(FLAG.still | FLAG.arrived | FLAG.searching);
  }

  /** Water at the walls: by its depth, and much more by its speed. */
  private houses(s: Sim): void {
    const { world, buildings, waters } = s;
    for (let k = buildings.list.length - 1; k >= 0; k--) {
      const b = buildings.list[k];
      if (b.stand === STAND.ruin) continue;
      let deep = 0;
      let rush = 0;
      const at = b.y * world.w + b.x;
      for (let i = at; i < at + b.h * world.w; i += world.w) {
        for (let j = i; j < i + b.w; j++) {
          if (world.flood[j] < FLOOD.wet || world.isDeep(j)) continue;
          const d = waters.depthAt(j) * FORCES.meters;
          const v = waters.currentAt(j, this.push);
          deep = Math.max(deep, d);
          rush = Math.max(rush, d * v * v);
        }
      }
      if (deep > 0) this.wreck(s, b, deep, rush);
    }
  }

  private wreck(s: Sim, b: Building, deep: number, rush: number): void {
    const { world, buildings } = s;
    const full = BUILDINGS[b.type].health;
    const wood = world.timber[b.y * world.w + b.x] / 255;
    const tough = isRampart(b.type) ? 0.1 : SPATE.stone + (1 - SPATE.stone) * wood;
    const still = b.health > SPATE.leaves ? SPATE.still * deep : 0;
    const harm = (still + SPATE.rush * Math.max(0, rush - 1)) * tough * SECONDS;
    if (harm <= 0) return;
    buildings.damage(s, b, harm * full, 'flood');
    if (b.stand !== STAND.ruin) return;
    // The river takes it along.
    const x = b.x + b.w / 2;
    const y = b.y + b.h / 2;
    s.waters.currentAt(world.at(x, y), this.push);
    const { x: vx, y: vy } = this.push;
    for (let n = 0; n < Math.round(SPATE.planks * wood); n++) s.things.drop(s, n === 1 ? 'barrel' : 'plank', x + s.rng.range(-0.7, 0.7), y + s.rng.range(-0.7, 0.7), 0.2, vx, vy, 1);
  }

  /** Bridges break, roads are washed away. */
  private ways(s: Sim): void {
    const { world, waters, rng } = s;
    const { tiles, count } = waters.flow;
    const { breaks } = SPATE;
    for (let k = 0; k < count; k++) {
      const i = tiles[k];
      const level = world.road[i];
      if (level === ROAD.none || world.flood[i] < FLOOD.wet) continue;
      const bridge = world.water[i] === WATER.river && level >= ROAD.road;
      if (world.water[i] === WATER.river && !bridge) continue;
      const v = waters.currentAt(i, this.push);
      const force = waters.depthAt(i) * FORCES.meters * v * v;
      if (force < (bridge ? breaks.bridge : level === ROAD.path ? breaks.path : breaks.road) || !rng.chance(SPATE.chance)) continue;
      const x = (i % world.w) + 0.5;
      const y = Math.floor(i / world.w) + 0.5;
      s.traffic.lay(s, i, ROAD.none);
      if (!bridge) continue;
      s.effects.sound('treefall', x, y, 0.8);
      s.effects.burst('splash', x, y, 1.5);
      for (let n = 0; n < 2; n++) s.things.drop(s, 'plank', x, y, 0.2, this.push.x, this.push.y, 0.5);
    }
  }
}

const free = (world: World, i: number): boolean => i >= 0 && (world.landmass[i] <= 0 || world.solid[i] === 0);
