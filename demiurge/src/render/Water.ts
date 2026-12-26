import { BIOME, NP_MID, NP_NEAR, RIVER_LOOK, TIERS, WATER, WATER_LOOK } from '../engine/config';
import { hash01 } from '../engine/Rng';
import type { Sim } from '../engine/Sim';
import type { World } from '../world/World';
import { ramp } from './Palette';
import type { FrameView, RenderLayer } from './Renderer';
import { halfWidth, RiverCurve } from './RiverPainter';
import type { Terrain } from './Terrain';
import { frozen } from './Tint';

const GLINT = ramp('foam').hex[2];
const FLOW = ramp('foam').hex[3];
/** Brightness moves in a few visible steps, like hand-animated pixels. */
const STEPS = 4;
const stepped = (v: number): number => Math.round(v * STEPS) / STEPS;

/** Size of a native pixel on screen: the grid of the tier that is visible. */
export function nativePixel(view: FrameView): number {
  const np = view.zoom >= TIERS.near ? NP_NEAR : view.zoom >= TIERS.mid ? NP_MID : 1;
  return Math.max(1, view.ppt / np);
}

/** Everything that moves on water: breathing foam, glints on open water, flowing rivers. */
export class Water implements RenderLayer {
  readonly id = 'water';
  private sim: Sim | null = null;
  private time = 0;
  private readonly curve = new RiverCurve();

  constructor(private readonly terrain: Terrain) {}

  begin(sim: Sim | null): void {
    this.sim = sim;
  }

  draw(ctx: CanvasRenderingContext2D, view: FrameView): void {
    const world = this.sim?.world;
    if (!world) return;
    // Reduced motion: the water still lives, at a quarter of the pace.
    this.time += (view.dtMs / 1000) * (view.reduceMotion ? 0.25 : 1);
    this.drawFoam(ctx, world, view);
    this.drawGlints(ctx, world, view);
    if (view.zoom >= TIERS.near) this.drawFlow(ctx, world, view);
  }

  private drawFoam(ctx: CanvasRenderingContext2D, world: World, view: FrameView): void {
    const tier = this.terrain.foamTier(view.zoom);
    if (!tier) return;
    const wave = Math.sin(this.time * WATER_LOOK.foamSpeed * 2);
    const first = stepped(Math.max(0, wave));
    const second = stepped(Math.max(0, -wave));
    if (first > 0) tier.drawFoam(ctx, world, view, 0, first * 0.8);
    if (second > 0) tier.drawFoam(ctx, world, view, 1, second * 0.8);
  }

  /** Jittered grid of candidates; each one lives for a moment, then reappears elsewhere. */
  private drawGlints(ctx: CanvasRenderingContext2D, world: World, view: FrameView): void {
    const spacing = 2 ** Math.round(Math.log2(WATER_LOOK.glintSpacing / view.zoom));
    const gx0 = Math.floor(view.x0 / spacing);
    const gy0 = Math.floor(view.y0 / spacing);
    const pixel = nativePixel(view);
    const { time } = this;
    ctx.fillStyle = GLINT;
    for (let gy = gy0; gy * spacing < view.y1; gy++) {
      for (let gx = gx0; gx * spacing < view.x1; gx++) {
        const seed = hash01(gx, gy, 149);
        const age = time / WATER_LOOK.glintLife + seed * 7;
        const round = Math.floor(age);
        const x = (gx + hash01(gx, gy, 151 + round)) * spacing;
        const y = (gy + hash01(gx, gy, 9151 + round)) * spacing;
        const i = world.at(x, y);
        if (i < 0) continue;
        const biome = world.biome[i];
        // The open sea glitters, lakes only now and then.
        const chance = biome === BIOME.deepOcean ? 0.75 : biome === BIOME.ocean ? 0.55 : biome === BIOME.lake ? 0.2 : biome === BIOME.shallows ? 0.35 : 0;
        // Bands of light drift over the water.
        const band = 0.5 + 0.5 * Math.sin(x * 0.09 + y * 0.13 - time * 0.25);
        if (hash01(gx, gy, 157 + round) > chance * (0.35 + band)) continue;
        const alpha = stepped(Math.sin((age - round) * Math.PI));
        if (alpha <= 0) continue;
        ctx.globalAlpha = alpha * 0.55;
        const length = (2 + Math.floor(seed * 3)) * pixel;
        ctx.fillRect(snap(view.ox + x * view.ppt, pixel, view.ox), snap(view.oy + y * view.ppt, pixel, view.oy), length, pixel);
      }
    }
    ctx.globalAlpha = 1;
  }

  /** Light dashes that drift downstream along the drawn curve of every river. */
  private drawFlow(ctx: CanvasRenderingContext2D, world: World, view: FrameView): void {
    const pixel = nativePixel(view);
    const { curve, time } = this;
    const { line } = this.terrain.look;
    ctx.fillStyle = FLOW;
    for (let y = view.y0; y < view.y1; y++) {
      for (let x = view.x0; x < view.x1; x++) {
        const i = y * world.w + x;
        if (world.water[i] !== WATER.river || world.road[i] !== 0 || frozen(world, i, line) || !curve.load(world, i)) continue;
        const phase = time * RIVER_LOOK.dashSpeed + hash01(x, y, 163);
        const t = phase - Math.floor(phase);
        curve.at(t);
        const side = (hash01(x, y, 167 + Math.floor(phase)) - 0.5) * halfWidth(world, i) * 1.1;
        const alpha = stepped(Math.sin(t * Math.PI));
        if (alpha <= 0) continue;
        ctx.globalAlpha = alpha * 0.7;
        const px = snap(view.ox + (curve.x + side) * view.ppt, pixel, view.ox);
        const py = snap(view.oy + (curve.y + side) * view.ppt, pixel, view.oy);
        const flat = Math.abs(curve.px[2] - curve.px[1]) >= Math.abs(curve.py[2] - curve.py[1]);
        ctx.fillRect(px, py, flat ? pixel * 2 : pixel, flat ? pixel : pixel * 2);
      }
    }
    ctx.globalAlpha = 1;
  }
}

/** Aligns a device coordinate to the native pixel grid that starts at `origin`. */
export function snap(value: number, pixel: number, origin: number): number {
  return Math.round(origin + Math.floor((value - origin) / pixel) * pixel);
}
