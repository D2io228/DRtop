import { ICE, LOADS, ROAD, WATER } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { STATE } from '../sim/Creatures';
import { MASS, SWIMS } from '../sim/Kinds';
import type { World } from '../world/World';
import { LIE } from './Loose';
import { onBridge } from './Wading';

/** What the ice or the bridge on a tile carries before it gives way, in masses (a human weighs 1.1); Infinity = firm ground. */
export function bearing(world: World, i: number): number {
  const { [i]: water } = world.water;
  if (water === WATER.none) return Infinity;
  if (onBridge(world, i)) return LOADS.bridge[world.road[i]] * (1 - LOADS.flooded * Math.min(1, world.flood[i] / 255));
  // The strength of a plate grows with the square of its thickness.
  return world.ice[i] >= ICE.bears ? LOADS.ice * (world.ice[i] / 255) ** 2 : Infinity;
}

/** Adds up what stands on bridges and on ice. What is overloaded creaks first, and then breaks under everybody. */
export class Loads implements System {
  readonly id = 'loads';
  readonly every = LOADS.every;
  /** Loads by tile at the last look, and the tiles that carry any. */
  private load = new Float32Array(0);
  private heads = new Uint8Array(0);
  private readonly tiles: number[] = [];
  /** Tick of the last creak. */
  private creaked = 0;
  /** So far: bridges and holes in the ice. */
  bridges = 0;
  holes = 0;

  init({ world }: Sim): void {
    this.load = new Float32Array(world.size);
    this.heads = new Uint8Array(world.size);
    this.tiles.length = 0;
    this.creaked = this.bridges = this.holes = 0;
  }

  /** What weighed on a tile a moment ago. */
  on(i: number): number {
    return this.load[i];
  }

  tick(s: Sim): void {
    const { world, animals: { pool }, things } = s;
    const { load, heads, tiles } = this;
    for (const i of tiles) load[i] = heads[i] = 0;
    tiles.length = 0;
    const { count, alive, state, x, y, z, species } = pool;
    for (let i = 0; i < count; i++) {
      if (alive[i] === 0 || SWIMS[species[i]] === 1 || state[i] === STATE.held || z[i] > 0.1) continue;
      const at = Math.floor(y[i]) * world.w + Math.floor(x[i]);
      if (this.weigh(world, at, MASS[species[i]])) heads[at]++;
    }
    const p = things.pool;
    for (let i = 0; i < p.top; i++) {
      if (p.alive[i] !== 0 && p.state[i] === LIE.land) this.weigh(world, p.tile[i], p.mass[i] * (1 + LOADS.jolt * Math.hypot(p.vx[i], p.vy[i])));
    }
    for (const i of tiles) {
      const over = load[i] / bearing(world, i);
      if (over > 1) this.collapse(s, i);
      else if (over > LOADS.creaks && s.tick - this.creaked > LOADS.silent) this.creak(s, i);
    }
  }

  private weigh(world: World, i: number, mass: number): boolean {
    if (world.water[i] === WATER.none || (world.ice[i] < ICE.bears && world.road[i] < ROAD.road)) return false;
    if (this.load[i] === 0) this.tiles.push(i);
    this.load[i] += mass;
    return true;
  }

  private creak(s: Sim, i: number): void {
    this.creaked = s.tick;
    const [x, y] = [(i % s.world.w) + 0.5, Math.floor(i / s.world.w) + 0.5];
    s.effects.sound(onBridge(s.world, i) ? 'treefall' : 'icebreak', x, y, 0.3, 1.5);
  }

  /** It gives way: everybody on it is in the water. */
  private collapse(s: Sim, i: number): void {
    const { world, effects, things, rng, traffic } = s;
    const [x, y] = [(i % world.w) + 0.5, Math.floor(i / world.w) + 0.5];
    const bridge = onBridge(world, i);
    effects.burst('splash', x, y, 1.5);
    effects.sound(bridge ? 'treefall' : 'icebreak', x, y, 0.9);
    if (bridge) {
      this.bridges++;
      const stone = world.road[i] === ROAD.stone;
      traffic.lay(s, i, ROAD.none);
      world.traffic[i] *= LOADS.shunned;
      for (let n = 0; n < LOADS.planks && !stone; n++) things.drop(s, 'plank', x, y, 0.2, rng.range(-1, 1), rng.range(-1, 1), 0.5);
    } else {
      this.holes++;
      // Cracks run on through ice that is not much stronger.
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const j = world.at(x + dx, y + dy);
          if (j >= 0 && world.water[j] !== WATER.none && world.ice[j] < world.ice[i] * LOADS.cracks) world.ice[j] = Math.min(world.ice[j], LOADS.left);
        }
      }
      world.ice[i] = 0;
      things.drop(s, 'floe', x, y);
    }
    const { [i]: heads } = this.heads;
    if (!bridge && heads < LOADS.told) return;
    const town = s.cities.get(world.owner[i]);
    s.events.emit(bridge ? 'bridge.fell' : 'ice.broke', heads >= LOADS.told ? 2 : 1, { n: heads, name: town?.name ?? '', city: town?.id ?? 0 }, x, y);
  }
}
