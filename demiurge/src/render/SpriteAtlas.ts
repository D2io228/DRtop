import { NP_NEAR } from '../engine/config';
import type { PixelImage } from './ascii';
import { toRuns, type Board, type Runs } from './Board';
import type { FrameView } from './Renderer';

const WIDTH = 1024;
/** Empty border, so that scaling never picks up a neighbor. */
const GAP = 1;

/**
 * Height of the pages for sprites that are baked while the game runs. A page that has been drawn from is copied
 * by the browser when something is added to it, so these are small.
 */
const PAGE = 256;

/**
 * All pixel art on a few canvases. Images are cropped and packed into shelves: everything known
 * at startup at once, sorted by height; what is baked later goes on pages of its own.
 */
export class SpriteAtlas {
  readonly pages: HTMLCanvasElement[] = [];
  /** While set, sprites are laid into this picture instead of being drawn on the canvas. */
  board: Board | null = null;
  page = new Uint8Array(0);
  sx = new Uint16Array(0);
  sy = new Uint16Array(0);
  w = new Uint8Array(0);
  h = new Uint8Array(0);
  /** Pixel of the cropped image that stands on the ground; may lie outside of it. */
  ax = new Int16Array(0);
  ay = new Int16Array(0);
  private images: Array<{ image: PixelImage; ax: number; ay: number }> = [];
  /** For the board, made when a sprite is first laid there. */
  private readonly runs: Array<Runs | undefined> = [];
  private packed = 0;
  /** Next free place on the last page. */
  private x = GAP;
  private y = GAP;
  private shelf = 0;
  private sheet: ImageData | null = null;

  get count(): number {
    return this.images.length;
  }

  /** Returns the number of the sprite. Call `pack` after the last one. */
  add(image: PixelImage, ax: number, ay: number): number {
    this.images.push(crop(image, ax, ay));
    return this.images.length - 1;
  }

  /** Pixels of a sprite, cropped. */
  image(id: number): PixelImage {
    return this.images[id].image;
  }

  /** Places everything added since the last call. */
  pack(): void {
    const { images, packed } = this;
    this.reserve(images.length);
    const order: number[] = [];
    for (let id = packed; id < images.length; id++) order.push(id);
    order.sort((a, b) => images[b].image.h - images[a].image.h || a - b);
    this.packed = images.length;
    if (packed === 0) {
      for (const id of order) this.place(id, 0, Infinity);
      this.open(this.y + this.shelf + GAP, order);
      // Later sprites start on a page of their own.
      this.y = PAGE;
      return;
    }
    let from = 0;
    for (let k = 0; k < order.length; k++) {
      if (this.place(order[k], this.pages.length - 1, PAGE)) continue;
      this.upload(this.pages.length - 1, order.slice(from, k));
      from = k;
      this.open(PAGE, []);
      this.x = this.y = GAP;
      this.shelf = 0;
      this.place(order[k], this.pages.length - 1, PAGE);
    }
    this.upload(this.pages.length - 1, order.slice(from));
  }

  private reserve(n: number): void {
    if (this.sx.length >= n) return;
    const size = this.sx.length === 0 ? n : Math.max(n, this.sx.length * 2);
    const longer = <A extends Uint8Array | Uint16Array | Int16Array>(next: A, old: A): A => {
      next.set(old);
      return next;
    };
    this.page = longer(new Uint8Array(size), this.page);
    this.sx = longer(new Uint16Array(size), this.sx);
    this.sy = longer(new Uint16Array(size), this.sy);
    this.w = longer(new Uint8Array(size), this.w);
    this.h = longer(new Uint8Array(size), this.h);
    this.ax = longer(new Int16Array(size), this.ax);
    this.ay = longer(new Int16Array(size), this.ay);
  }

  /** Finds a place for one sprite; false when the page is full. */
  private place(id: number, page: number, height: number): boolean {
    const { image, ax, ay } = this.images[id];
    if (this.x + image.w + GAP > WIDTH) {
      this.x = GAP;
      this.y += this.shelf + GAP;
      this.shelf = 0;
    }
    if (this.y + image.h + GAP > height) return false;
    this.page[id] = page;
    this.sx[id] = this.x;
    this.sy[id] = this.y;
    this.w[id] = image.w;
    this.h[id] = image.h;
    this.ax[id] = ax;
    this.ay[id] = ay;
    this.shelf = Math.max(this.shelf, image.h);
    this.x += image.w + GAP;
    return true;
  }

