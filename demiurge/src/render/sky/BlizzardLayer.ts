import { DOWNPOUR, WEATHER, WHITEOUT } from '../../engine/config';
import { hash01, Rng } from '../../engine/Rng';
import type { Sim } from '../../engine/Sim';
import { smooth } from '../../sim/Fronts';
import type { Fx } from '../Fx';
import { SNOW } from '../Palette';
import type { FrameView, RenderLayer } from '../Renderer';
import { nativePixel } from '../Water';
import { newCanvas } from './pictures';
import { bake, type Plate, scroll } from './RainTiles';

const { cell: WIDE } = WEATHER;
const { tile: SIDE, turns: TURNS } = WHITEOUT;
const { tile: TILE, cell: CELL, levels: LEVELS } = DOWNPOUR;
const WHITE = SNOW.pixels[3] & 0xffffff;

/** Soft blots that repeat on all sides: where a gust carries more snow, and where it lets one see a little. */
function gusts(): HTMLCanvasElement {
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
      out[y * SIDE + x] = ((Math.round(WHITEOUT.veil * (WHITEOUT.lull + (1 - WHITEOUT.lull) * thick) * 255) << 24) | WHITE) >>> 0;
    }
  }
  ctx.putImageData(image, 0, 0);
  return ctx.canvas;
}

const plates = new Map<number, Plate>();

/** Streaks of snow that the wind carries past, for one of the directions. */
function streaks(layer: number, turn: number): Plate {
  const key = layer * TURNS + turn;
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
      put(Math.round(x + k * cos), Math.round(y + k * sin), (((SNOW.pixels[4] & 0xffffff) | (Math.round(strength * 255) << 24)) >>> 0));
    }
  });
  plates.set(key, plate);
  return plate;
}

/** A blizzard seen from inside: white gusts that swallow the land, and snow that flies past sideways. */
export class BlizzardLayer implements RenderLayer {
  readonly id = 'blizzard';
  private sim: Sim | null = null;
  private pattern: CanvasPattern | null = null;
  /** How hard it snows below blizzards, one pixel per cell of the weather. */
  private readonly mask = newCanvas(1, 1);
  private readonly mist = newCanvas(1, 1);
  private image = new ImageData(1, 1);
  private pixels = new Uint32Array(0);
  private painted = -1;
  private any = false;
  private levels = new Uint8Array(0);
  /** How far the gusts and the streaks have been blown, in tiles and in seconds. */
  private x = 0;
  private y = 0;
  private time = 0;

  constructor(private readonly fx: Fx) {}

  begin(sim: Sim | null): void {
    this.sim = sim;
    this.painted = -1;
    this.any = false;
    if (!sim) return;
    const { cols, rows } = sim.weather;
    this.mask.canvas.width = cols;
    this.mask.canvas.height = rows;
    this.image = new ImageData(cols, rows);
    this.pixels = new Uint32Array(this.image.data.buffer);
  }

  draw(ctx: CanvasRenderingContext2D, view: FrameView): void {
    const { sim, fx } = this;
    if (!sim || (sim.blizzards.list.length === 0 && !this.any)) return;
    if (sim.weather.at !== this.painted) this.measure(sim);
    const shown = smooth((view.zoom - DOWNPOUR.from) / (DOWNPOUR.full - DOWNPOUR.from));
    if (!this.any || shown <= 0) return;
    const pace = fx.dt * (view.reduceMotion ? WHITEOUT.calm : 1);
    const { weather } = sim;
    const speed = Math.max(0.01, Math.hypot(weather.vx, weather.vy));
    const [cos, sin] = [weather.vx / speed, weather.vy / speed];
    this.time += pace;
    this.x += cos * WHITEOUT.drift * pace;
    this.y += sin * WHITEOUT.drift * pace;
    this.veil(ctx, view, shown);
    this.drive(ctx, view, sim, cos, sin + WHITEOUT.falls, shown * (view.reduceMotion ? DOWNPOUR.calm : 1));
    ctx.globalAlpha = 1;
  }

  private measure(sim: Sim): void {
    const { blizzards, weather } = sim;
    const { pixels } = this;
    this.painted = weather.at;
    this.any = false;
    for (let cy = 0, c = 0; cy < weather.rows; cy++) {
      for (let cx = 0; cx < weather.cols; cx++, c++) {
        const force = weather.rain[c] <= WHITEOUT.from ? 0 : blizzards.at(sim, (cx + 0.5) * WIDE, (cy + 0.5) * WIDE);
        if (force > 0) this.any = true;
        pixels[c] = (Math.round(smooth(force * 1.5) * 255) << 24) >>> 0;
      }
    }
    this.mask.putImageData(this.image, 0, 0);
  }

  /** Put together with one pixel per tile, then laid over the view once. */
  private veil(ctx: CanvasRenderingContext2D, view: FrameView, shown: number): void {
    const { mist, mask } = this;
    const left = view.x0 - 1;
    const top = view.y0 - 1;
    const w = view.x1 - view.x0 + 2;
    const h = view.y1 - view.y0 + 2;
    if (mist.canvas.width < w || mist.canvas.height < h) {
      mist.canvas.width = Math.max(mist.canvas.width, w);
      mist.canvas.height = Math.max(mist.canvas.height, h);
    }
    mist.globalCompositeOperation = 'copy';
    mist.imageSmoothingEnabled = true;
    // The mask first; then only where it is do the gusts show.
    mist.drawImage(mask.canvas, -left, -top, mask.canvas.width * WIDE, mask.canvas.height * WIDE);
    mist.globalCompositeOperation = 'source-in';
    const x0 = ((((this.x - left) % SIDE) + SIDE) % SIDE) - SIDE;
    const y0 = ((((this.y - top) % SIDE) + SIDE) % SIDE) - SIDE;
    mist.setTransform(1, 0, 0, 1, x0, y0);
    this.pattern ??= mist.createPattern(gusts(), 'repeat');
    mist.fillStyle = this.pattern ?? '#ffffff';
    mist.fillRect(-x0, -y0, w, h);
    mist.setTransform(1, 0, 0, 1, 0, 0);
    mist.globalCompositeOperation = 'source-over';
    const sx = Math.round(view.ox + view.x0 * view.ppt);
    const sy = Math.round(view.oy + view.y0 * view.ppt);
    const { imageSmoothingEnabled } = ctx;
    ctx.imageSmoothingEnabled = true;
    ctx.globalAlpha = shown;
    ctx.drawImage(mist.canvas, 1, 1, w - 2, h - 2, sx, sy, Math.round(view.ox + view.x1 * view.ppt) - sx, Math.round(view.oy + view.y1 * view.ppt) - sy);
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
        const force = sim.blizzards.at(sim, (x0 + cx + 0.5) * tiles, (y0 + cy + 0.5) * tiles);
        this.levels[c] = force <= WHITEOUT.from ? 0 : Math.ceil(force * (LEVELS - 0.01));
        if (this.levels[c] > 0) any = true;
      }
    }
    if (!any) return;
    const turn = ((Math.round((Math.atan2(dy, dx) / (Math.PI * 2)) * TURNS) % TURNS) + TURNS) % TURNS;
    const angle = (turn / TURNS) * Math.PI * 2;
    for (let layer = 0; layer < WHITEOUT.streaks.length; layer++) {
      const far = this.time * WHITEOUT.streaks[layer].speed;
      ctx.globalAlpha = alpha;
      scroll(ctx, view, streaks(layer, turn), this.levels, p, x0, y0, cols, rows, Math.cos(angle) * far, Math.sin(angle) * far);
    }
  }
}
