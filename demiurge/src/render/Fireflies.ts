import { BIOME, FIREFLIES, NP_NEAR, STAGE } from '../engine/config';
import type { Rng } from '../engine/Rng';
import type { Sim } from '../engine/Sim';
import type { DayClock } from './DayClock';
import type { Fx } from './Fx';
import { mixHex, ramp } from './Palette';
import type { FrameView, RenderLayer } from './Renderer';
import type { Terrain } from './Terrain';

const HALO = ramp('grassland').hex[4];
const SPARK = mixHex(ramp('gold').hex[4], HALO, 0.55);
/** Half a view of 80 × 50 tiles: closer cameras try fewer places. */
const WIDE = 4000;
/** From this darkness on they come out. */
const DARK = 0.6;
/** Meadows, and the glades of the woods. */
const GREEN: ReadonlySet<number> = new Set([BIOME.grassland, BIOME.savanna, BIOME.forest, BIOME.jungle]);
/** Steps of their light. */
const STEPS = 4;

/** Fireflies over warm meadows, glades and swamps: they come with the night and are gone with the dawn. */
export class Fireflies implements RenderLayer {
  readonly id = 'fireflies';
  count = 0;
  private sim: Sim | null = null;
  private readonly x = new Float32Array(FIREFLIES.count);
  private readonly y = new Float32Array(FIREFLIES.count);
  private readonly left = new Float32Array(FIREFLIES.count);
  private readonly seed = new Float32Array(FIREFLIES.count);

  constructor(
    private readonly day: DayClock,
    private readonly fx: Fx,
    private readonly terrain: Terrain,
    private readonly rng: Rng,
  ) {}

  begin(sim: Sim | null): void {
    this.sim = sim;
    this.count = 0;
  }

  draw(ctx: CanvasRenderingContext2D, view: FrameView): void {
    const { sim } = this;
    if (!sim) return;
    this.update(sim, view, this.fx.dt);
    if (this.count > 0) this.show(ctx, view, this.terrain.nearAlpha);
  }

  private update(sim: Sim, view: FrameView, dt: number): void {
    const { rng, day } = this;
    const out = day.night > DARK && view.zoom >= FIREFLIES.zoom;
    if (out && dt > 0) {
      const tiles = (view.x1 - view.x0) * (view.y1 - view.y0);
      const tries = FIREFLIES.tries * dt * Math.min(1, tiles / WIDE);
      const most = FIREFLIES.count * this.fx.decoration * Math.min(1, tiles / WIDE + 0.2);
      for (let n = tries; n > 0 && this.count < most; n--) if (n >= 1 || rng.float() < n) this.hatch(sim, view);
    }
    for (let i = this.count - 1; i >= 0; i--) {
      this.left[i] -= out ? dt : dt * 5;
      const gone = this.x[i] < view.x0 - 2 || this.x[i] > view.x1 + 2 || this.y[i] < view.y0 - 2 || this.y[i] > view.y1 + 2;
      if (this.left[i] <= 0 || gone) {
        this.remove(i);
        continue;
      }
      const t = view.time + this.seed[i];
      const a = Math.sin(t * 0.55) * 2.6 + Math.sin(t * 1.27 + this.seed[i]) * 1.9 + this.seed[i];
      this.x[i] += Math.cos(a) * FIREFLIES.speed * dt;
      this.y[i] += Math.sin(a) * FIREFLIES.speed * 0.6 * dt;
    }
  }

  private hatch({ world, seasons }: Sim, view: FrameView): void {
    const { rng } = this;
    const x = rng.range(view.x0, view.x1);
    const y = rng.range(view.y0, view.y1);
    const i = world.at(x, y);
    if (i < 0 || world.temperature[i] + seasons.swing < FIREFLIES.warmth || world.water[i] !== 0 || world.building[i] !== 0) return;
    if (world.biome[i] !== BIOME.swamp && (!GREEN.has(world.biome[i]) || world.grass[i] < FIREFLIES.grass || world.treeStage[i] !== STAGE.none)) return;
    const k = this.count++;
    this.x[k] = x;
    this.y[k] = y;
    this.left[k] = rng.range(FIREFLIES.life[0], FIREFLIES.life[1]);
    this.seed[k] = rng.range(0, 100);
  }

  private remove(i: number): void {
    const last = --this.count;
    this.x[i] = this.x[last];
    this.y[i] = this.y[last];
    this.left[i] = this.left[last];
    this.seed[i] = this.seed[last];
  }

  private show(ctx: CanvasRenderingContext2D, view: FrameView, solid: number): void {
    const p = Math.max(1, Math.round(view.ppt / NP_NEAR));
    const [low, high] = FIREFLIES.height;
    const [quick, slow] = FIREFLIES.pulse;
    for (let i = 0; i < this.count; i++) {
      const seed = this.seed[i];
      const beat = (view.time / (quick + (slow - quick) * (seed % 1)) + seed) % 1;
      // They glow for a moment, then nobody knows where they are.
      const light = beat < FIREFLIES.lit ? Math.round(Math.sin((beat / FIREFLIES.lit) * Math.PI) * STEPS) / STEPS : 0;
      const alpha = light * solid * Math.min(1, this.left[i]);
      if (alpha <= 0) continue;
      const z = low + (high - low) * (0.5 + 0.5 * Math.sin(view.time * 0.8 + seed * 3));
      const left = Math.round(view.ox + Math.floor(this.x[i] * NP_NEAR) * (view.ppt / NP_NEAR));
      const top = Math.round(view.oy + Math.floor((this.y[i] - z) * NP_NEAR) * (view.ppt / NP_NEAR));
      ctx.fillStyle = HALO;
      ctx.globalAlpha = alpha * 0.16;
      ctx.fillRect(left - p * 2, top - p, p * 5, p * 3);
      ctx.fillRect(left - p, top - p * 2, p * 3, p * 5);
      ctx.globalAlpha = alpha * 0.4;
      ctx.fillRect(left - p, top, p * 3, p);
      ctx.fillRect(left, top - p, p, p * 3);
      ctx.fillStyle = SPARK;
      ctx.globalAlpha = alpha;
      ctx.fillRect(left, top, p, p);
    }
    ctx.globalAlpha = 1;
  }
}
