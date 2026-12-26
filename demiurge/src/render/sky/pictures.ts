import type { PixelImage } from '../ascii';
import { FAIR_SIZES, FAIR_VARIANTS, shapeFairCloud, shapeShade } from '../art/clouds';
import { hexToPixel } from '../Palette';
import { FAIR, SKY_LOOK } from '../../engine/config';

export function newCanvas(w: number, h: number): CanvasRenderingContext2D {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas.getContext('2d') as CanvasRenderingContext2D;
}

export function toCanvas({ w, h, pixels }: PixelImage): HTMLCanvasElement {
  const ctx = newCanvas(w, h);
  const data = new ImageData(w, h);
  new Uint32Array(data.data.buffer).set(pixels);
  ctx.putImageData(data, 0, 0);
  return ctx.canvas;
}

export interface CloudPicture {
  /** One pixel per tile. */
  readonly cloud: HTMLCanvasElement;
  /** Larger than the cloud by `FAIR.soft` on every side. */
  readonly shade: HTMLCanvasElement;
}

let baked: CloudPicture[] | null = null;

/** The clouds of a fair day and their shadows, baked once. Small ones come first. */
export function cloudPictures(): readonly CloudPicture[] {
  baked ??= FAIR_SIZES.flatMap((_, size) =>
    Array.from({ length: FAIR_VARIANTS }, (__, variant) => {
      const picture = shapeFairCloud(size, variant);
      return { cloud: toCanvas(picture), shade: toCanvas(shapeShade(picture, FAIR.soft, hexToPixel(SKY_LOOK.shadowColor))) };
    }));
  return baked;
}
