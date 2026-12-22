import { FIRE_LOOK, STAGE } from '../engine/config';
import { hash01, hash2, type Rng } from '../engine/Rng';
import type { Sim } from '../engine/Sim';
import type { World } from '../world/World';
import type { Fx } from './Fx';
import { ramp } from './Palette';
import { TYPE } from './Particles';
import type { FrameView, RenderLayer } from './Renderer';
import { sprites } from './Sprites';
import type { Terrain } from './Terrain';

const FAR_COLORS = [ramp('lava').hex[1], ramp('lava').hex[2], ramp('ember').hex[2], ramp('ember').hex[4]];

/** What fire looks like apart from its flames: light, smoke, embers, and burning pixels from afar. */
export class FireLayer implements RenderLayer {
  readonly id = 'fire';
  private sim: Sim | null = null;
  private readonly seen: number[] = [];

  constructor(
    private readonly fx: Fx,
    private readonly terrain: Terrain,
    private readonly rng: Rng,
  ) {}

  begin(sim: Sim | null): void {
    this.sim = sim;
  }

  draw(ctx: CanvasRenderingContext2D, view: FrameView): void {
    const { sim, seen } = this;
    if (!sim) return;
    this.collect(sim, view);
    if (seen.length === 0) return;
    const { world } = sim;
    const far = 1 - this.terrain.nearAlpha(view.zoom);
    if (far > 0) this.drawFar(ctx, world, view, far);
    this.shine(ctx, world, view);
    if (this.fx.dt > 0) this.feed(world, view);
  }

  private collect(sim: Sim, view: FrameView): void {
    const { seen } = this;
    seen.length = 0;
    const { w } = sim.world;
    for (const i of sim.fire.tiles) {
      const x = i % w;
      const y = (i / w) | 0;
      if (x >= view.x0 - 2 && x < view.x1 + 2 && y >= view.y0 - 2 && y < view.y1 + 4) seen.push(i);
    }
  }

  /** From high above every burning tile is a flickering spark. */
  private drawFar(ctx: CanvasRenderingContext2D, world: World, view: FrameView, alpha: number): void {
    ctx.globalAlpha = alpha;
    const beat = Math.floor(view.time * 9);
    const size = Math.max(1, Math.ceil(view.ppt));
    for (const i of this.seen) {
      const x = i % world.w;
      const y = (i / world.w) | 0;
      ctx.fillStyle = FAR_COLORS[hash2(x, y, beat) & 3];
      ctx.fillRect(Math.round(view.ox + x * view.ppt), Math.round(view.oy + y * view.ppt), size, size);
    }
    ctx.globalAlpha = 1;
  }

  /** Warm light on everything around. Of a large fire only some tiles shine, but more strongly. */
  private shine(ctx: CanvasRenderingContext2D, world: World, view: FrameView): void {
    const { seen, fx } = this;
    const every = Math.ceil(seen.length / FIRE_LOOK.lights);
    const strength = FIRE_LOOK.lightAlpha * Math.min(1.7, 1 + (every - 1) * 0.35);
    const radius = Math.max(FIRE_LOOK.lightRadius, 9 / view.zoom);
    ctx.globalCompositeOperation = 'lighter';
    for (const i of seen) {
      const x = i % world.w;
      const y = (i / world.w) | 0;
      if (hash2(x, y, 419) % every !== 0) continue;
      const flicker = 0.8 + 0.2 * Math.sin(view.time * 9 + hash01(x, y, 421) * 40);
      fx.glow.draw(ctx, view, 'lava', x + 0.5, y + 0.4, radius, strength * flicker * (world.fire[i] / 255));
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }

  /** Flames, smoke and embers, at a rate all burning tiles on screen share. */
  private feed(world: World, view: FrameView): void {
    const { seen, fx, rng } = this;
    const { particles } = fx;
    const share = Math.min(1, FIRE_LOOK.fullTiles / seen.length) * fx.dt * particles.density;
    const near = view.zoom >= 8;
    // Seen from far away the smoke of many tiles joins into fewer, faster puffs.
    const lift = near ? 1 : Math.min(3, 10 / view.zoom);
    for (const i of seen) {
      const heat = world.fire[i] / 255;
      const stage = world.treeStage[i];
      const tree = stage === STAGE.mature || stage === STAGE.old;
      const x = (i % world.w) + rng.float();
      const y = ((i / world.w) | 0) + rng.range(0.2, 0.9);
      const z = tree ? rng.range(0.2, 1.4) : 0.15;
      if (near && rng.float() < FIRE_LOOK.flames * share * heat) {
        particles.spawn(TYPE.fire, x, y, z, rng.range(-0.2, 0.2), 0, rng.range(0.6, 1.5));
      }
      if (rng.float() < FIRE_LOOK.smoke * share * (near ? 1 : 0.45) * (tree ? 1.5 : 0.8)) {
        particles.spawn(TYPE.smoke, x, y, tree ? rng.range(1.4, 2.4) : 0.8, 0, 0, rng.range(1.4, 2.4) * lift);
      }
      if (rng.float() < FIRE_LOOK.embers * share * heat * (tree ? 1.6 : 0.6)) {
        particles.spawn(TYPE.ember, x, y, z, 0, 0, rng.range(0.8, 2) * lift);
      }
    }
  }
}

/** Flames on the back of a burning animal. */
export function drawFlameAt(ctx: CanvasRenderingContext2D, view: FrameView, x: number, y: number, seed: number): void {
  const store = sprites();
  store.atlas.draw(ctx, view, store.flame(1, Math.floor(view.time * 11) + seed), x, y - 0.35);
}

/** Flames of one burning tile, drawn with the row they stand in. */
export function drawFlames(ctx: CanvasRenderingContext2D, view: FrameView, world: World, i: number, x: number, y: number): void {
  const store = sprites();
  const heat = world.fire[i] / 255;
  const stage = world.treeStage[i];
  const tree = stage === STAGE.mature || stage === STAGE.old || stage === STAGE.snag;
  const roll = hash2(x, y, 431);
  const frame = Math.floor(view.time * 11) + (roll & 7);
  const low = heat > 0.55 ? 1 : 0;
  store.atlas.draw(ctx, view, store.flame(low, frame), x + 0.25 + (roll & 3) * 0.06, y + 0.55 + ((roll >> 4) & 3) * 0.08);
  store.atlas.draw(ctx, view, store.flame(heat > 0.8 ? 1 : 0, frame + 3), x + 0.72 - ((roll >> 6) & 3) * 0.06, y + 0.85);
  if (!tree || heat < 0.4) return;
  store.atlas.draw(ctx, view, store.flame(2, frame + 1), x + 0.5, y + 0.2);
  if (heat > 0.7) store.atlas.draw(ctx, view, store.flame(1, frame + 4), x + 0.3 + ((roll >> 8) & 3) * 0.13, y - 0.55);
}
