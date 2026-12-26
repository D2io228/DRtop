import { INK, NP_NEAR } from '../engine/config';
import { PLUME_SHADES, PLUME_SIZES, PLUME_VARIANTS, paintPlume, type PlumeShade } from './art/plumes';
import { BAYER_4 } from './dither';
import { hexToPixel } from './Palette';
import type { FrameView } from './Renderer';

const SHADOW_SIDE = 40;

/** Billows of ash and their shadows, painted when they are first needed. */
export class Plumes {
  private readonly ready = new Map<number, HTMLCanvasElement>();
  private dusk: HTMLCanvasElement | null = null;

  /** A billow of `radius` tiles around a place on the screen plane. It keeps the pixels of the map, so it grows in steps. */
  draw(ctx: CanvasRenderingContext2D, view: FrameView, x: number, y: number, radius: number, variant: number, shade: PlumeShade, alpha: number): void {
    const pixel = Math.max(1, view.ppt / NP_NEAR);
    const wanted = (radius * view.ppt) / pixel;
    let size = 0;
    while (size < PLUME_SIZES.length - 1 && PLUME_SIZES[size + 1] <= wanted) size++;
    const picture = this.picture(size, variant % PLUME_VARIANTS, shade);
    // Beyond the largest picture the pixels grow with the cloud.
    const scale = pixel * Math.max(1, wanted / (PLUME_SIZES[size] * 1.2));
    const side = Math.round(picture.width * scale);
    const left = Math.round(view.ox + x * view.ppt - side / 2);
    const top = Math.round(view.oy + y * view.ppt - side / 2);
    if (left > view.width || top > view.height || left + side < 0 || top + side < 0) return;
    ctx.globalAlpha = alpha;
    ctx.drawImage(picture, left, top, side, side);
  }

  /** The soft shade it casts on the land. */
  shade(ctx: CanvasRenderingContext2D, view: FrameView, x: number, y: number, radius: number, alpha: number): void {
    const wide = Math.round(radius * 2 * view.ppt);
    const high = Math.round(wide * 0.72);
    const left = Math.round(view.ox + x * view.ppt - wide / 2);
    const top = Math.round(view.oy + y * view.ppt - high / 2);
    if (left > view.width || top > view.height || left + wide < 0 || top + high < 0) return;
    this.dusk ??= paintShade();
    ctx.globalAlpha = alpha;
    ctx.drawImage(this.dusk, left, top, wide, high);
  }

  private picture(size: number, variant: number, shade: PlumeShade): HTMLCanvasElement {
    const key = (size * PLUME_VARIANTS + variant) * PLUME_SHADES.length + PLUME_SHADES.indexOf(shade);
    const old = this.ready.get(key);
    if (old) return old;
    const picture = paintPlume(size, variant, shade);
    this.ready.set(key, picture);
    return picture;
  }
}

/** A dark disc whose edge dissolves in a pattern. */
function paintShade(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SHADOW_SIDE;
  const data = new ImageData(SHADOW_SIDE, SHADOW_SIDE);
  const pixels = new Uint32Array(data.data.buffer);
  const ink = hexToPixel(INK);
  for (let y = 0; y < SHADOW_SIDE; y++) {
    for (let x = 0; x < SHADOW_SIDE; x++) {
      const d = Math.hypot(x + 0.5 - SHADOW_SIDE / 2, y + 0.5 - SHADOW_SIDE / 2) / (SHADOW_SIDE / 2);
      if ((1 - d) * 2.4 > (BAYER_4[((y & 3) << 2) | (x & 3)] + 0.5) / 16) pixels[y * SHADOW_SIDE + x] = ink;
    }
  }
  canvas.getContext('2d')?.putImageData(data, 0, 0);
  return canvas;
}
