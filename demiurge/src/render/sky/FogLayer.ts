import { FOG } from '../../engine/config';
import { hash01 } from '../../engine/Rng';
import type { Sim } from '../../engine/Sim';
import { smooth } from '../../sim/Fronts';
import { shapeFog } from '../art/clouds';
import { BAYER_4 } from '../dither';
import type { Fx } from '../Fx';
import { SNOW } from '../Palette';
import type { FrameView, RenderLayer } from '../Renderer';
import { FogMap } from './FogMap';
import { newCanvas, toCanvas } from './pictures';

/** Fog this thin is not drawn. */
const THIN = 0.12;

/** Fog in the valleys and over the waters of humid lands, while the day dawns. Only for the eye. */
export class FogLayer implements RenderLayer {
  readonly id = 'fog';
  /** 0..1: how much of the dawn is in the air. Whoever knows the hour sets it once per frame. */
  dawn = 0;
  private sim: Sim | null = null;
  private readonly map = new FogMap();
  private banks: HTMLCanvasElement[] = [];
  /** The whole map from far away, one pixel per tile, painted row by row when a dawn begins. */
  private readonly far = newCanvas(1, 1);
  private image = new ImageData(1, 1);
  private pixels = new Uint32Array(0);
  private row = -1;
  private shown = 0;
  private time = 0;

  constructor(private readonly fx: Fx) {}

  begin(sim: Sim | null): void {
    this.sim = sim;
    this.row = -1;
    this.shown = this.time = 0;
    if (!sim) return;
    const { w, h } = sim.world;
    this.far.canvas.width = w;
    this.far.canvas.height = h;
    this.image = new ImageData(w, h);
    this.pixels = new Uint32Array(this.image.data.buffer);
  }

  draw(ctx: CanvasRenderingContext2D, view: FrameView): void {
    const { sim, dawn, fx } = this;
    if (!sim) return;
    if (dawn <= 0) {
      // The next dawn looks at the land anew.
      this.row = -1;
      this.shown = 0;
      return;
    }
    this.time += fx.dt * (view.reduceMotion ? 0.4 : 1);
    if (this.row < sim.world.h) {
      this.paint(sim, performance.now() + FOG.sliceMs);
      return;
    }
    this.shown = Math.min(1, this.shown + view.dtMs / 1000 / FOG.fadeS);
    const strength = dawn * this.shown;
    const near = smooth((view.zoom - FOG.zooms[0]) / (FOG.zooms[1] - FOG.zooms[0]));
    if (near < 1) this.wide(ctx, view, sim, strength * (1 - near) * FOG.far * (1 - sim.wind.strength * FOG.wind));
    if (near > 0) this.close(ctx, view, sim, strength * near * FOG.alpha);
    ctx.globalAlpha = 1;
  }

  private wide(ctx: CanvasRenderingContext2D, view: FrameView, { world }: Sim, alpha: number): void {
    const aside = Math.sin((this.time / FOG.creepS) * Math.PI * 2) * FOG.creep * 0.4;
    ctx.globalAlpha = alpha;
    ctx.drawImage(this.far.canvas, Math.round(view.ox + aside * view.ppt), Math.round(view.oy), Math.round(world.w * view.ppt), Math.round(world.h * view.ppt));
  }

  /** Every bank creeps to and fro in its own time. Where a valley is sheltered it stays, where the wind gets in it thins out. */
  private close(ctx: CanvasRenderingContext2D, view: FrameView, { weather, air }: Sim, alpha: number): void {
    if (this.banks.length === 0) this.banks = Array.from({ length: FOG.variants }, (_, variant) => toCanvas(shapeFog(variant, FOG.grain)));
    const { spacing, creep } = FOG;
    const scale = view.ppt / FOG.grain;
    const turn = (this.time / FOG.creepS) * Math.PI * 2;
    for (let gy = Math.floor(view.y0 / spacing) - 1; gy * spacing < view.y1 + 6; gy++) {
      for (let gx = Math.floor(view.x0 / spacing) - 2; gx * spacing < view.x1 + 12; gx++) {
        const x = (gx + hash01(gx, gy, 8831)) * spacing;
        const y = (gy + hash01(gx, gy, 8837)) * spacing;
        const share = this.map.at(x, y);
        if (share < THIN) continue;
        const own = hash01(gx, gy, 8839);
        const bank = this.banks[Math.floor(own * FOG.variants)];
        const w = Math.round(bank.width * scale);
        const h = Math.round(bank.height * scale);
        const cx = x + Math.sin(turn * (0.7 + own * 0.6) + own * 19) * creep;
        ctx.globalAlpha = alpha * share * (0.75 + 0.25 * Math.sin(turn * 1.7 + own * 31)) * (1 - weather.cloudAt(x, y)) * Math.max(0, 1 - air.forceAt(x, y) * FOG.wind);
        ctx.drawImage(bank, Math.round(view.ox + cx * view.ppt - w / 2), Math.round(view.oy + y * view.ppt - h / 2), w, h);
      }
    }
  }

  private paint(sim: Sim, deadline: number): void {
    const { w, h } = sim.world;
    const { pixels, map } = this;
    if (this.row < 0) {
      map.survey(sim);
      this.row = 0;
      return;
    }
    for (; this.row < h; this.row++) {
      if (performance.now() >= deadline) return;
      const y = this.row;
      for (let x = 0, p = y * w; x < w; x++, p++) {
        const share = map.at(x + 0.5, y + 0.5);
        const step = share < 0.05 ? 0 : Math.floor(share * 3 + (BAYER_4[((y & 3) << 2) | (x & 3)] + 0.5) / 16);
        pixels[p] = step === 0 ? 0 : ((SNOW.pixels[1 + Math.min(2, step)] & 0xffffff) | ((85 * Math.min(3, step)) << 24)) >>> 0;
      }
    }
    this.far.putImageData(this.image, 0, 0);
  }
}
