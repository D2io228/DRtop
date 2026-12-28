import { BIOME, BUTTERFLIES, LEAPS, STAGE } from '../engine/config';
import { seasonOf } from '../engine/Calendar';
import type { Rng } from '../engine/Rng';
import type { Sim } from '../engine/Sim';
import { STATE } from '../sim/Creatures';
import { SWIMS } from '../sim/Kinds';
import type { World } from '../world/World';
import type { Fx } from './Fx';
import type { Herds } from './Herds';
import type { FrameView } from './Renderer';
import { sprites } from './Sprites';

/** Butterflies over flowering meadows, in spring and summer. */
export class Butterflies {
  private count = 0;
  private readonly x = new Float32Array(BUTTERFLIES.count);
  private readonly y = new Float32Array(BUTTERFLIES.count);
  private readonly left = new Float32Array(BUTTERFLIES.count);
  private readonly seed = new Float32Array(BUTTERFLIES.count);

  constructor(private readonly rng: Rng) {}

  begin(): void {
    this.count = 0;
  }

  /** `share` 0..1 of them may be there; the others live out their time. 0 = it is night, or too cold for any. */
  update(sim: Sim, view: FrameView, dt: number, share: number): void {
    const season = seasonOf(sim.tick);
    const warm = share > 0 && (season === 'spring' || season === 'summer');
    if (warm && this.count < BUTTERFLIES.count * share && this.rng.float() < BUTTERFLIES.tries * dt) this.hatch(sim.world, view);
    for (let i = this.count - 1; i >= 0; i--) {
      this.left[i] -= warm ? dt : dt * 6;
      const outside = this.x[i] < view.x0 - 2 || this.x[i] > view.x1 + 2 || this.y[i] < view.y0 - 2 || this.y[i] > view.y1 + 2;
      if (this.left[i] <= 0 || outside) {
        this.remove(i);
        continue;
      }
      // Loops and turns out of step with each other: never a straight line.
      const t = view.time + this.seed[i];
      const a = Math.sin(t * 0.9) * 2.4 + Math.sin(t * 2.3 + this.seed[i]) * 1.6 + this.seed[i];
      this.x[i] += Math.cos(a) * BUTTERFLIES.speed * dt;
      this.y[i] += Math.sin(a) * BUTTERFLIES.speed * 0.7 * dt;
    }
  }

  private hatch(world: World, view: FrameView): void {
    const { rng } = this;
    const x = rng.range(view.x0, view.x1);
    const y = rng.range(view.y0, view.y1);
    const tile = world.at(x, y);
    if (tile < 0 || world.biome[tile] !== BIOME.grassland || world.grass[tile] < BUTTERFLIES.grass) return;
    if (world.treeStage[tile] !== STAGE.none || world.fertility[tile] < 0.45) return;
    const i = this.count++;
    this.x[i] = x;
    this.y[i] = y;
    this.left[i] = rng.range(BUTTERFLIES.life[0], BUTTERFLIES.life[1]);
    this.seed[i] = rng.range(0, 100);
  }

  private remove(i: number): void {
    const last = --this.count;
    this.x[i] = this.x[last];
    this.y[i] = this.y[last];
    this.left[i] = this.left[last];
    this.seed[i] = this.seed[last];
  }

  draw(ctx: CanvasRenderingContext2D, view: FrameView): void {
    const store = sprites();
    const solid = ctx.globalAlpha;
    const [low, high] = BUTTERFLIES.height;
    for (let i = 0; i < this.count; i++) {
      const t = view.time + this.seed[i];
      const z = low + (high - low) * (0.5 + 0.5 * Math.sin(t * 3.1));
      ctx.globalAlpha = solid * Math.min(1, this.left[i]);
      const beat = Math.floor(t * BUTTERFLIES.flapsPerSecond) & 1;
      store.atlas.draw(ctx, view, store.butterfly(Math.floor(this.seed[i]), beat), this.x[i], this.y[i] - z);
    }
    ctx.globalAlpha = solid;
  }
}

interface Leap {
  slot: number;
  x: number;
  y: number;
  side: number;
  age: number;
}

/** Now and then a fish of a real shoal jumps out of the water. */
export class Leaps {
  private readonly leaps: Leap[] = [];

  constructor(
    private readonly fx: Fx,
    private readonly herds: Herds,
    private readonly rng: Rng,
  ) {}

  begin(): void {
    this.leaps.length = 0;
    this.herds.hidden.length = 0;
  }

  update(sim: Sim, view: FrameView, dt: number): void {
    const { leaps, fx } = this;
    for (let k = leaps.length - 1; k >= 0; k--) {
      const leap = leaps[k];
      leap.age += dt;
      if (leap.age < LEAPS.seconds) continue;
      fx.burst('splash', leap.x + leap.side * LEAPS.reach, leap.y, 0, 0.6);
      fx.onSound('splash', leap.x, leap.y, 0.25, 1.7);
      leaps.splice(k, 1);
    }
    if (leaps.length < LEAPS.most * fx.decoration) this.start(sim, view, dt);
    this.herds.hidden.length = 0;
    for (const { slot } of leaps) this.herds.hidden.push(slot);
  }

  private start(sim: Sim, view: FrameView, dt: number): void {
    const { rng } = this;
    const { pool } = sim.animals;
    const chance = LEAPS.rate * dt;
    for (let i = 0; i < pool.count; i++) {
      if (SWIMS[pool.species[i]] === 0 || pool.alive[i] === 0 || pool.state[i] === STATE.dead) continue;
      const x = pool.x[i];
      const y = pool.y[i];
      if (x < view.x0 || x > view.x1 || y < view.y0 || y > view.y1 || rng.float() >= chance) continue;
      const side = pool.vx[i] < 0 ? -1 : 1;
      const over = sim.world.at(x + side * LEAPS.reach, y);
      if (!sim.world.isDeep(over) || sim.world.ice[over] > 0) continue;
      this.leaps.push({ slot: i, x, y, side, age: 0 });
      this.fx.burst('droplets', x, y, 0, 0.8);
      return;
    }
  }

  draw(ctx: CanvasRenderingContext2D, sim: Sim, view: FrameView): void {
    for (const { slot, x, y, side, age } of this.leaps) {
      const t = age / LEAPS.seconds;
      const z = LEAPS.height * 4 * t * (1 - t);
      sprites().atlas.draw(ctx, view, this.herds.look(sim, view, slot), x + side * LEAPS.reach * t, y - z);
    }
  }
}
