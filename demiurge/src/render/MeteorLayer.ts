import { HIGHLIGHT, INK, METEOR, NP_NEAR, SHOCK, SHOW, TICKS_PER_SECOND } from '../engine/config';
import { hash01 } from '../engine/Rng';
import type { Sim } from '../engine/Sim';
import type { Meteor } from '../sim/Meteors';
import type { Fx } from './Fx';
import type { LightSource } from './Glow';
import { ramp } from './Palette';
import { TYPE } from './Particles';
import type { FrameView, RenderLayer } from './Renderer';
import { nativePixel } from './Water';

const ROCK = ramp('rock').hex;
const RED = ramp('danger').hex[3];
const EMBER = ramp('ember').hex;
const LAVA = ramp('lava').hex;
const FOAM = ramp('foam').hex[4];
const DOTS = 64;

/** Meteors on their way down, the place they aim at, and the shockwaves they leave. */
export class MeteorLayer implements RenderLayer, LightSource {
  readonly id = 'meteors';
  private sim: Sim | null = null;
  private owed = 0;

  constructor(private readonly fx: Fx) {}

  begin(sim: Sim | null): void {
    this.sim = sim;
  }

  draw(ctx: CanvasRenderingContext2D, view: FrameView): void {
    const { sim, fx } = this;
    if (!sim) return;
    for (const meteor of sim.meteors.falling) this.drawMeteor(ctx, view, meteor);
    for (const blast of fx.blasts) this.drawBlast(ctx, view, blast.x, blast.y, blast.radius, blast.ageMs / SHOW.blastMs);
    this.drawFronts(ctx, view);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  /** The wall of air on its way over the land. */
  private drawFronts(ctx: CanvasRenderingContext2D, view: FrameView): void {
    const { sim } = this;
    if (!sim || sim.shocks.list.length === 0) return;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = FOAM;
    for (const shock of sim.shocks.list) {
      const at = Math.min(shock.reach, shock.at + (view.alpha * SHOCK.pace) / TICKS_PER_SECOND);
      ctx.globalAlpha = 0.12 + 0.5 * sim.shocks.force(shock, at);
      dots(ctx, view, shock.x, shock.y, at, 1);
    }
  }

  /** Its own glow is a part of its picture; here it turns the night around it into day. */
  shine(ctx: CanvasRenderingContext2D, view: FrameView): void {
    const { sim, fx } = this;
    const { glow } = fx;
    if (!sim || !glow.falls) return;
    for (const meteor of sim.meteors.falling) {
      const { x, y, radius, warning, flight, age } = meteor;
      const t = (age + view.alpha - warning) / flight;
      // The warning on the ground must be seen in the dark, too.
      glow.draw(ctx, view, 'ember', x, y, radius * (1.2 + Math.max(0, t) * 1.4), 0.28 + 0.4 * Math.max(0, t));
      if (t <= 0) continue;
      const [px, py] = path(meteor, t);
      glow.draw(ctx, view, 'ember', px, py, Math.max(0.8, radius * 0.34) * 7, 1);
    }
    for (const { x, y, radius, ageMs } of fx.blasts) glow.draw(ctx, view, 'ember', x, y, radius * 1.6, 0.8 * (1 - ageMs / SHOW.blastMs));
    ctx.globalAlpha = 1;
  }

  private drawMeteor(ctx: CanvasRenderingContext2D, view: FrameView, meteor: Meteor): void {
    const { x, y, radius, warning, flight } = meteor;
    const age = meteor.age + view.alpha;
    const total = age / (warning + flight);
    const t = Math.max(0, (age - warning) / flight);
    // The ring closes in and beats faster and faster.
    const beat = 0.5 + 0.5 * Math.sin(view.time * (8 + total * 16));
    ctx.globalAlpha = 0.45 + 0.5 * beat;
    ctx.fillStyle = RED;
    dots(ctx, view, x, y, radius * (1 + 0.5 * (1 - total) ** 2), 1);
    dots(ctx, view, x, y, radius * 0.45, 1);
    // Its shadow gathers under it.
    ctx.fillStyle = INK;
    ctx.globalAlpha = 0.1 + 0.32 * total;
    disc(ctx, view, x, y, radius * (0.25 + 0.6 * total));
    if (t <= 0) return;

    const size = Math.max(0.8, radius * 0.34);
    const { glow, particles } = this.fx;
    ctx.globalCompositeOperation = 'lighter';
    glow.draw(ctx, view, 'ember', x, y, radius * 2.4 * t, 0.5 * t);
    ctx.globalCompositeOperation = 'source-over';
    for (let k = SHOW.trail; k >= 0; k--) {
      const back = t - k * SHOW.trailLag * (1 + k * 0.15);
      if (back < 0) continue;
      const [px, py] = path(meteor, back);
      const share = 1 - k / (SHOW.trail + 1);
      ctx.globalAlpha = 0.25 + 0.75 * share;
      ctx.fillStyle = share > 0.86 ? EMBER[4] : share > 0.6 ? EMBER[2] : share > 0.3 ? LAVA[2] : LAVA[1];
      blob(ctx, view, px, py, size * (0.35 + 0.75 * share), k);
    }
    const [px, py] = path(meteor, t);
    ctx.globalCompositeOperation = 'lighter';
    glow.draw(ctx, view, 'ember', px, py, size * 4, 0.6);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.fillStyle = ROCK[0];
    blob(ctx, view, px, py, size, 1);
    ctx.fillStyle = ROCK[2];
    blob(ctx, view, px - size * 0.18, py - size * 0.2, size * 0.66, 2);
    ctx.fillStyle = EMBER[3];
    blob(ctx, view, px + size * 0.3, py + size * 0.36, size * 0.42, 3);

    // Smoke stays behind in the air. Height is drawn upward, so the particle's z carries it.
    this.owed += this.fx.dt * 90;
    for (; this.owed >= 1; this.owed--) {
      const roll = hash01(Math.round(view.time * 1000), Math.round(this.owed * 16), 857);
      const [sx, sy] = path(meteor, t - 0.03 - roll * 0.1);
      const up = y - sy;
      if (up <= 0) continue;
      particles.spawn(roll < 0.7 ? TYPE.smoke : TYPE.ember, sx + (roll - 0.5) * size, y, up, (sx - x) * 0.05, 0, 0.4);
    }
  }

  private drawBlast(ctx: CanvasRenderingContext2D, view: FrameView, x: number, y: number, radius: number, t: number): void {
    const reach = radius * (1 - (1 - t) ** 2.4);
    ctx.globalCompositeOperation = 'lighter';
    if (t < 0.6) this.fx.glow.draw(ctx, view, 'ember', x, y, radius * (0.6 + t), 0.9 * (1 - t / 0.6));
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = (1 - t) ** 1.2 * 0.9;
    ctx.fillStyle = t < 0.25 ? HIGHLIGHT : FOAM;
    dots(ctx, view, x, y, reach, 2);
  }
}

/** Position on the way down, `t` 0..1; it speeds up a little. */
function path({ x, y }: Meteor, t: number): [x: number, y: number] {
  const left = 1 - t * (0.75 + 0.25 * t);
  return [x + METEOR.from.x * left, y - METEOR.from.z * left];
}

/** A ring of native pixels, `thick` of them wide. */
export function dots(ctx: CanvasRenderingContext2D, view: FrameView, x: number, y: number, radius: number, thick: number): void {
  const p = Math.max(1, Math.round(nativePixel(view) * thick));
  const n = Math.min(720, Math.max(DOTS, Math.round((radius * view.ppt * Math.PI * 2) / p)));
  let lastX = NaN;
  let lastY = NaN;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2;
    const px = Math.round((x + Math.cos(a) * radius) * NP_NEAR);
    const py = Math.round((y + Math.sin(a) * radius) * NP_NEAR);
    if (px === lastX && py === lastY) continue;
    lastX = px;
    lastY = py;
    ctx.fillRect(Math.round(view.ox + (px / NP_NEAR) * view.ppt), Math.round(view.oy + (py / NP_NEAR) * view.ppt), p, p);
  }
}

