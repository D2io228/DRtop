import { CYCLONE_LOOK, SKY_LOOK } from '../../engine/config';
import type { Sim } from '../../engine/Sim';
import { smooth } from '../../sim/Fronts';
import { BAYER_4 } from '../dither';
import type { Fx } from '../Fx';
import type { LightSource } from '../Glow';
import type { FrameView, RenderLayer } from '../Renderer';
import { Decks } from './Decks';
import { glowOf, type Heavens } from './Heavens';
import { cloudPictures, newCanvas } from './pictures';

/** Tiles over which the clouds of a front dissolve at the edge of the map. */
const RIM = 22;

/** Clouds from above, for whoever looks at the world from far away. Closer to the ground they give way to the view. */
export class SkyLayer implements RenderLayer, LightSource {
  readonly id = 'sky';
  private sim: Sim | null = null;
  private readonly decks = new Decks();
  /** All fronts, one pixel per tile, and what cuts them off at the edge of the map. */
  private readonly sky = newCanvas(1, 1);
  private readonly rim = newCanvas(1, 1);
  /** What `sky` shows right now: the part of the map, then place and painting of every front. Empty when it must be put together again. */
  private readonly laid: number[] = [];

  constructor(
    private readonly fx: Fx,
    private readonly heavens: Heavens,
  ) {}

