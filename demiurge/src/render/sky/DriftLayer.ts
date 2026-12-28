import { DOWNPOUR, PRESSURE, WEATHER, WHITEOUT } from '../../engine/config';
import { hash01, Rng } from '../../engine/Rng';
import type { Sim } from '../../engine/Sim';
import { smooth } from '../../sim/Fronts';
import type { Fx } from '../Fx';
import type { Ramp } from '../Palette';
import { ramp, SNOW } from '../Palette';
import type { FrameView, RenderLayer } from '../Renderer';
import { nativePixel } from '../Water';
import { type Extent, extentIn } from './extent';
import { newCanvas } from './pictures';
import { bake, type Plate, scroll } from './RainTiles';

const { tile: SIDE, turns: TURNS } = WHITEOUT;
const { tile: TILE, cell: CELL, levels: LEVELS } = DOWNPOUR;

/** What the wind drives past: where, how thick, and in which colors. */
interface Drift {
  readonly id: string;
  /** Side of its cells in tiles. */
  readonly cell: number;
  /** Colors of the veil and of the streaks; -1 = nothing in it flies past. */
  readonly veil: number;
  readonly streak: number;
  /** How much of the veil is left when there is less of it than of snow. */
  readonly depth: number;
  /** 0..1 below which there is nothing to see. */
  readonly from: number;
  /** Changes whenever there is something new to see; -1 = nothing at all. */
  stamp(s: Sim): number;
  size(s: Sim): [number, number];
  at(s: Sim, x: number, y: number): number;
}

const SNOWDRIFT: Drift = {
  id: 'blizzard', cell: WEATHER.cell, veil: SNOW.pixels[3], streak: SNOW.pixels[4], depth: 1, from: WHITEOUT.from,
  stamp: (s) => (s.blizzards.list.length === 0 ? -1 : s.weather.at),
  size: ({ weather }) => [weather.cols, weather.rows],
  at: (s, x, y) => s.blizzards.at(s, x, y),
};
const SAND: Ramp = ramp('desert');
const SANDDRIFT: Drift = {
  id: 'dust', cell: PRESSURE.cell, veil: SAND.pixels[2], streak: SAND.pixels[4], depth: 0.92, from: 0.05,
  stamp: ({ planet: { dust } }) => (dust.any ? dust.runs : -1),
  size: ({ planet: { pressure } }) => [pressure.cols, pressure.rows],
  at: ({ planet }, x, y) => planet.dust.at(x, y),
};

/** Soft blots that repeat on all sides: where a gust carries more snow, and where it lets one see a little. */
function gusts(color: number): HTMLCanvasElement {
  const ctx = newCanvas(SIDE, SIDE);
  const image = new ImageData(SIDE, SIDE);
  const out = new Uint32Array(image.data.buffer);
  const noise = (x: number, y: number, blots: number): number => {
    const u = (x / SIDE) * blots;
    const v = (y / SIDE) * blots;
    const [cx, cy] = [Math.floor(u), Math.floor(v)];
    const [su, sv] = [smooth(u - cx), smooth(v - cy)];
    const at = (dx: number, dy: number): number => hash01((cx + dx) % blots, (cy + dy) % blots, 6100 + blots);
    return (at(0, 0) * (1 - su) + at(1, 0) * su) * (1 - sv) + (at(0, 1) * (1 - su) + at(1, 1) * su) * sv;
  };
  const [coarse, fine] = WHITEOUT.blots;
  for (let y = 0; y < SIDE; y++) {
    for (let x = 0; x < SIDE; x++) {
      const thick = smooth((noise(x, y, coarse) * 0.65 + noise(x, y, fine) * 0.35 - 0.2) / 0.6);
      out[y * SIDE + x] = ((Math.round(WHITEOUT.veil * (WHITEOUT.lull + (1 - WHITEOUT.lull) * thick) * 255) << 24) | (color & 0xffffff)) >>> 0;
    }
  }
  ctx.putImageData(image, 0, 0);
  return ctx.canvas;
}

const plates = new Map<string, Plate>();

