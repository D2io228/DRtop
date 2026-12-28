import { CLOUD, NP_NEAR, SKY_LOOK } from '../engine/config';
import { hash01 } from '../engine/Rng';
import type { Sim } from '../engine/Sim';
import type { Push } from '../physics/Push';
import { PUFF_SIZES, PUFF_VARIANTS } from './art/clouds';
import type { Fx } from './Fx';
import { TYPE } from './Particles';
import type { FrameView, RenderLayer } from './Renderer';
import { sprites } from './Sprites';

/** The cloud is wider than high. */
const FLAT = 0.42;
/** Raindrops per tile of ground and second, at most, and how fast they fall (tiles/s). */
const DROPS = 5;
const DROP_LIMIT = 900;
const FALL = 22;

/** Radii of the shadow, one upon the other. */
const SHADOW_STEPS = [1.08, 0.99, 0.89];

/** The rain cloud of the player: puffs that grow in, a shadow on the ground, slanting rain. */
export class CloudLayer implements RenderLayer {
  readonly id = 'cloud';
  private sim: Sim | null = null;
  private owed = 0;
  private readonly breath: Push = { x: 0, y: 0 };

  constructor(private readonly fx: Fx) {}

  begin(sim: Sim | null): void {
    this.sim = sim;
    this.owed = 0;
  }

  draw(ctx: CanvasRenderingContext2D, view: FrameView): void {
    const { sim } = this;
    if (!sim || sim.rain.cover === 0) return;
    const { x, y, radius, cover, falling } = sim.rain;
    if (falling > 0) this.rain(sim, view, falling);
    const { atlas, puffs } = this.pictures();
    // From far above the puffs would shrink to dots, so fewer and larger ones make the cloud.
    const scale = Math.max(1, NP_NEAR / view.zoom);
    const puff = (PUFF_SIZES[2] / NP_NEAR) * scale;
    const n = Math.min(90, Math.max(9, Math.round((radius * radius * FLAT * 5) / (puff * puff))));
    this.shadow(ctx, view, x, y, radius, cover);
    ctx.globalAlpha = 1;
    // From back to front, each puff bobbing in its own time.
    for (let k = 0; k < n; k++) {
      const depth = (k + 0.5) / n;
      const wide = Math.sqrt(1 - (depth * 2 - 1) ** 2);
      const sway = view.reduceMotion ? 0 : Math.sin(view.time * 0.9 + k * 1.7) * 0.12;
      const dx = (hash01(k, 3, 863) * 2 - 1) * wide * radius * 0.92;
      const dy = (depth * 2 - 1) * radius * FLAT;
      const grown = Math.min(1, Math.max(0, cover * 1.6 - hash01(k, 5, 863) * 0.6));
      if (grown <= 0) continue;
      const size = Math.min(PUFF_SIZES.length - 1, Math.floor(grown * (1.4 + hash01(k, 7, 863) * 1.6)));
      const id = puffs(size, k % PUFF_VARIANTS);
      const px = view.ox + (x + dx) * view.ppt;
      const py = view.oy + (y - CLOUD.height + dy + sway) * view.ppt;
      const s = (view.ppt / NP_NEAR) * scale;
      const w = Math.round(atlas.w[id] * s);
      const h = Math.round(atlas.h[id] * s);
      ctx.globalAlpha = 0.9;
      ctx.drawImage(atlas.pages[atlas.page[id]], atlas.sx[id], atlas.sy[id], atlas.w[id], atlas.h[id], Math.round(px - w / 2), Math.round(py - h / 2), w, h);
    }
    ctx.globalAlpha = 1;
  }

  private pictures() {
    const store = sprites();
    return { atlas: store.atlas, puffs: (size: number, variant: number): number => store.puff(size, variant) };
  }

  /** Rows of native pixels, so its edge is as jagged as everything else. It fades in steps, soft like the shadows of all clouds. */
  private shadow(ctx: CanvasRenderingContext2D, view: FrameView, x: number, y: number, radius: number, cover: number): void {
    ctx.fillStyle = SKY_LOOK.shadowColor;
    ctx.globalAlpha = (0.32 * cover) / SHADOW_STEPS.length;
    const p = Math.max(1, view.ppt / NP_NEAR);
    const cx = view.ox + (x + 0.5) * view.ppt;
    const cy = view.oy + (y + 0.3) * view.ppt;
    for (const step of SHADOW_STEPS) {
      const rows = Math.ceil((radius * step * 0.85 * view.ppt) / p);
      for (let row = -rows; row < rows; row++) {
        const half = Math.sqrt(Math.max(0, 1 - ((row + 0.5) / rows) ** 2)) * radius * step * view.ppt;
        const top = Math.round(cy + row * p);
        ctx.fillRect(Math.round(cx - half), top, Math.round(half * 2), Math.round(cy + (row + 1) * p) - top);
      }
    }
  }

  /** Drops start at the belly of the cloud and hit the ground inside its shadow. */
  private rain({ rain, air }: Sim, view: FrameView, falling: number): void {
    const { particles, dt } = this.fx;
    const { x, y, radius } = rain;
    const area = Math.PI * radius * radius;
    this.owed = Math.min(60, this.owed + Math.min(DROP_LIMIT, area * DROPS) * falling * particles.density * dt);
    const fallTime = CLOUD.height / FALL;
    const force = Math.max(0.01, air.at(x, y, this.breath));
    const slantX = (this.breath.x / force) * (2 + force * 7);
    const slantY = (this.breath.y / force) * (2 + force * 7);
    for (; this.owed >= 1; this.owed--) {
      const a = this.fx.random() * Math.PI * 2;
      const r = Math.sqrt(this.fx.random()) * radius;
      const px = x + Math.cos(a) * r;
      const py = y + Math.sin(a) * r;
      if (px < view.x0 - 2 || px > view.x1 + 2 || py < view.y0 - 2 || py > view.y1 + 8) continue;
      const late = this.fx.random();
      particles.spawn(TYPE.rain, px - slantX * fallTime * (1 - late), py - slantY * fallTime * (1 - late), CLOUD.height * (1 - late), slantX, slantY, -FALL);
    }
  }
}
