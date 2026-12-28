import { FAIR, SKY_LOOK, WEATHER } from '../../engine/config';
import type { Sim } from '../../engine/Sim';
import { hexToPixel } from '../Palette';
import type { FrameView, RenderLayer } from '../Renderer';
import type { Heavens } from './Heavens';
import { cloudPictures, newCanvas } from './pictures';

const { cell: CELL } = WEATHER;
/** Cells over which the darkness fades towards the edge of the map. */
const RIM = 4;
/** Pixels of the screen that share one of the shade: it is too soft for anybody to see them, and far less to paint. */
const GRAIN = 3.5;
const GLOOM = hexToPixel(SKY_LOOK.gloomColor) & 0xffffff;

/**
 * Shadows of clouds glide over the ground, and below a front the light turns cold and grey. All of
 * it is put together in one small picture, and laid over the view once.
 */
export class ShadeLayer implements RenderLayer {
  readonly id = 'shade';
  private sim: Sim | null = null;
  private readonly shade = newCanvas(1, 1);
  /** Darkness below the fronts, one pixel per cell of the weather. */
  private readonly gloom = newCanvas(1, 1);
  /** The same one run of the weather ago, and both on top of each other: the arms of a great storm swing around instead of jumping. */
  private readonly before = newCanvas(1, 1);
  private readonly between = newCanvas(1, 1);
  private image = new ImageData(1, 1);
  private pixels = new Uint32Array(0);
  private painted = -1;
  private any = false;

  constructor(private readonly heavens: Heavens) {}

  begin(sim: Sim | null): void {
    this.sim = sim;
    this.heavens.begin(sim);
    this.painted = -1;
    if (!sim) return;
    const { cols, rows } = sim.weather;
    for (const { canvas } of [this.gloom, this.before, this.between]) {
      canvas.width = cols;
      canvas.height = rows;
    }
    this.image = new ImageData(cols, rows);
    this.pixels = new Uint32Array(this.image.data.buffer);
  }

  draw(ctx: CanvasRenderingContext2D, view: FrameView): void {
    const { sim, heavens, shade } = this;
    if (!sim) return;
    heavens.update(view);
    if (sim.weather.at !== this.painted) this.darken(sim);
    const left = view.x0 - 1;
    const top = view.y0 - 1;
    const w = view.x1 - view.x0 + 2;
    const h = view.y1 - view.y0 + 2;
    if (w <= 2 || h <= 2) return;
    const perTile = Math.max(0.5, Math.round(view.ppt / GRAIN));
    const wide = Math.ceil(w * perTile);
    const high = Math.ceil(h * perTile);
    if (shade.canvas.width < wide || shade.canvas.height < high) {
      shade.canvas.width = Math.max(shade.canvas.width, wide);
      shade.canvas.height = Math.max(shade.canvas.height, high);
    }
    shade.setTransform(perTile, 0, 0, perTile, 0, 0);
    shade.clearRect(0, 0, w, h);
    shade.imageSmoothingEnabled = true;
    const drawn = this.clouds(left, top, w, h);
    if (this.any) {
      const light = heavens.lightAt((view.x0 + view.x1) / 2, (view.y0 + view.y1) / 2, view.reduceMotion);
      shade.globalAlpha = (1 - light * SKY_LOOK.flicker) * (0.5 + heavens.sunshine / 2);
      shade.drawImage((sim.cyclones.list.length > 0 ? this.swing() : this.gloom).canvas, heavens.dx - left, heavens.dy - top, sim.weather.cols * CELL, sim.weather.rows * CELL);
      shade.globalAlpha = 1;
    } else if (!drawn) return;
    // Only the world lies in the shade, not what is around it.
    const x0 = Math.round(view.ox + view.x0 * view.ppt);
    const y0 = Math.round(view.oy + view.y0 * view.ppt);
    const [sx, sy, sw, sh] = [(view.x0 - left) * perTile, (view.y0 - top) * perTile, (view.x1 - view.x0) * perTile, (view.y1 - view.y0) * perTile];
    ctx.drawImage(shade.canvas, sx, sy, sw, sh, x0, y0, Math.round(view.ox + view.x1 * view.ppt) - x0, Math.round(view.oy + view.y1 * view.ppt) - y0);
  }

  private swing(): CanvasRenderingContext2D {
    const { between, before, gloom, heavens } = this;
    const now = Math.min(1, heavens.late / WEATHER.every);
    // Both have gone along with the wind since they were drawn.
    const back = WEATHER.every / Math.max(1, heavens.late) / CELL;
    between.globalCompositeOperation = 'copy';
    between.globalAlpha = 1 - now;
    between.drawImage(before.canvas, heavens.dx * back, heavens.dy * back);
    between.globalCompositeOperation = 'lighter';
    between.globalAlpha = now;
    between.drawImage(gloom.canvas, 0, 0);
    return between;
  }

  private clouds(left: number, top: number, w: number, h: number): boolean {
    const { shade, heavens } = this;
    const { sunshine } = heavens;
    const pictures = cloudPictures();
    let any = false;
    for (let k = 0; k < heavens.count; k++) {
      const shown = heavens.shown[k];
      if (shown < 0.02) continue;
      const picture = pictures[heavens.picture[k]].shade;
      const x = heavens.x[k] + FAIR.shadowX - left;
      const y = heavens.y[k] + FAIR.shadowY - top;
      const halfW = picture.width / 2;
      const halfH = picture.height / 2;
      if (x < -halfW || y < -halfH || x > w + halfW || y > h + halfH) continue;
      any = true;
      shade.globalAlpha = shown * SKY_LOOK.shadow * sunshine;
      shade.drawImage(picture, x - halfW, y - halfH);
    }
    shade.globalAlpha = 1;
    return any;
  }

  /** Thick clouds let less light through, and thunderclouds least. */
  private darken({ weather }: Sim): void {
    const { cloud, rain, thunder, at, cols, rows } = weather;
    const { pixels } = this;
    this.painted = at;
    this.before.globalCompositeOperation = 'copy';
    this.before.drawImage(this.gloom.canvas, 0, 0);
    this.any = weather.fronts.length > 0;
    for (let cy = 0, c = 0; cy < rows; cy++) {
      for (let cx = 0; cx < cols; cx++, c++) {
        // It ends softly at the edge of the map, where the maps of the weather end too.
        const rim = Math.min(1, Math.min(cx, cy, cols - 1 - cx, rows - 1 - cy) / RIM);
        const usual = cloud[c] * SKY_LOOK.gloom * (0.7 + rain[c] * 0.3);
        const stormy = thunder[c] * SKY_LOOK.gloomStorm;
        pixels[c] = ((Math.round((usual > stormy ? usual : stormy) * rim * 255) << 24) | GLOOM) >>> 0;
      }
    }
    this.gloom.putImageData(this.image, 0, 0);
  }
}
