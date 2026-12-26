import { LAVA, NP_MID, NP_NEAR, UPHEAVAL_LOOK as LOOK } from '../engine/config';
import { hash01, hash2 } from '../engine/Rng';
import type { Sim } from '../engine/Sim';
import { MOOD_OF_FIRE } from '../sim/Volcanoes';
import { CRATER_REACH, CRATER_STEPS, paintCrater } from './CraterPaint';
import type { Fx } from './Fx';
import type { LightSource } from './Glow';
import { paintLava, warmLava } from './LavaPaint';
import { TYPE } from './Particles';
import type { FrameView, RenderLayer } from './Renderer';
import type { Terrain } from './Terrain';

/** Tiles along the side of one picture. */
const SIDE = 16;
/** Pictures that nobody has seen for so many milliseconds are used for something else. */
const STALE = 1500;

interface Picture {
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  /** Step of the animation it shows, and when it was last on screen. */
  step: number;
  seen: number;
}

/** Pictures in one resolution. */
class Sheet {
  private readonly pictures = new Map<number, Picture>();
  private readonly data: ImageData;
  private readonly pixels: Uint32Array;

  constructor(readonly n: number) {
    this.data = new ImageData(SIDE * n, SIDE * n);
    this.pixels = new Uint32Array(this.data.data.buffer);
  }

  clear(): void {
    this.pictures.clear();
  }

  draw(ctx: CanvasRenderingContext2D, view: FrameView, { world, lava }: Sim, cells: readonly number[], cols: number, time: number, alpha: number): void {
    const now = view.time * 1000;
    const thick = (i: number): number => lava.amountAt(i);
    ctx.globalAlpha = alpha;
    for (const cell of cells) {
      const x = (cell % cols) * SIDE;
      const y = ((cell / cols) | 0) * SIDE;
      if (x > view.x1 || y > view.y1 || x + SIDE < view.x0 || y + SIDE < view.y0) continue;
      // Every picture moves on in its own frame, so that they share the work.
      const step = Math.floor(time * LOOK.lavaFps + hash01(cell, 3, 1381));
      const picture = this.picture(cell, now);
      picture.seen = now;
      if (picture.step !== step) {
        picture.step = step;
        paintLava(this.pixels, this.n, SIDE, x, y, world, thick, step / LOOK.lavaFps);
        picture.ctx.putImageData(this.data, 0, 0);
      }
      const left = Math.round(view.ox + x * view.ppt);
      const top = Math.round(view.oy + y * view.ppt);
      ctx.drawImage(picture.canvas, left, top, Math.round(view.ox + (x + SIDE) * view.ppt) - left, Math.round(view.oy + (y + SIDE) * view.ppt) - top);
    }
    ctx.globalAlpha = 1;
  }

  private picture(cell: number, now: number): Picture {
    const ready = this.pictures.get(cell);
    if (ready) return ready;
    for (const [key, old] of this.pictures) {
      if (now - old.seen < STALE) continue;
      this.pictures.delete(key);
      old.step = NaN;
      this.pictures.set(cell, old);
      return old;
    }
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIDE * this.n;
    const picture = { canvas, ctx: canvas.getContext('2d') as CanvasRenderingContext2D, step: NaN, seen: now };
    this.pictures.set(cell, picture);
    return picture;
  }
}

/** Lava on the ground: a moving picture in the pixels of each tier, its light, its embers and its smoke. */
export class LavaLayer implements RenderLayer, LightSource {
  readonly id = 'lava';
  private sim: Sim | null = null;
  private time = 0;
  private readonly sheets = [new Sheet(1), new Sheet(NP_MID), new Sheet(NP_NEAR)] as const;
  /** Squares with lava in them, or right beside it. */
  private readonly cells: number[] = [];
  private marks = new Uint8Array(0);
  private cols = 1;
  private version = -1;
  /** Lights: x, y and strength of each. */
  private readonly lights: number[] = [];
  private owed = 0;
  private readonly craters = new Map<number, HTMLCanvasElement>();

  constructor(
    private readonly fx: Fx,
    private readonly terrain: Terrain,
  ) {}

  begin(sim: Sim | null): void {
    this.sim = sim;
    this.version = -1;
    this.cells.length = this.lights.length = 0;
    this.craters.clear();
    for (const sheet of this.sheets) sheet.clear();
    if (!sim) return;
    warmLava();
    this.cols = Math.ceil(sim.world.w / SIDE);
    this.marks = new Uint8Array(this.cols * Math.ceil(sim.world.h / SIDE));
  }

  draw(ctx: CanvasRenderingContext2D, view: FrameView): void {
    const { sim, terrain, cells, cols } = this;
    if (!sim) return;
    this.time += (view.dtMs / 1000) * (view.reduceMotion ? 0.3 : 1);
    if (sim.volcanoes.list.length > 0) this.drawCraters(ctx, view, sim);
    if (this.version !== sim.lava.version) this.survey(sim);
    if (cells.length === 0) return;
    const { nearAlpha, midAlpha } = terrain;
    const [far, mid, near] = this.sheets;
    if (nearAlpha < 1) {
      if (midAlpha < 1) far.draw(ctx, view, sim, cells, cols, this.time, 1);
      if (midAlpha > 0) mid.draw(ctx, view, sim, cells, cols, this.time, midAlpha);
    }
    if (nearAlpha > 0) near.draw(ctx, view, sim, cells, cols, this.time, nearAlpha);
    this.drawLights(ctx, view);
    if (this.fx.dt > 0 && sim.lava.tiles.length > 0) this.feed(sim, view);
  }