/** A filled circle of rows on the native pixel grid. */
export function disc(ctx: CanvasRenderingContext2D, view: FrameView, x: number, y: number, radius: number): void {
  const p = nativePixel(view);
  const rows = Math.ceil((radius * view.ppt) / p);
  const cx = view.ox + x * view.ppt;
  const cy = view.oy + y * view.ppt;
  for (let row = -rows; row < rows; row++) {
    const half = Math.round(Math.sqrt(Math.max(0, rows * rows - (row + 0.5) * (row + 0.5)))) * p;
    const top = Math.round(cy + row * p);
    if (half > 0) ctx.fillRect(Math.round(cx - half), top, Math.round(half * 2), Math.round(cy + (row + 1) * p) - top);
  }
}

/** A lump of rock or fire with a ragged edge. */
export function blob(ctx: CanvasRenderingContext2D, view: FrameView, x: number, y: number, radius: number, seed: number): void {
  const p = nativePixel(view);
  const rows = Math.max(1, Math.round((radius * view.ppt) / p));
  const cx = view.ox + x * view.ppt;
  const cy = view.oy + y * view.ppt;
  for (let row = -rows; row < rows; row++) {
    const wide = Math.sqrt(Math.max(0, rows * rows - (row + 0.5) * (row + 0.5)));
    const left = Math.round(wide * (0.85 + 0.3 * hash01(row, seed, 853))) * p;
    const right = Math.round(wide * (0.85 + 0.3 * hash01(row, seed, 859))) * p;
    const top = Math.round(cy + row * p);
    ctx.fillRect(Math.round(cx - left), top, Math.round(left + right), Math.max(1, Math.round(cy + (row + 1) * p) - top));
  }
}
