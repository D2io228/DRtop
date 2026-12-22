import { bakeAscii, type PixelImage } from './ascii';
import { ICONS, type IconId } from './icons';

/** Data URLs of one icon, scaled by whole numbers so every pixel stays square. */
export interface IconUrls {
  /** For `src`: two CSS pixels per art pixel. */
  readonly url2x: string;
  /** Four device pixels per art pixel for high-density screens. */
  readonly url4x: string;
}

export function toDataUrl(image: PixelImage, scale: number): string {
  const source = document.createElement('canvas');
  source.width = image.w;
  source.height = image.h;
  const data = new ImageData(image.w, image.h);
  new Uint32Array(data.data.buffer).set(image.pixels);
  source.getContext('2d')?.putImageData(data, 0, 0);

  const target = document.createElement('canvas');
  target.width = image.w * scale;
  target.height = image.h * scale;
  const ctx = target.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(source, 0, 0, target.width, target.height);
  }
  return target.toDataURL();
}

const cache = new Map<IconId, IconUrls>();

/** Baked on first use, then shared by every place that shows the icon. */
export function iconUrls(id: IconId): IconUrls {
  let urls = cache.get(id);
  if (!urls) {
    const image = bakeAscii(ICONS[id], 0);
    urls = { url2x: toDataUrl(image, 2), url4x: toDataUrl(image, 4) };
    cache.set(id, urls);
  }
  return urls;
}
