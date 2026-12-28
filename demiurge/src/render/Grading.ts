import { NP_MID, NP_NEAR, VEIL } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { type DayClock, WATCH } from './DayClock';
import { fadeGrade, gradeAt, isPlain, plainGrade, type Grade } from './daylight';
import type { Fx } from './Fx';
import type { LightSource } from './Glow';
import { LampLight } from './LampLight';
import type { MapModes } from './MapModes';
import type { FrameView, RenderLayer } from './Renderer';
import type { Terrain } from './Terrain';

/** The map of light grows in steps, so that a zoom does not make a new one every frame. */
const STEP = 128;
const css = (r: number, g: number, b: number): string => `rgb(${Math.round(r * 255)} ${Math.round(g * 255)} ${Math.round(b * 255)})`;

/**
 * Day and night. The hour colors a map of the light in view, at native resolution; lamps and fires lay
 * their pools of light over it, and the whole picture is multiplied by it once. So the ground around a
 * lamp gets its own colors back instead of a colored fog. What shines by itself is added afterwards.
 */
export class Grading implements RenderLayer {
  readonly id = 'grading';
  readonly lamplight: LampLight;
  private sim: Sim | null = null;
  private readonly grade: Grade = plainGrade();
  private readonly canvas = document.createElement('canvas');
  private readonly own = this.canvas.getContext('2d', { alpha: false }) as CanvasRenderingContext2D;
  /** The view of the map of light: one of its pixels is one native pixel. */
  private lit: FrameView | null = null;

  constructor(
    private readonly clock: DayClock,
    private readonly fx: Fx,
    private readonly terrain: Terrain,
    private readonly modes: MapModes,
    /** Whatever else shines at night. */
    private readonly sources: readonly LightSource[],
  ) {
    this.lamplight = new LampLight(terrain, clock);
  }

  begin(sim: Sim | null): void {
    this.sim = sim;
    this.lamplight.begin(sim);
  }

  draw(ctx: CanvasRenderingContext2D, view: FrameView): void {
    const { sim, clock, grade, lamplight, sources } = this;
    if (!sim) return;
    lamplight.update(sim, view);
    // A thematic map keeps the colors that its legend shows.
    const share = 1 - this.modes.veil;
    fadeGrade(gradeAt(clock.watch, clock.sun, grade), 1 - share);
    // Dust in the upper air: a dull, brown light all day.
    const dust = (sim.planet.veil.dim / VEIL.darkest) * share;
    if (dust > 0.02) {
      grade.r *= 1 - (1 - VEIL.tint[0]) * dust;
      grade.g *= 1 - (1 - VEIL.tint[1]) * dust;
      grade.b *= 1 - (1 - VEIL.tint[2]) * dust;
    }
    if (clock.watch >= WATCH.day) {
      // By day no lamp makes a difference: the light of the hour is one color.
      if (!isPlain(grade)) this.fill(ctx, sim, view, 'multiply', css(grade.r, grade.g, grade.b));
    } else if (!isPlain(grade)) {
      this.lay(ctx, sim, view, share);
      ctx.globalCompositeOperation = 'lighter';
      lamplight.draw(ctx, sim, view, 'shine', share);
      ctx.globalCompositeOperation = 'source-over';
      lamplight.drawFlames(ctx, sim, view, share);
    }
    for (const source of sources) source.shine(ctx, view);
  }

  /** Multiplies the picture by the light of the hour and of all lamps. */
  private lay(ctx: CanvasRenderingContext2D, sim: Sim, view: FrameView, share: number): void {
    const { own, grade, fx, sources } = this;
    const lit = this.open(view);
    const { w, h } = sim.world;
    // The void knows no hours.
    own.globalAlpha = 1;
    own.fillStyle = '#ffffff';
    own.fillRect(0, 0, lit.width, lit.height);
    own.fillStyle = css(grade.r, grade.g, grade.b);
    own.fillRect(lit.ox, lit.oy, w * lit.ppt, h * lit.ppt);
    this.lamplight.draw(own, sim, lit, 'pools', share);
    fx.glow.falls = true;
    try {
      for (const source of sources) source.shine(own, lit);
    } finally {
      fx.glow.falls = false;
    }
    const s = view.ppt / lit.ppt;
    const left = Math.round(view.ox - lit.ox * s);
    const top = Math.round(view.oy - lit.oy * s);
    ctx.globalCompositeOperation = 'multiply';
    ctx.drawImage(this.canvas, 0, 0, lit.width, lit.height, left, top, Math.round(view.ox + (lit.width - lit.ox) * s) - left, Math.round(view.oy + (lit.height - lit.oy) * s) - top);
    // A breath of color in the shadows, where multiplying does nothing. Slow machines do without it.
    const lift = fx.decoration;
    if ((grade.liftR + grade.liftG + grade.liftB) * lift > 0.004) this.fill(ctx, sim, view, 'lighter', css(grade.liftR * lift, grade.liftG * lift, grade.liftB * lift));
    ctx.globalCompositeOperation = 'source-over';
  }

  /** One color over the whole world, but not over the void around it. */
  private fill(ctx: CanvasRenderingContext2D, { world }: Sim, view: FrameView, how: GlobalCompositeOperation, color: string): void {
    const x0 = Math.max(0, view.ox);
    const y0 = Math.max(0, view.oy);
    ctx.globalCompositeOperation = how;
    ctx.fillStyle = color;
    ctx.fillRect(x0, y0, Math.min(view.width, Math.round(view.ox + world.w * view.ppt)) - x0, Math.min(view.height, Math.round(view.oy + world.h * view.ppt)) - y0);
    ctx.globalCompositeOperation = 'source-over';
  }

  /** Fits the map of light to the view, on the pixel grid of the ground that is on screen. */
  private open(view: FrameView): FrameView {
    const { canvas, own, terrain } = this;
    const np = terrain.nearAlpha > 0 ? NP_NEAR : terrain.midAlpha > 0 ? NP_MID : 1;
    const s = view.ppt / np;
    const lit = (this.lit ??= { ...view });
    Object.assign(lit, view);
    lit.ppt = np;
    lit.ox = -Math.floor(-view.ox / s);
    lit.oy = -Math.floor(-view.oy / s);
    lit.width = Math.ceil(view.width / s) + 1;
    lit.height = Math.ceil(view.height / s) + 1;
    const wide = Math.ceil(lit.width / STEP) * STEP;
    const high = Math.ceil(lit.height / STEP) * STEP;
    if (canvas.width !== wide || canvas.height !== high) {
      canvas.width = wide;
      canvas.height = high;
      own.imageSmoothingEnabled = false;
    }
    return lit;
  }
}
