import { BUILDING, BUILDINGS, SEAS, SHORE, TICKS_PER_SECOND, TICKS_PER_YEAR } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { STATE } from '../sim/Creatures';
import { MASS, SWIMS } from '../sim/Kinds';
import type { Building } from '../world/Building';
import type { World } from '../world/World';
import type { Push } from './Push';
import type { Seas } from './Seas';

/** Every creature, fire and house is looked at once in so many runs of the sea. */
const TURNS = 5;
const DT = (4 * TURNS) / TICKS_PER_SECOND;
/** Below this mass a wave throws a body at full strength; heavier ones stand firmer. */
const LIGHT = 1;

const waves: Push = { x: 0, y: 0 };
/** How far above a full step of what it starts at a surf is, 0..1 and more. */
const over = (surf: number, from: number): number => (surf - from) / (1 - from);

/** Breakers on the beach: they knock over whoever stands in them, put out fires, and batter docks. */
export class Shore {
  private turn = 0;

  begin(): void {
    this.turn = 0;
  }

  tick(s: Sim, seas: Seas): void {
    this.turn = (this.turn + 1) % TURNS;
    if (seas.wildest < Math.min(SHORE.knocks, SHORE.douses, SHORE.piles)) return;
    if (s.fire.tiles.length > 0) this.quench(s, seas);
    if (seas.wildest > SHORE.knocks) this.sweep(s, seas);
    if (seas.wildest > SHORE.piles) this.batter(s, seas);
  }

  /** Is this dry tile so near to the water that a surf like this washes over it? */
  washed(world: World, x: number, y: number, surf: number): boolean {
    const reach = SHORE.reach + SHORE.runup * surf;
    const far = Math.ceil(reach);
    const cx = Math.floor(x);
    const cy = Math.floor(y);
    for (let dy = -far; dy <= far; dy++) {
      for (let dx = -far; dx <= far; dx++) {
        if (dx * dx + dy * dy > reach * reach || !world.inside(cx + dx, cy + dy)) continue;
        if (world.isDeep((cy + dy) * world.w + cx + dx)) return true;
      }
    }
    return false;
  }

  /** Too much salt in the air for a tree: a coast on which the sea breaks year after year. */
  salty(seas: Seas, world: World, x: number, y: number): boolean {
    return seas.exposureAt(x, y) > SHORE.salt && this.washed(world, x, y, SHORE.spray / SHORE.runup);
  }

  /** Waves carry a swimmer along. Returns how much faster than in still water the arms get tired. */
  tow(s: Sim, i: number, seconds: number): number {
    const { pool } = s.animals;
    const high = s.seas.swellAt(pool.x[i], pool.y[i], waves);
    if (high === 0) return 1;
    const x = pool.x[i] + waves.x * SHORE.carries * seconds;
    const y = pool.y[i] + waves.y * SHORE.carries * seconds;
    const tile = s.world.at(x, y);
    if (tile >= 0 && s.world.solid[tile] === 0) {
      pool.x[i] = x;
      pool.y[i] = y;
    }
    return 1 + SHORE.tires * high;
  }

  private quench(s: Sim, seas: Seas): void {
    const { world, fire, rng, effects } = s;
    // Backwards: what has gone out makes room for the last one.
    for (let k = fire.tiles.length - 1 - this.turn; k >= 0; k -= TURNS) {
      const i = fire.tiles[k];
      const x = (i % world.w) + 0.5;
      const y = Math.floor(i / world.w) + 0.5;
      const surf = seas.surfAt(x, y);
      if (surf < SHORE.douses || !rng.chance(SHORE.quench * DT) || !this.washed(world, x, y, surf)) continue;
      fire.extinguish(s, i);
      effects.burst('steam', x, y, 1.2);
      effects.sound('hiss', x, y, 0.6);
    }
  }

  private sweep(s: Sim, seas: Seas): void {
    const { world, rng, effects, bodies, animals } = s;
    const { pool } = animals;
    const { alive, state, species, boat, x, y } = pool;
    for (let i = this.turn; i < pool.count; i += TURNS) {
      if (alive[i] === 0 || state[i] >= STATE.swim || state[i] === STATE.indoors || boat[i] !== 0 || SWIMS[species[i]] === 1) continue;
      const surf = seas.surfAt(x[i], y[i]);
      if (surf <= SHORE.knocks || !this.washed(world, x[i], y[i], surf) || !rng.chance(SHORE.chance * over(surf, SHORE.knocks) * DT)) continue;
      // The water that runs back takes along what it has thrown over.
      const cell = seas.cellAt(x[i], y[i]);
      const { landX, landY } = seas.cells;
      const power = (SHORE.throws * surf) / Math.max(LIGHT, Math.sqrt(MASS[species[i]]));
      const back = rng.chance(0.7) ? -1 : 0.5;
      bodies.launch(s, i, landX[cell] * power * back, landY[cell] * power * back, 1.6);
      effects.burst('splash', x[i], y[i], 1.1);
      effects.sound('splash', x[i], y[i], 0.8, 0.8);
    }
  }

  private batter(s: Sim, seas: Seas): void {
    const { list } = s.buildings;
    for (let k = list.length - 1 - this.turn; k >= 0; k -= TURNS) {
      const b = list[k];
      if (b.type !== BUILDING.dock) continue;
      const surf = surfOn(seas, b);
      if (surf <= SHORE.piles) continue;
      if (s.rng.chance(0.4)) s.effects.burst('splash', b.x + s.rng.range(0, b.w), b.y + s.rng.range(0, b.h), 1.2);
      const city = s.cities.get(b.city);
      const harm = SHORE.batter * over(surf, SHORE.piles) * DT;
      if (city && b.health <= harm) s.events.emit('dock.lost', 1, { name: city.name, city: city.id, realm: city.realm }, b.x + b.w / 2, b.y + b.h / 2);
      s.buildings.damage(s, b, harm * BUILDINGS[b.type].health, 'wave');
    }
  }
}

/** Surf that breaks on a dock. */
export const surfOn = (seas: Seas, b: Building): number => seas.surfAt(b.x + b.w / 2, b.y + b.h / 2);

/** Share by which the memory of a coast changes with one look at it. */
export const FORGETS = 1 - Math.exp(-(SEAS.slices * 4) / (SHORE.years * TICKS_PER_YEAR));