  /** The mouths of the volcanoes, with as much fire in them as the volcano has in it. */
  private drawCraters(ctx: CanvasRenderingContext2D, view: FrameView, sim: Sim): void {
    for (const v of sim.volcanoes.list) {
      if (v.mood === MOOD_OF_FIRE.rising) continue;
      const r = v.crater * CRATER_REACH;
      if (v.x + r < view.x0 || v.y + r < view.y0 || v.x - r > view.x1 || v.y - r > view.y1) continue;
      const glow = v.mood === MOOD_OF_FIRE.erupting ? CRATER_STEPS - 1 : Math.ceil(sim.volcanoes.smokeOf(sim, v) * (CRATER_STEPS - 1.6));
      const key = v.id * CRATER_STEPS + glow;
      let picture = this.craters.get(key);
      if (!picture) this.craters.set(key, (picture = paintCrater(v.crater, v.id, glow)));
      const side = Math.round((picture.width / NP_NEAR) * view.ppt);
      ctx.globalAlpha = v.eruptions > 1 ? 1 : Math.min(1, (sim.tick - v.since) / 16 + (v.mood === MOOD_OF_FIRE.erupting ? 0 : 1));
      ctx.drawImage(picture, Math.round(view.ox + v.x * view.ppt - side / 2), Math.round(view.oy + v.y * view.ppt - side / 2), side, side);
    }
    ctx.globalAlpha = 1;
  }

  /** Where there is lava, and where it shines. */
  private survey(sim: Sim): void {
    const { cells, marks, cols, lights } = this;
    const { world, lava } = sim;
    const { w, h } = world;
    this.version = lava.version;
    for (const cell of cells) marks[cell] = 0;
    cells.length = lights.length = 0;
    const mark = (x: number, y: number): void => {
      if (x < 0 || y < 0 || x >= w || y >= h) return;
      const cell = ((y / SIDE) | 0) * cols + ((x / SIDE) | 0);
      if (marks[cell] !== 0) return;
      marks[cell] = 1;
      cells.push(cell);
    };
    const every = Math.max(1, Math.ceil(lava.tiles.length / (LOOK.lightCell * LOOK.lightCell) / LOOK.lights));
    for (const i of lava.tiles) {
      const x = i % w;
      const y = (i / w) | 0;
      // Its rounded edge reaches a little beyond the tile.
      mark(x - 1, y - 1);
      mark(x + 1, y + 1);
      mark(x - 1, y + 1);
      mark(x + 1, y - 1);
      const heat = world.lava[i] / 255;
      if (heat > LAVA.crust && x % LOOK.lightCell === 0 && y % LOOK.lightCell === 0 && hash2(x, y, 1399) % every === 0) lights.push(x + 0.5, y + 0.5, heat * (1 + (every - 1) * 0.3));
    }
    // What has set waits for the land to follow, and is seen until then.
    for (const i of lava.setting) {
      const x = i % w;
      const y = (i / w) | 0;
      mark(x - 1, y - 1);
      mark(x + 1, y + 1);
    }
  }

  /** Its glow is a part of its picture; here it turns the night around it into day. */
  shine(ctx: CanvasRenderingContext2D, view: FrameView): void {
    if (this.fx.glow.falls) this.drawLights(ctx, view);
  }

  /** Warm light on everything around, breathing slowly. */
  private drawLights(ctx: CanvasRenderingContext2D, view: FrameView): void {
    const { lights, fx } = this;
    if (lights.length === 0) return;
    const radius = Math.max(LOOK.lightRadius, 10 / view.zoom);
    fx.glow.open(ctx);
    for (let k = 0; k < lights.length; k += 3) {
      const [x, y] = [lights[k], lights[k + 1]];
      const breath = 0.84 + 0.16 * Math.sin(this.time * 2.6 + hash01(x | 0, y | 0, 1409) * 40);
      fx.glow.draw(ctx, view, 'lava', x, y, radius, LOOK.lightAlpha * lights[k + 2] * breath);
    }
    fx.glow.close(ctx);
  }

  /** Embers and haze over the hot ground; a wide field shares what a small one gets. */
  private feed({ world, lava }: Sim, view: FrameView): void {
    const { fx } = this;
    const { tiles } = lava;
    this.owed += Math.min(LOOK.mostSparks, tiles.length * (LOOK.embers + LOOK.smoke)) * fx.dt * fx.particles.density;
    for (; this.owed >= 1; this.owed--) {
      const i = tiles[Math.floor(fx.random() * tiles.length)];
      const heat = world.lava[i] / 255;
      const x = (i % world.w) + fx.random();
      const y = ((i / world.w) | 0) + fx.random();
      if (heat < LAVA.crust || x < view.x0 - 1 || y < view.y0 - 1 || x > view.x1 + 1 || y > view.y1 + 3) continue;
      if (fx.random() * (LOOK.embers + LOOK.smoke) < LOOK.embers) fx.particles.spawn(TYPE.ember, x, y, 0.1, 0, 0, 0.6 + fx.random() * 1.6);
      else fx.particles.spawn(TYPE.smoke, x, y, 0.3, 0, 0, 0.8 + fx.random() * 1.2);
    }
  }
}
