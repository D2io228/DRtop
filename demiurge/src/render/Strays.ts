import { HAND, INK, NP_NEAR, STRAYS, THING, THINGS, TICKS_PER_SECOND } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { LIE } from '../physics/Loose';
import { DOTS } from './art/things';
import { overOf, shareOf, underOf, type Foliage } from './Foliage';
import { drawFlameAt } from './FireLayer';
import { ramp } from './Palette';
import type { FrameView } from './Renderer';
import { sprites } from './Sprites';
import { LIES_FLAT } from './Yard';

const { margin: MARGIN, most: MOST } = STRAYS;
const DOT = DOTS.map(([id, step]) => ramp(id).hex[step]);
const FOAM = ramp('foam').hex;
/** Native pixels of each kind that are under water when it swims. */
const DRAFT = Uint8Array.from(THINGS, (key) => STRAYS.draft[key]);
const SINKS = STRAYS.sinks * TICKS_PER_SECOND;

/** Everything loose that is in view: trunks, stones, wreckage. Drawn between creatures and houses, by the place they lie on. */
export class Strays {
  /** Bodies in view in the last frame. */
  drawn = 0;
  private readonly slots = new Int16Array(MOST);
  private readonly px = new Float32Array(MOST);
  private readonly py = new Float32Array(MOST);
  private readonly pz = new Float32Array(MOST);
  /** The first in every half row of tiles, and the next one in the same. */
  private heads = new Int16Array(256);
  private readonly after = new Int16Array(MOST);
  private top = 0;

  constructor(private readonly foliage: Foliage) {}

  begin(): void {
    this.drawn = 0;
  }

  /** Finds the bodies in view, between two ticks. */
  collect(sim: Sim, view: FrameView): void {
    const p = sim.things.pool;
    const { slots, px, py, pz, after } = this;
    sprites().yard.spare = STRAYS.bake;
    this.drawn = 0;
    if (p.count === 0) return;
    this.top = (Math.floor(view.y0) - MARGIN) * 2;
    const rows = (Math.ceil(view.y1) + MARGIN) * 2 - this.top + 2;
    if (this.heads.length < rows) this.heads = new Int16Array(rows * 2);
    this.heads.fill(-1);
    let n = 0;
    for (let i = 0; i < p.top && n < MOST; i++) {
      if (p.alive[i] === 0 || p.state[i] === LIE.held) continue;
      const x = p.prevX[i] + (p.x[i] - p.prevX[i]) * view.alpha;
      const y = p.prevY[i] + (p.y[i] - p.prevY[i]) * view.alpha;
      const z = p.prevZ[i] + (p.z[i] - p.prevZ[i]) * view.alpha;
      if (x < view.x0 - MARGIN || x > view.x1 + MARGIN || y < view.y0 - MARGIN || y - z > view.y1 + MARGIN) continue;
      const row = Math.min(rows - 1, Math.floor(y * 2) - this.top);
      slots[n] = i;
      px[n] = x;
      py[n] = y;
      pz[n] = z;
      after[n] = this.heads[row];
      this.heads[row] = n++;
    }
    this.drawn = n;
  }

  /** From above: a dot for each that is big enough. */
  drawMarks(ctx: CanvasRenderingContext2D, sim: Sim, view: FrameView, middle: number): void {
    if (middle <= 0) return;
    const p = sim.things.pool;
    const { slots, px, py, pz, drawn } = this;
    const { ppt, ox, oy } = view;
    const solid = ctx.globalAlpha;
    const edge = Math.max(1, Math.round(ppt / 6));
    ctx.globalAlpha = solid * middle;
    for (let n = 0; n < drawn; n++) {
      const i = slots[n];
      if (p.radius[i] < STRAYS.dot) continue;
      const side = Math.max(1, Math.round(ppt * p.radius[i] * 1.1));
      const long = p.kind[i] === THING.log ? side * 2 : side;
      const upright = Math.abs(Math.sin(p.angle[i])) > 0.7;
      const [w, h] = upright ? [side, long] : [long, side];
      const x = Math.round(ox + px[n] * ppt - w / 2);
      const y = Math.round(oy + (py[n] - pz[n]) * ppt - h / 2);
      ctx.fillStyle = INK;
      ctx.fillRect(x - edge, y - edge, w + edge * 2, h + edge * 2);
      ctx.fillStyle = DOT[p.kind[i]];
      ctx.fillRect(x, y, w, h);
    }
    ctx.globalAlpha = solid;
  }

