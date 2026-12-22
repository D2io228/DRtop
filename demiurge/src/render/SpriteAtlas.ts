import type { PixelImage } from './ascii';
import type { FrameView } from './Renderer';

const WIDTH = 1024;
/** Empty border, so that scaling never picks up a neighbor. */
const GAP = 1;

/**
 * All pixel art on one canvas. Images are cropped, sorted by height and packed into shelves
 * once at startup; drawing needs only the sprite's number.
 */
export class SpriteAtlas {
  readonly canvas = document.createElement('canvas');
  sx = new Uint16Array(0);
  sy = new Uint16Array(0);
  w = new Uint8Array(0);
  h = new Uint8Array(0);
  /** Pixel of the cropped image that stands on the ground; may lie outside of it. */
  ax = new Int16Array(0);
  ay = new Int16Array(0);
  private images: Array<{ image: PixelImage; ax: number; ay: number }> = [];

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

  pack(): void {
    const { images } = this;
    const n = images.length;
    this.sx = new Uint16Array(n);
    this.sy = new Uint16Array(n);
    this.w = new Uint8Array(n);
    this.h = new Uint8Array(n);
    this.ax = new Int16Array(n);
    this.ay = new Int16Array(n);
    const order = images.map((_, id) => id).sort((a, b) => images[b].image.h - images[a].image.h || a - b);
    let x = GAP;
    let y = GAP;
    let shelf = 0;
    for (const id of order) {
      const { image, ax, ay } = images[id];
      if (x + image.w + GAP > WIDTH) {
        x = GAP;
        y += shelf + GAP;
        shelf = 0;
      }
      this.sx[id] = x;
      this.sy[id] = y;
      this.w[id] = image.w;
      this.h[id] = image.h;
      this.ax[id] = ax;
      this.ay[id] = ay;
      shelf = Math.max(shelf, image.h);
      x += image.w + GAP;
    }
    this.upload(y + shelf + GAP);
  }

  private upload(height: number): void {
    const { canvas, images } = this;
    canvas.width = WIDTH;
    canvas.height = height;
    const data = new ImageData(WIDTH, height);
    const target = new Uint32Array(data.data.buffer);
    for (let id = 0; id < images.length; id++) {
      const { w, h, pixels } = images[id].image;
      for (let y = 0; y < h; y++) target.set(pixels.subarray(y * w, (y + 1) * w), (this.sy[id] + y) * WIDTH + this.sx[id]);
    }
    canvas.getContext('2d')?.putImageData(data, 0, 0);
  }

  /** Draws a sprite standing on tile position (x, y), at the scale of the world. */
  draw(ctx: CanvasRenderingContext2D, view: FrameView, id: number, x: number, y: number): void {
    const s = view.ppt / 8;
    const w = this.w[id];
    const h = this.h[id];
    const left = Math.round(view.ox + x * view.ppt - this.ax[id] * s);
    const top = Math.round(view.oy + y * view.ppt - this.ay[id] * s);
    ctx.drawImage(this.canvas, this.sx[id], this.sy[id], w, h, left, top, Math.round(w * s), Math.round(h * s));
  }

  /** The same, but standing in water: the lowest `depth` native pixels are not visible. */
  drawSunk(ctx: CanvasRenderingContext2D, view: FrameView, id: number, x: number, y: number, depth: number): void {
    const s = view.ppt / 8;
    const w = this.w[id];
    const h = this.h[id] - depth;
    if (h <= 0) return;
    const left = Math.round(view.ox + x * view.ppt - this.ax[id] * s);
    const top = Math.round(view.oy + y * view.ppt - (this.ay[id] - depth) * s);
    ctx.drawImage(this.canvas, this.sx[id], this.sy[id], w, h, left, top, Math.round(w * s), Math.round(h * s));
  }

  /** Draws a sprite at whole native pixels of another canvas (row strips, gallery). */
  stamp(ctx: CanvasRenderingContext2D, id: number, x: number, y: number, scale = 1): void {
    const w = this.w[id];
    const h = this.h[id];
    ctx.drawImage(
      this.canvas, this.sx[id], this.sy[id], w, h,
      (x - this.ax[id]) * scale, (y - this.ay[id]) * scale, w * scale, h * scale,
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
