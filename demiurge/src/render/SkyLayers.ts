import { HIGHLIGHT, INK, SHOW, SKY_LOOK } from '../engine/config';
import { hash01 } from '../engine/Rng';
import type { Bolt, Fx } from './Fx';
import type { LightSource } from './Glow';
import { ramp } from './Palette';
import type { FrameView, RenderLayer } from './Renderer';
import { nativePixel } from './Water';

/** Particles lie over everything that stands on the ground. */
export class ParticleLayer implements RenderLayer {
  readonly id = 'particles';
  constructor(private readonly fx: Fx) {}

  draw(ctx: CanvasRenderingContext2D, view: FrameView): void {
    this.fx.particles.draw(ctx, view);
  }
}

/** Sparks and embers shine above the darkness of the night. */
export class SparkLayer implements RenderLayer {
  readonly id = 'sparks';
  constructor(private readonly fx: Fx) {}

  draw(ctx: CanvasRenderingContext2D, view: FrameView): void {
    this.fx.particles.drawGlowing(ctx, view);
  }
}

const HALO = ramp('info').hex[3];
/** Two strokes in the same channel, then it fades. */
const lightOf = ({ ageMs: t }: Bolt): number => (t < 90 ? 1 : t < 130 ? 0.25 : t < 200 ? 0.9 : Math.max(0, 1 - (t - 200) / 140) * 0.6);
/** Steps of a bolt, and how far each one may jump sideways (tiles). */
const JOINTS = 14;
const JUMP = 1.1;

/** Bolts of lightning and the light they throw. */
export class LightningLayer implements RenderLayer, LightSource {
  readonly id = 'lightning';
  constructor(private readonly fx: Fx) {}

  draw(ctx: CanvasRenderingContext2D, view: FrameView): void {
    const { bolts, glow } = this.fx;
    if (bolts.length === 0) return;
    ctx.globalCompositeOperation = 'lighter';
    for (const bolt of bolts) {
      const light = lightOf(bolt);
      const calm = view.reduceMotion ? 0.4 : 1;
      const radius = Math.max(5, 30 / view.zoom);
      glow.draw(ctx, view, 'info', bolt.x, bolt.y - bolt.z, radius, light * 0.8 * calm);
      glow.draw(ctx, view, 'ember', bolt.x, bolt.y - bolt.z, radius * 0.45, light * calm);
      this.stroke(ctx, view, bolt, light);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  /** For a moment the land around it lies in full light. */
  shine(ctx: CanvasRenderingContext2D, view: FrameView): void {
    const { bolts, glow } = this.fx;
    if (!glow.falls) return;
    for (const bolt of bolts) glow.draw(ctx, view, 'info', bolt.x, bolt.y - bolt.z, Math.max(14, 60 / view.zoom), lightOf(bolt) * (view.reduceMotion ? 0.3 : 0.8));
    ctx.globalAlpha = 1;
  }

  private stroke(ctx: CanvasRenderingContext2D, view: FrameView, bolt: Bolt, light: number): void {
    const pixel = nativePixel(view);
    const ground = view.oy + (bolt.y - bolt.z) * view.ppt;
    // From far away a storm is something small: its bolts leave its own clouds.
    const top = bolt.force < 1 && view.zoom < SKY_LOOK.gone ? ground - SKY_LOOK.bolt * view.ppt : Math.min(-20, ground - view.height * 0.4);
    const step = (ground - top) / JOINTS;
    const jump = Math.min(JUMP * view.ppt, step * 0.55);
    let x = view.ox + bolt.x * view.ppt;
    let y = ground;
    for (let k = 0; k < JOINTS; k++) {
      const nx = x + (hash01(bolt.seed, k, 443) - 0.5) * 2 * jump;
      const ny = y - step;
      this.line(ctx, x, y, nx, ny, pixel, light);
      // Side branches reach down and end in the air.
      if (k > 2 && hash01(bolt.seed, k, 449) < 0.35) {
        const side = hash01(bolt.seed, k, 457) < 0.5 ? -1 : 1;
        this.line(ctx, nx, ny, nx + side * jump * 1.6, ny + step * 0.9, pixel * 0.7, light * 0.6);
      }
      x = nx;
      y = ny;
    }
  }

  /** A line of square pixels with a soft halo. */
  private line(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, pixel: number, light: number): void {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) / pixel));
    const p = Math.max(1, Math.round(pixel));
    const wide = p * 3;
    for (let pass = 0; pass < 2; pass++) {
      ctx.globalAlpha = pass === 0 ? light * 0.28 : light;
      ctx.fillStyle = pass === 0 ? HALO : HIGHLIGHT;
      const s = pass === 0 ? wide : p;
      for (let k = 0; k < n; k++) {
        const t = k / n;
        ctx.fillRect(Math.round(x0 + (x1 - x0) * t - s / 2), Math.round(y0 + (y1 - y0) * t), s, p);
      }
    }
  }
}

/** Rising words and the white flash, above the map modes. */
export class LabelLayer implements RenderLayer {
  readonly id = 'labels';
  constructor(private readonly fx: Fx) {}

  draw(ctx: CanvasRenderingContext2D, view: FrameView): void {
    this.fx.labels.draw(ctx, view);
    if (this.fx.darkMs > 0) {
      ctx.globalAlpha = SHOW.dark;
      ctx.fillStyle = INK;
      ctx.fillRect(0, 0, view.width, view.height);
      ctx.globalAlpha = 1;
    }
    if (this.fx.flash <= 0) return;
    ctx.globalAlpha = this.fx.flash;
    ctx.fillStyle = HIGHLIGHT;
    ctx.fillRect(0, 0, view.width, view.height);
    ctx.globalAlpha = 1;
  }
}