  private open(height: number, ids: readonly number[]): void {
    const canvas = document.createElement('canvas');
    canvas.width = WIDTH;
    canvas.height = height;
    this.pages.push(canvas);
    // Pixels are never read back from a canvas: the open page keeps its own copy of them.
    this.sheet = new ImageData(WIDTH, height);
    this.upload(this.pages.length - 1, ids);
  }

  /** Copies sprites onto the open page: only the band of rows they lie in. */
  private upload(page: number, ids: readonly number[]): void {
    const { sheet } = this;
    if (ids.length === 0 || !sheet) return;
    let top = Infinity;
    let bottom = 0;
    const target = new Uint32Array(sheet.data.buffer);
    for (const id of ids) {
      const { w, h, pixels } = this.images[id].image;
      top = Math.min(top, this.sy[id]);
      bottom = Math.max(bottom, this.sy[id] + h);
      const at = this.sy[id] * WIDTH + this.sx[id];
      for (let y = 0; y < h; y++) target.set(pixels.subarray(y * w, (y + 1) * w), at + y * WIDTH);
    }
    this.pages[page].getContext('2d')?.putImageData(sheet, 0, 0, 0, top, WIDTH, bottom - top);
  }

  /** Draws a sprite standing on tile position (x, y), at the scale of the world. */
  draw(ctx: CanvasRenderingContext2D, view: FrameView, id: number, x: number, y: number): void {
    this.put(ctx, view, id, x, y, this.h[id], this.ay[id]);
  }

  /** The same, but standing in water: the lowest `depth` native pixels are not visible. */
  drawSunk(ctx: CanvasRenderingContext2D, view: FrameView, id: number, x: number, y: number, depth: number): void {
    if (this.h[id] > depth) this.put(ctx, view, id, x, y, this.h[id] - depth, this.ay[id] - depth);
  }

  /** Only what is above the ground: the shadow and the foot of something that fades over itself are there already. */
  drawAbove(ctx: CanvasRenderingContext2D, view: FrameView, id: number, x: number, y: number): void {
    const rows = this.ay[id] - 1;
    if (rows > 0) this.put(ctx, view, id, x, y, Math.min(rows, this.h[id]), this.ay[id]);
  }

  private put(ctx: CanvasRenderingContext2D, view: FrameView, id: number, x: number, y: number, h: number, ay: number): void {
    if (this.board) {
      const left = Math.round(x * NP_NEAR) - this.ax[id];
      const runs = (this.runs[id] ??= toRuns(this.images[id].image));
      this.board.lay(runs, left, Math.round(y * NP_NEAR) - ay, h, ctx.globalAlpha);
      return;
    }
    const s = view.ppt / NP_NEAR;
    const w = this.w[id];
    const left = Math.round(view.ox + x * view.ppt - this.ax[id] * s);
    const top = Math.round(view.oy + y * view.ppt - ay * s);
    ctx.drawImage(this.pages[this.page[id]], this.sx[id], this.sy[id], w, h, left, top, Math.round(w * s), Math.round(h * s));
  }

  /** Draws a sprite at whole native pixels of another canvas (row strips, gallery), without its lowest `cut` rows. */
  stamp(ctx: CanvasRenderingContext2D, id: number, x: number, y: number, scale = 1, cut = 0): void {
    const w = this.w[id];
    const h = this.h[id] - cut;
    ctx.drawImage(
      this.pages[this.page[id]], this.sx[id], this.sy[id], w, h,
      (x - this.ax[id]) * scale, (y - this.ay[id] + cut) * scale, w * scale, h * scale,
    );
  }
}

function crop(image: PixelImage, ax: number, ay: number): { image: PixelImage; ax: number; ay: number } {
  const { w, h, pixels } = image;
  let x0 = w;
  let y0 = h;
  let x1 = 0;
  let y1 = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (pixels[y * w + x] === 0) continue;
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x + 1);
      y1 = Math.max(y1, y + 1);
    }
  }
  if (x1 <= x0) return { image: { w: 1, h: 1, pixels: new Uint32Array(1) }, ax, ay };
  const cw = x1 - x0;
  const ch = y1 - y0;
  const cut = new Uint32Array(cw * ch);
  for (let y = 0; y < ch; y++) cut.set(pixels.subarray((y + y0) * w + x0, (y + y0) * w + x1), y * cw);
  return { image: { w: cw, h: ch, pixels: cut }, ax: ax - x0, ay: ay - y0 };
}