  begin(sim: Sim | null): void {
    this.sim = sim;
    this.decks.clear();
    this.laid.length = 0;
    if (!sim) return;
    const { w, h } = sim.world;
    for (const { canvas } of [this.sky, this.rim]) {
      canvas.width = w;
      canvas.height = h;
    }
    const image = new ImageData(w, h);
    const pixels = new Uint32Array(image.data.buffer);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const near = Math.min(x, y, w - 1 - x, h - 1 - y) / RIM;
        if (near >= 1 || near * near > (BAYER_4[((y & 3) << 2) | (x & 3)] + 0.5) / 16) pixels[y * w + x] = 0xffffffff;
      }
    }
    this.rim.putImageData(image, 0, 0);
  }

  draw(ctx: CanvasRenderingContext2D, view: FrameView): void {
    const { sim } = this;
    const far = smooth((SKY_LOOK.gone - view.zoom) / (SKY_LOOK.gone - SKY_LOOK.full));
    if (!sim || far <= 0) return;
    this.fair(ctx, view, far);
    this.decks.update(sim.weather.fronts, view.dtMs, performance.now() + SKY_LOOK.sliceMs);
    if (this.decks.list.length > 0) this.fronts(ctx, view, sim, far);
    ctx.globalAlpha = 1;
  }

  /** At night thunderclouds light up the land below them. */
  shine(ctx: CanvasRenderingContext2D, view: FrameView): void {
    const { heavens, fx } = this;
    if (!fx.glow.falls) return;
    for (const { x, y, radius, ageMs } of heavens.sheets) fx.glow.draw(ctx, view, 'info', x, y, radius, glowOf(ageMs, view.reduceMotion) * SKY_LOOK.sheetFalls);
  }

  private fair(ctx: CanvasRenderingContext2D, view: FrameView, far: number): void {
    const { heavens } = this;
    const pictures = cloudPictures();
    for (let k = 0; k < heavens.count; k++) {
      if (heavens.shown[k] < 0.03) continue;
      const { cloud } = pictures[heavens.picture[k]];
      const w = Math.round(cloud.width * view.ppt);
      const h = Math.round(cloud.height * view.ppt);
      const x = Math.round(view.ox + heavens.x[k] * view.ppt - w / 2);
      const y = Math.round(view.oy + heavens.y[k] * view.ppt - h / 2);
      if (x > view.width || y > view.height || x + w < 0 || y + h < 0) continue;
      ctx.globalAlpha = heavens.shown[k] * SKY_LOOK.fair * far;
      ctx.drawImage(cloud, x, y, w, h);
    }
  }

  private fronts(ctx: CanvasRenderingContext2D, view: FrameView, { world }: Sim, far: number): void {
    const { sky, heavens, decks } = this;
    // Only the part of the map that is in view and under clouds is put together.
    let [x0, y0, x1, y1] = [world.w, world.h, 0, 0];
    for (const { front, ready, left, top, ctx: picture } of decks.list) {
      if (!ready) continue;
      const x = Math.round(front.x + front.vx * heavens.late + left);
      const y = Math.round(front.y + front.vy * heavens.late + top);
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x + picture.canvas.width);
      y1 = Math.max(y1, y + picture.canvas.height);
    }
    x0 = Math.max(x0, view.x0);
    y0 = Math.max(y0, view.y0);
    x1 = Math.min(x1, view.x1);
    y1 = Math.min(y1, view.y1);
    const w = x1 - x0;
    const h = y1 - y0;
    if (w <= 0 || h <= 0) return;
    if (this.changed(x0, y0, w, h)) this.lay(view, world.w, world.h, x0, y0, w, h);
    // A great storm is thicker than other clouds, and worth seeing.
    let thick = 0;
    for (const { front } of decks.list) if (front.swirl) thick = Math.max(thick, front.grown);
    ctx.globalAlpha = (SKY_LOOK.deck + (CYCLONE_LOOK.deck - SKY_LOOK.deck) * thick) * far;
    const left = Math.round(view.ox + x0 * view.ppt);
    const top = Math.round(view.oy + y0 * view.ppt);
    ctx.drawImage(sky.canvas, x0, y0, w, h, left, top, Math.round(view.ox + x1 * view.ppt) - left, Math.round(view.oy + y1 * view.ppt) - top);
  }

  /** Clouds move by whole tiles, so that most frames can show the picture of the one before. */
  private changed(x0: number, y0: number, w: number, h: number): boolean {
    const { laid, heavens, decks, fx } = this;
    let n = 0;
    let same = true;
    const note = (value: number): void => {
      if (laid[n] !== value) same = false;
      laid[n++] = value;
    };
    note(x0);
    note(y0);
    note(w);
    note(h);
    for (const { front, ready, left, top, painted } of decks.list) {
      note(Math.round(front.x + front.vx * heavens.late + left));
      note(Math.round(front.y + front.vy * heavens.late + top));
      note(ready ? painted : 0);
    }
    if (laid.length !== n) same = false;
    laid.length = n;
    // The light of a flash is gone a moment later.
    if (heavens.sheets.length + fx.bolts.length === 0) return !same;
    laid[0] = -1;
    return true;
  }

  private lay(view: FrameView, width: number, height: number, x0: number, y0: number, w: number, h: number): void {
    const { sky, rim, heavens, fx, decks } = this;
    sky.clearRect(x0, y0, w, h);
    for (const { front, ready, left, top, ctx: picture } of decks.list) {
      if (!ready) continue;
      const x = Math.round(front.x + front.vx * heavens.late + left);
      const y = Math.round(front.y + front.vy * heavens.late + top);
      sky.drawImage(picture.canvas, x0 - x, y0 - y, w, h, x0, y0, w, h);
    }
    if (heavens.sheets.length + fx.bolts.length > 0) {
      // Lightning shines through the clouds, but not beside them.
      const flat: FrameView = { ...view, ox: 0, oy: 0, ppt: 1, width, height };
      sky.globalCompositeOperation = 'source-atop';
      for (const { x, y, radius, ageMs } of heavens.sheets) fx.glow.draw(sky, flat, 'foam', x, y, radius, glowOf(ageMs, view.reduceMotion));
      for (const { x, y, ageMs } of fx.bolts) fx.glow.draw(sky, flat, 'foam', x, y, SKY_LOOK.sheetRadius, glowOf(ageMs, view.reduceMotion));
      sky.globalAlpha = 1;
    }
    if (x0 < RIM || y0 < RIM || x0 + w > width - RIM || y0 + h > height - RIM) {
      sky.globalCompositeOperation = 'destination-in';
      sky.drawImage(rim.canvas, x0, y0, w, h, x0, y0, w, h);
    }
    sky.globalCompositeOperation = 'source-over';
  }
}
