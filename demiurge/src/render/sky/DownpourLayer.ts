import { DOWNPOUR, SHOWER } from '../../engine/config';
import type { Sim } from '../../engine/Sim';
import type { Push } from '../../physics/Push';
import { smooth } from '../../sim/Fronts';
import type { Fx } from '../Fx';
import type { FrameView, RenderLayer } from '../Renderer';
import { nativePixel } from '../Water';
import { rainPlate, scroll, snowPlate } from './RainTiles';
import { drawSplashes } from './Splashes';

const { cell: CELL, levels: LEVELS } = DOWNPOUR;

/**
 * Rain and snow close to the ground. The view is divided into cells that lie still over the land;
 * each shows as many drops as fall there, cut from a pattern that scrolls past below all of them.
 */
export class DownpourLayer implements RenderLayer {
  readonly id = 'downpour';
  private sim: Sim | null = null;
  /** Seconds it has been falling, and how far the wind has carried the snow. */
  private time = 0;
  private carried = 0;
  /** The wind in the middle of the view, 1 = as strong as an ordinary storm gets. */
  private aside = 0;
  private readonly breath: Push = { x: 0, y: 0 };
  /** Cells in view: how much of each layer they show, 0..LEVELS. */
  private wet = new Uint8Array(0);
  private white = new Uint8Array(0);
  private cols = 0;
  private rows = 0;

  constructor(private readonly fx: Fx) {}

  begin(sim: Sim | null): void {
    this.sim = sim;
    this.time = this.carried = 0;
  }

  draw(ctx: CanvasRenderingContext2D, view: FrameView): void {
    const { sim, fx } = this;
    const shown = smooth((view.zoom - DOWNPOUR.from) / (DOWNPOUR.full - DOWNPOUR.from));
    if (!sim || sim.weather.fronts.length === 0) return;
    const pace = fx.dt * (view.reduceMotion ? 0.6 : 1);
    this.time += pace;
    // One slant for the whole picture, and it changes slowly: drops that turn on the spot would look like a mistake.
    sim.air.at((view.x0 + view.x1) / 2, (view.y0 + view.y1) / 2, this.breath);
    this.aside += (this.breath.x - this.aside) * Math.min(1, pace * DOWNPOUR.follow);
    this.carried += this.aside * DOWNPOUR.drift * pace;
    if (shown <= 0) return;
    const p = nativePixel(view);
    const tiles = (CELL * p) / view.ppt;
    const x0 = Math.floor(view.x0 / tiles);
    const y0 = Math.floor(view.y0 / tiles);
    const rain = this.measure(sim, view, tiles, x0, y0);
    if (rain === 0) return;
    const plenty = shown * (view.reduceMotion ? DOWNPOUR.calm : 1);
    if ((rain & 1) !== 0) this.rain(ctx, view, p, x0, y0, plenty);
    if ((rain & 2) !== 0) this.snow(ctx, view, p, x0, y0, plenty);
    ctx.globalAlpha = 1;
    if ((rain & 1) !== 0 && view.zoom >= DOWNPOUR.splashFrom) drawSplashes(ctx, view, sim, this.time, fx.decoration * plenty);
  }

  /** What falls in each cell. Returns 1 for rain, 2 for snow, 3 for both, 0 when it is dry. */
  private measure(sim: Sim, view: FrameView, tiles: number, x0: number, y0: number): number {
    const { weather, world } = sim;
    const cols = Math.ceil(view.x1 / tiles) - x0;
    const rows = Math.ceil(view.y1 / tiles) - y0;
    if (this.wet.length < cols * rows) {
      this.wet = new Uint8Array(cols * rows);
      this.white = new Uint8Array(cols * rows);
    }
    this.cols = cols;
    this.rows = rows;
    let any = 0;
    const many = (LEVELS - 0.01) * (0.4 + 0.6 * this.fx.decoration);
    for (let cy = 0, c = 0; cy < rows; cy++) {
      for (let cx = 0; cx < cols; cx++, c++) {
        this.wet[c] = this.white[c] = 0;
        const x = (x0 + cx + 0.5) * tiles;
        const y = (y0 + cy + 0.5) * tiles;
        const down = weather.rainAt(x, y);
        if (down < SHOWER.least / 2) continue;
        const i = world.at(Math.min(world.w - 1, Math.max(0, x)), Math.min(world.h - 1, Math.max(0, y)));
        const frost = weather.snowShare(sim, i);
        if (frost < 0.95) this.wet[c] = Math.ceil(down * (1 - frost) * many);
        if (frost > 0.05) this.white[c] = Math.ceil(down * frost * many);
        if (this.wet[c] > 0) any |= 1;
        if (this.white[c] > 0) any |= 2;
      }
    }
    return any;
  }

  private rain(ctx: CanvasRenderingContext2D, view: FrameView, p: number, x0: number, y0: number, alpha: number): void {
    const most = DOWNPOUR.slants + DOWNPOUR.steeper;
    const slant = Math.max(-most, Math.min(most, Math.round(this.aside * DOWNPOUR.slants)));
    const lean = (slant / DOWNPOUR.slants) * DOWNPOUR.slant;
    for (let layer = 0; layer < DOWNPOUR.rain.length; layer++) {
      const { speed, from } = DOWNPOUR.rain[layer];
      if (view.zoom < from) continue;
      const fallen = this.time * speed;
      ctx.globalAlpha = alpha;
      scroll(ctx, view, rainPlate(layer, slant), this.wet, p, x0, y0, this.cols, this.rows, fallen * lean, fallen);
    }
  }

  private snow(ctx: CanvasRenderingContext2D, view: FrameView, p: number, x0: number, y0: number, alpha: number): void {
    for (let layer = 0; layer < DOWNPOUR.snow.length; layer++) {
      const { speed, sway, from } = DOWNPOUR.snow[layer];
      if (view.zoom < from) continue;
      const aside = this.carried * (0.7 + layer * 0.25) + Math.sin(this.time * 0.8 + layer * 2.1) * sway;
      ctx.globalAlpha = alpha;
      scroll(ctx, view, snowPlate(layer), this.white, p, x0, y0, this.cols, this.rows, aside, this.time * speed + Math.sin(this.time * 1.3 + layer) * 2);
    }
  }
}