/** Streaks of snow that the wind carries past, for one of the directions. */
function streaks(color: number, layer: number, turn: number): Plate {
  const key = `${color}:${layer}:${turn}`;
  const ready = plates.get(key);
  if (ready) return ready;
  const { count, long, alpha } = WHITEOUT.streaks[layer];
  const angle = (turn / TURNS) * Math.PI * 2;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  const plate = bake(count, 9100 + layer, (rng: Rng, put) => {
    const x = rng.int(0, TILE - 1);
    const y = rng.int(0, TILE - 1);
    const length = rng.int(long[0], long[1]);
    for (let k = 0; k < length; k++) {
      const strength = alpha * (0.3 + (0.7 * (k + 1)) / length);
      put(Math.round(x + k * cos), Math.round(y + k * sin), (((color & 0xffffff) | (Math.round(strength * 255) << 24)) >>> 0));
    }
  });
  plates.set(key, plate);
  return plate;
}

const SMOG: Ramp = ramp('ash');
const SMOKEDRIFT: Drift = {
  id: 'smoke', cell: PRESSURE.cell, veil: SMOG.pixels[3], streak: -1, depth: 0.95, from: 0.04,
  stamp: ({ planet: { smoke } }) => (smoke.any ? smoke.runs : -1),
  size: ({ planet: { pressure } }) => [pressure.cols, pressure.rows],
  at: ({ planet }, x, y) => planet.smoke.at(x, y),
};

/** A storm seen from inside: gusts that swallow the land, and snow or sand that flies past sideways. */
class DriftLayer implements RenderLayer {
  readonly id: string;
  private sim: Sim | null = null;
  private pattern: CanvasPattern | null = null;
  /** How hard it snows below blizzards, one pixel per cell of the weather. */
  private readonly mask = newCanvas(1, 1);
  private readonly mist = newCanvas(1, 1);
  private image = new ImageData(1, 1);
  private pixels = new Uint32Array(0);
  private readonly extent: Extent = { x0: 0, y0: 0, x1: 0, y1: 0 };
  private painted = -1;
  private any = false;
  private levels = new Uint8Array(0);
  /** How far the gusts and the streaks have been blown, in tiles and in seconds. */
  private x = 0;
  private y = 0;
  private time = 0;

  constructor(private readonly fx: Fx, private readonly of: Drift) {
    this.id = of.id;
  }

  begin(sim: Sim | null): void {
    this.sim = sim;
    this.painted = -1;
    this.any = false;
    if (!sim) return;
    const [cols, rows] = this.of.size(sim);
    this.mask.canvas.width = cols;
    this.mask.canvas.height = rows;
    this.image = new ImageData(cols, rows);
    this.pixels = new Uint32Array(this.image.data.buffer);
  }

  draw(ctx: CanvasRenderingContext2D, view: FrameView): void {
    const { sim, fx } = this;
    if (!sim) return;
    const stamp = this.of.stamp(sim);
    if (stamp < 0 && !this.any) return;
    if (stamp !== this.painted) this.measure(sim, stamp);
    const shown = smooth((view.zoom - DOWNPOUR.from) / (DOWNPOUR.full - DOWNPOUR.from));
    if (!this.any || shown <= 0 || !extentIn(this.pixels, this.mask.canvas.width, this.mask.canvas.height, this.of.cell, view, this.extent)) return;
    const pace = fx.dt * (view.reduceMotion ? WHITEOUT.calm : 1);
    const { weather } = sim;
    const speed = Math.max(0.01, Math.hypot(weather.vx, weather.vy));
    const [cos, sin] = [weather.vx / speed, weather.vy / speed];
    this.time += pace;
    this.x += cos * WHITEOUT.drift * pace;
    this.y += sin * WHITEOUT.drift * pace;
    this.veil(ctx, view, shown);
    if (this.of.streak !== -1) this.drive(ctx, view, sim, cos, sin + WHITEOUT.falls, shown * (view.reduceMotion ? DOWNPOUR.calm : 1));
    ctx.globalAlpha = 1;
  }

  private measure(sim: Sim, stamp: number): void {
    const { pixels, of } = this;
    const { width, height } = this.mask.canvas;
    this.painted = stamp;
    this.any = false;
    for (let cy = 0, c = 0; cy < height; cy++) {
      for (let cx = 0; cx < width; cx++, c++) {
        const force = stamp < 0 ? 0 : of.at(sim, (cx + 0.5) * of.cell, (cy + 0.5) * of.cell);
        if (force > of.from) this.any = true;
        pixels[c] = force <= of.from ? 0 : (Math.round(smooth(force * 1.5) * of.depth * 255) << 24) >>> 0;
      }
    }
    this.mask.putImageData(this.image, 0, 0);
  }

