import { NP_MID, NP_NEAR, QUAKE, TICKS_PER_YEAR, TIERS, UPHEAVAL_LOOK as LOOK } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { Fissures, type Fissure } from '../sim/Fissures';
import { Quakes } from '../sim/Quakes';
import { paintFissure, paintRubble, RUBBLE } from './FissurePaint';
import type { Fx } from './Fx';
import type { LightSource } from './Glow';
import { dots } from './MeteorLayer';
import { ramp } from './Palette';
import type { FrameView, RenderLayer } from './Renderer';

const DUST = ramp('bone').hex[4];
const DARK = ramp('soil').hex[0];

interface Picture {
  readonly canvas: HTMLCanvasElement;
  key: string;
  x: number;
  y: number;
}

/** What an earthquake does to the ground: cracks, rubble around the houses, and the wave itself. */
export class QuakeLayer implements RenderLayer, LightSource {
  readonly id = 'quakes';
  private sim: Sim | null = null;
  /** Cracks by number, in the pixels of the middle and of the near tier. */
  private readonly pictures = [new Map<number, Picture>(), new Map<number, Picture>()] as const;
  private rubble: HTMLCanvasElement[] = [];

  constructor(private readonly fx: Fx) {}

  begin(sim: Sim | null): void {
    this.sim = sim;
    for (const map of this.pictures) map.clear();
  }

  draw(ctx: CanvasRenderingContext2D, view: FrameView): void {
    const { sim } = this;
    if (!sim) return;
    const { fissures, rubble, list } = sim.quakes;
    if (fissures.list.length > 0) this.drawFissures(ctx, view, sim);
    if (rubble.length > 0 && view.zoom >= TIERS.mid) this.drawRubble(ctx, view, sim);
    if (list.length > 0) this.drawWaves(ctx, view, sim);
    ctx.globalAlpha = 1;
  }

  private drawFissures(ctx: CanvasRenderingContext2D, view: FrameView, sim: Sim): void {
    const { list } = sim.quakes.fissures;
    const near = view.zoom >= TIERS.near;
    const map = this.pictures[near ? 1 : 0];
    const n = near ? NP_NEAR : NP_MID;
    const tick = sim.tick + view.alpha;
    if (map.size > list.length * 2) for (const id of map.keys()) if (!list.some((f) => f.id === id)) map.delete(id);
    ctx.globalAlpha = 1;
    for (const f of list) {
      const reach = f.far[f.far.length - 1] - f.far[0] + 2;
      if (f.xs[0] + reach < view.x0 || f.ys[0] + reach < view.y0 || f.xs[0] - reach > view.x1 || f.ys[0] - reach > view.y1) continue;
      const picture = this.picture(map, f, n, tick);
      const { canvas, x, y } = picture;
      const left = Math.round(view.ox + x * view.ppt);
      const top = Math.round(view.oy + y * view.ppt);
      ctx.globalAlpha = Math.min(1, Fissures.gape(f, tick) * 5);
      ctx.drawImage(canvas, left, top, Math.round((canvas.width / n) * view.ppt), Math.round((canvas.height / n) * view.ppt));
    }
    this.drawLights(ctx, view);
  }

  /** A crack changes while it runs, while its fire goes out, and slowly over the years. */
  private picture(map: Map<number, Picture>, f: Fissure, n: number, tick: number): Picture {
    const last = f.far[f.far.length - 1] + 2;
    const front = Math.round(Math.min(last, Fissures.front(f, tick)) * 3) / 3;
    const gape = Math.ceil(Fissures.gape(f, tick) * 12) / 12;
    const glow = Math.ceil(Fissures.glow(f, tick) * 8) / 8;
    const key = `${front} ${gape} ${glow}`;
    const old = map.get(f.id);
    if (old?.key === key) return old;
    const canvas = old?.canvas ?? document.createElement('canvas');
    const picture: Picture = { canvas, key, ...paintFissure(canvas, f, n, front, gape, glow) };
    map.set(f.id, picture);
    return picture;
  }

  /** Its glow is a part of its picture; here it turns the night around it into day. */
  shine(ctx: CanvasRenderingContext2D, view: FrameView): void {
    if (this.fx.glow.falls) this.drawLights(ctx, view);
  }

  /** Fire in the deep shines out of a crack. */
  private drawLights(ctx: CanvasRenderingContext2D, view: FrameView): void {
    const { sim, fx } = this;
    if (!sim) return;
    const tick = sim.tick + view.alpha;
    fx.glow.open(ctx);
    for (const f of sim.quakes.fissures.list) {
      const glow = Fissures.glow(f, tick);
      if (glow <= 0) continue;
      const front = Fissures.front(f, tick);
      for (let k = 1; k < f.xs.length && f.far[k] <= front; k += 5) {
        const beat = view.reduceMotion ? 1 : 0.85 + 0.15 * Math.sin(view.time * 3 + k);
        fx.glow.draw(ctx, view, 'lava', f.xs[k], f.ys[k], 1 + f.wide[k] * 3, LOOK.deepAlpha * glow * beat * Math.min(1, f.wide[k] * 3));
      }
    }
    fx.glow.close(ctx);
  }

  private drawRubble(ctx: CanvasRenderingContext2D, view: FrameView, { quakes, tick }: Sim): void {
    if (this.rubble.length === 0) this.rubble = Array.from({ length: RUBBLE.variants }, (_, k) => paintRubble(k));
    const p = view.ppt / NP_NEAR;
    const [w, h] = [Math.round(RUBBLE.w * p), Math.round(RUBBLE.h * p)];
    for (const { x, y, wide, seed, born } of quakes.rubble) {
      if (x < view.x0 - 2 || y < view.y0 - 2 || x > view.x1 + 2 || y > view.y1 + 2) continue;
      const left = QUAKE.rubbleYears - (tick - born) / TICKS_PER_YEAR;
      ctx.globalAlpha = Math.max(0, Math.min(1, left));
      for (let k = 0; k < Math.min(3, wide); k++) {
        const roll = (seed >> (k * 4)) & 15;
        ctx.drawImage(this.rubble[(roll + k) % RUBBLE.variants], Math.round(view.ox + (x + (k - (Math.min(3, wide) - 1) / 2) * 0.9) * view.ppt - w / 2), Math.round(view.oy + (y + (roll & 3) * 0.08) * view.ppt - h / 2), w, h);
      }
    }
  }

  /** The front of the wave as rings on the ground. Who wants no shaking sees them more clearly. */
  private drawWaves(ctx: CanvasRenderingContext2D, view: FrameView, { quakes }: Sim): void {
    for (const quake of quakes.list) {
      for (const { at, share } of quake.waves) {
        const near = (quake.age + view.alpha - at) * quake.pace;
        if (near <= 0 || near > quake.reach) continue;
        const force = Math.min(1, Quakes.forceAt(quake, near) * 1.4 + 0.15) * Math.sqrt(share);
        for (let k = 0; k < 3; k++) {
          const r = near - k * 0.9;
          if (r <= 0.3) continue;
          ctx.globalAlpha = LOOK.ringAlpha * force * (1 - k * 0.3) * (view.reduceMotion ? 1.7 : 1);
          ctx.fillStyle = k === 1 ? DARK : DUST;
          dots(ctx, view, quake.x, quake.y, r, k === 0 ? 2 : 1);
        }
      }
    }
  }
}