  /** Foam and shadows on the water: below everything that swims. */
  drawWater(ctx: CanvasRenderingContext2D, sim: Sim, view: FrameView): void {
    const p = sim.things.pool;
    const { slots, px, py, drawn } = this;
    const solid = ctx.globalAlpha;
    const { ppt, ox, oy } = view;
    const px1 = Math.max(1, Math.round(ppt / NP_NEAR));
    const clock = view.reduceMotion ? 0 : view.time;
    for (let n = 0; n < drawn; n++) {
      const i = slots[n];
      if (p.state[i] !== LIE.afloat || p.kind[i] === THING.thatch) continue;
      const speed = Math.hypot(p.vx[i], p.vy[i]);
      const reach = p.radius[i];
      if (speed < STRAYS.wave) {
        // It rocks: a short line of foam comes and goes on either side.
        const beat = Math.floor(clock * 1.3 + i * 0.7) & 3;
        if (beat > 1) continue;
        ctx.globalAlpha = solid * 0.6;
        ctx.fillStyle = FOAM[3];
        const side = beat === 0 ? -1 : 1;
        ctx.fillRect(Math.round(ox + (px[n] + side * (reach + 0.2)) * ppt), Math.round(oy + (py[n] + 0.1) * ppt), px1 * 2, px1);
        continue;
      }
      // Two arms of a wave open behind it, one step after the other.
      const [ux, uy] = [p.vx[i] / speed, p.vy[i] / speed];
      const shift = (clock * 2.4 + i * 0.37) % 1;
      for (let k = 0; k < 4; k++) {
        const back = reach * 0.6 - (k + shift) * 0.24;
        const out = reach * 0.45 + (k + shift) * 0.11;
        ctx.globalAlpha = solid * (0.85 - (k + shift) * 0.2);
        ctx.fillStyle = FOAM[k < 2 ? 4 : 3];
        for (let side = -1; side <= 1; side += 2) {
          const x = px[n] + ux * back - uy * out * side;
          const y = py[n] + (uy * back + ux * out * side) * 0.8 + 0.08;
          ctx.fillRect(Math.round(ox + x * ppt), Math.round(oy + y * ppt), k < 2 ? px1 * 2 : px1, px1);
        }
      }
    }
    ctx.globalAlpha = solid;
  }

  /** Everything whose middle lies in one half row of tiles. */
  drawRow(ctx: CanvasRenderingContext2D, sim: Sim, view: FrameView, half: number): void {
    const row = half - this.top;
    if (row < 0 || row >= this.heads.length) return;
    for (let n = this.heads[row]; n >= 0; n = this.after[n]) this.drawOne(ctx, sim, view, this.slots[n], this.px[n], this.py[n], this.pz[n]);
  }

  /** The one in the hand hangs above everything else. */
  drawHeld(ctx: CanvasRenderingContext2D, sim: Sim, view: FrameView, i: number): void {
    const p = sim.things.pool;
    this.drawOne(ctx, sim, view, i, p.x[i], p.y[i], p.z[i]);
  }

  private drawOne(ctx: CanvasRenderingContext2D, sim: Sim, view: FrameView, i: number, x: number, y: number, z: number): void {
    const p = sim.things.pool;
    const { atlas, yard } = sprites();
    const kind = p.kind[i];
    const [size, look, state, angle, spin] = [p.size[i], p.look[i], p.state[i], p.angle[i], p.spin[i]];
    // Every body keeps its own shape for life.
    const variant = (i * 5 + p.generation[i]) % 6;
    const solid = ctx.globalAlpha;
    const now = sim.tick + view.alpha;
    const left = (p.until[i] - now) / STRAYS.fade;
    const shown = state === LIE.held ? 1 : Math.min(1, Math.max(0.15, left), Math.max(0.2, (now - p.born[i]) / STRAYS.comes));
    if (state >= LIE.afloat && state !== LIE.held) {
      const lies = LIES_FLAT[kind] === 1 || kind === THING.wheel;
      this.drawSwimming(ctx, sim, view, i, x, y, yard.thing(kind, size, look, variant, angle, spin, lies, false), yard.cast(kind, size, look, variant, angle, lies), solid * shown);
      ctx.globalAlpha = solid;
      return;
    }
    const flying = z > 0.05 || state === LIE.held;
    const rolls = flying || p.vx[i] * p.vx[i] + p.vy[i] * p.vy[i] > 0.3;
    const flat = (LIES_FLAT[kind] === 1 && !flying) || (kind === THING.wheel && !rolls);
    ctx.globalAlpha = solid * shown * (flying ? Math.max(0.35, 1 - z * 0.06) : 1);
    atlas.draw(ctx, view, yard.cast(kind, size, look, variant, angle, flat), x, y);
    ctx.globalAlpha = solid * shown;
    const id = yard.thing(kind, size, look, variant, angle, spin, flat, false);
    if (state === LIE.air) this.drawStreak(ctx, view, p.vx[i], p.vy[i], p.vz[i], id, x, y - z);
    ctx.globalAlpha = solid * shown;
    atlas.draw(ctx, view, id, x, y - z);
    if (!rolls && p.burning[i] === 0) this.drawSnow(ctx, sim, view, i, x, y, variant, flat, solid * shown);
    if (p.burning[i] > 0) this.drawFire(ctx, view, i, x, y - z, angle, p.radius[i], kind === THING.log);
    ctx.globalAlpha = solid;
  }

