import { MOON, WATER } from '../engine/config';
import { hash01 } from '../engine/Rng';
import type { Sim } from '../engine/Sim';
import type { DayClock } from './DayClock';
import type { MapModes } from './MapModes';
import { ramp } from './Palette';
import type { FrameView, RenderLayer } from './Renderer';
import type { Terrain } from './Terrain';
import { frozen } from './Tint';
import { nativePixel, snap } from './Water';

const LIGHT = ramp('foam').hex[4];
/** Half widths of the path beyond which nothing glitters any more. */
const EDGE = 1.5;
const STEPS = 4;
/** CSS pixels: from far away the dashes do not grow with the tiles. */
const LONGEST = 9;
/** Place of the day from which the moon stands in the sky, and how long it does. */
const RISES = 0.45;
const STAYS = 2;

/**
 * The path of the moon: glitter on open water in a broad band before whoever looks. It follows the view,
 * as it does for everybody who walks along a shore, and wanders from east to west in the course of a night.
 */
export class MoonPath implements RenderLayer {
  readonly id = 'moonPath';
  private sim: Sim | null = null;
  private time = 0;

  constructor(
    private readonly day: DayClock,
    private readonly terrain: Terrain,
    private readonly modes: MapModes,
  ) {}

  begin(sim: Sim | null): void {
    this.sim = sim;
  }

  draw(ctx: CanvasRenderingContext2D, view: FrameView): void {
    const { sim, day } = this;
    // The last light of the day outshines it.
    const bright = day.night ** 3 * (1 - this.modes.veil);
    if (!sim || bright <= 0) return;
    this.time += (view.dtMs / 1000) * (view.reduceMotion ? 0.25 : 1);
    const { world } = sim;
    const { line } = this.terrain.look;
    const { time } = this;
    const spacing = 2 ** Math.round(Math.log2((MOON.spacing / view.zoom) * 4)) / 4;
    const pixel = nativePixel(view);
    // Middle and half width of the path in tiles.
    const middle = (view.width * (0.5 + MOON.way * (0.5 - (day.watch - RISES) / STAYS)) - view.ox) / view.ppt;
    const half = (MOON.width * view.width) / view.ppt;
    ctx.fillStyle = LIGHT;
    ctx.globalCompositeOperation = 'lighter';
    for (let gy = Math.floor(view.y0 / spacing); gy * spacing < view.y1; gy++) {
      // Waves push the edges of the path to and fro.
      const sway = Math.sin(gy * spacing * 0.31 + time * 0.4) * half * 0.22;
      const last = Math.min(view.x1, middle + sway + half * EDGE);
      for (let gx = Math.floor(Math.max(view.x0, middle + sway - half * EDGE) / spacing); gx * spacing < last; gx++) {
        const away = (gx * spacing - middle - sway) / (half * EDGE);
        const chance = (1 - away * away) ** 2 * MOON.dense;
        const seed = hash01(gx, gy, 6201);
        const age = time / MOON.life + seed * 9;
        const round = Math.floor(age);
        if (hash01(gx, gy, 6203 + round) > chance) continue;
        const x = (gx + hash01(gx, gy, 6211 + round)) * spacing;
        const y = (gy + hash01(gx, gy, 9311 + round)) * spacing;
        const i = world.at(x, y);
        if (i < 0 || (world.water[i] !== WATER.ocean && world.water[i] !== WATER.lake) || frozen(world, i, line)) continue;
        const alpha = Math.round(Math.sin((age - round) * Math.PI) * STEPS) / STEPS;
        if (alpha <= 0) continue;
        ctx.globalAlpha = alpha * MOON.alpha * bright * (0.4 + 0.9 * chance);
        const long = Math.min(LONGEST * view.scale, (2 + Math.floor(seed * 3)) * pixel);
        ctx.fillRect(snap(view.ox + x * view.ppt, pixel, view.ox), snap(view.oy + y * view.ppt, pixel, view.oy), Math.round(long), Math.max(1, Math.round(pixel)));
      }
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }
}