  /** Put together with one pixel per tile, then laid over the view once. */
  private veil(ctx: CanvasRenderingContext2D, view: FrameView, shown: number): void {
    const { mist, mask, of, extent } = this;
    const [x0, y0] = [Math.max(view.x0, extent.x0 * of.cell), Math.max(view.y0, extent.y0 * of.cell)];
    const [x1, y1] = [Math.min(view.x1, extent.x1 * of.cell), Math.min(view.y1, extent.y1 * of.cell)];
    if (x1 <= x0 || y1 <= y0) return;
    const left = x0 - 1;
    const top = y0 - 1;
    const w = x1 - x0 + 2;
    const h = y1 - y0 + 2;
    if (mist.canvas.width < w || mist.canvas.height < h) {
      mist.canvas.width = Math.max(mist.canvas.width, w);
      mist.canvas.height = Math.max(mist.canvas.height, h);
    }
    mist.globalCompositeOperation = 'copy';
    mist.imageSmoothingEnabled = true;
    // The mask first; then only where it is do the gusts show.
    mist.drawImage(mask.canvas, -left, -top, mask.canvas.width * of.cell, mask.canvas.height * of.cell);
    mist.globalCompositeOperation = 'source-in';
    const ax = ((((this.x - left) % SIDE) + SIDE) % SIDE) - SIDE;
    const ay = ((((this.y - top) % SIDE) + SIDE) % SIDE) - SIDE;
    mist.setTransform(1, 0, 0, 1, ax, ay);
    this.pattern ??= mist.createPattern(gusts(of.veil), 'repeat');
    mist.fillStyle = this.pattern ?? '#ffffff';
    mist.fillRect(-ax, -ay, w, h);
    mist.setTransform(1, 0, 0, 1, 0, 0);
    mist.globalCompositeOperation = 'source-over';
    const sx = Math.round(view.ox + x0 * view.ppt);
    const sy = Math.round(view.oy + y0 * view.ppt);
    const { imageSmoothingEnabled } = ctx;
    ctx.imageSmoothingEnabled = true;
    ctx.globalAlpha = shown;
    ctx.drawImage(mist.canvas, 1, 1, w - 2, h - 2, sx, sy, Math.round(view.ox + x1 * view.ppt) - sx, Math.round(view.oy + y1 * view.ppt) - sy);
    ctx.imageSmoothingEnabled = imageSmoothingEnabled;
  }

  private drive(ctx: CanvasRenderingContext2D, view: FrameView, sim: Sim, dx: number, dy: number, alpha: number): void {
    const p = nativePixel(view);
    const tiles = (CELL * p) / view.ppt;
    const x0 = Math.floor(view.x0 / tiles);
    const y0 = Math.floor(view.y0 / tiles);
    const cols = Math.ceil(view.x1 / tiles) - x0;
    const rows = Math.ceil(view.y1 / tiles) - y0;
    if (this.levels.length < cols * rows) this.levels = new Uint8Array(cols * rows);
    let any = false;
    for (let cy = 0, c = 0; cy < rows; cy++) {
      for (let cx = 0; cx < cols; cx++, c++) {
        const force = this.of.at(sim, (x0 + cx + 0.5) * tiles, (y0 + cy + 0.5) * tiles);
        this.levels[c] = force <= this.of.from ? 0 : Math.ceil(force * (LEVELS - 0.01));
        if (this.levels[c] > 0) any = true;
      }
    }
    if (!any) return;
    const turn = ((Math.round((Math.atan2(dy, dx) / (Math.PI * 2)) * TURNS) % TURNS) + TURNS) % TURNS;
    const angle = (turn / TURNS) * Math.PI * 2;
    for (let layer = 0; layer < WHITEOUT.streaks.length; layer++) {
      const far = this.time * WHITEOUT.streaks[layer].speed;
      ctx.globalAlpha = alpha;
      scroll(ctx, view, streaks(this.of.streak, layer, turn), this.levels, p, x0, y0, cols, rows, Math.cos(angle) * far, Math.sin(angle) * far);
    }
  }
}

export const blizzardLayer = (fx: Fx): RenderLayer => new DriftLayer(fx, SNOWDRIFT);
export const smokeLayer = (fx: Fx): RenderLayer => new DriftLayer(fx, SMOKEDRIFT);
export const dustLayer = (fx: Fx): RenderLayer => new DriftLayer(fx, SANDDRIFT);