  /** What is fast enough leaves pictures of itself behind. */
  private drawStreak(ctx: CanvasRenderingContext2D, view: FrameView, vx: number, vy: number, vz: number, id: number, x: number, y: number): void {
    if (vx * vx + vy * vy + vz * vz < HAND.streak * HAND.streak || view.reduceMotion) return;
    const solid = ctx.globalAlpha;
    for (let k = 3; k > 0; k--) {
      ctx.globalAlpha = solid * (0.34 - k * 0.08);
      sprites().atlas.draw(ctx, view, id, x - vx * k * 0.02, y - (vy - vz) * k * 0.02);
    }
    ctx.globalAlpha = solid;
  }

  /** Snow settles on what lies still, and melts from it, in step with the ground around it. */
  private drawSnow(ctx: CanvasRenderingContext2D, sim: Sim, view: FrameView, i: number, x: number, y: number, variant: number, flat: boolean, alpha: number): void {
    const p = sim.things.pool;
    if (p.kind[i] === THING.floe) return;
    const seen = this.foliage.cover(sim.world, p.tile[i], i);
    const share = underOf(seen) !== 0 ? 1 : overOf(seen) !== 0 ? shareOf(seen) : 0;
    if (share <= 0) return;
    ctx.globalAlpha = alpha * share;
    sprites().atlas.draw(ctx, view, sprites().yard.thing(p.kind[i], p.size[i], p.look[i], variant, p.angle[i], p.spin[i], flat, true), x, y);
  }

  private drawFire(ctx: CanvasRenderingContext2D, view: FrameView, i: number, x: number, y: number, angle: number, reach: number, long: boolean): void {
    if (!long) return drawFlameAt(ctx, view, x, y + 0.3, i * 3);
    for (let k = -1; k <= 1; k += 2) drawFlameAt(ctx, view, x + Math.cos(angle) * reach * 0.8 * k, y + 0.3 + Math.sin(angle) * reach * 0.6 * k, i * 3 + k);
  }

  /** Half under water, up and down with the waves; or on its way to the bottom. */
  private drawSwimming(ctx: CanvasRenderingContext2D, sim: Sim, view: FrameView, i: number, x: number, y: number, id: number, shade: number, alpha: number): void {
    const p = sim.things.pool;
    const { atlas } = sprites();
    let depth = Math.round(DRAFT[p.kind[i]] * p.size[i]);
    ctx.globalAlpha = alpha;
    if (p.state[i] === LIE.sink) {
      const gone = Math.min(1, (p.quiet[i] + view.alpha) / SINKS);
      depth += Math.round(gone * atlas.h[id]);
      ctx.globalAlpha = alpha * (1 - gone * 0.6);
    } else if (!view.reduceMotion && Math.sin(view.time * 2.1 + i * 1.9) > 0.35) depth += 1;
    const shown = ctx.globalAlpha;
    ctx.globalAlpha = shown * 0.7;
    atlas.draw(ctx, view, shade, x, y + 1 / NP_NEAR);
    ctx.globalAlpha = shown;
    atlas.drawSunk(ctx, view, id, x, y + depth / NP_NEAR / 2, depth);
    if (p.burning[i] > 0) this.drawFire(ctx, view, i, x, y, p.angle[i], p.radius[i], p.kind[i] === THING.log);
  }
}
