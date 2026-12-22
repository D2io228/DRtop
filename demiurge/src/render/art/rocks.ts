import type { RampId } from '../../engine/config';
import { Rng } from '../../engine/Rng';
import type { PixelImage } from '../ascii';
import { ramp } from '../Palette';

export const ROCK_VARIANTS = 6;

/**
 * Boulders from 4×3 to 7×5 native pixels: a jittered half-ellipse cut into three facets,
 * lit from the north-west.
 */
export function carveRock(variant: number, material: RampId): PixelImage {
  const rng = new Rng(7001 + variant);
  const colors = ramp(material).pixels;
  const bw = 4 + (variant % 4);
  const bh = 3 + (variant % 3);
  const w = bw + 2;
  const h = bh + 2;
  const pixels = new Uint32Array(w * h);
  const ridge = bw * rng.range(0.4, 0.65);
  for (let y = 0; y < bh; y++) {
    const up = (bh - y - 0.5) / bh;
    const half = (bw / 2) * Math.sqrt(1 - up * up * 0.86);
    const lean = rng.range(-0.35, 0.35);
    for (let x = 0; x < bw; x++) {
      const dx = x + 0.5 - bw / 2 - lean;
      if (Math.abs(dx) > half) continue;
      const step = y === 0 ? 4 : x + (y * 0.5) < ridge ? 3 : 2;
      pixels[(y + 1) * w + x + 1] = colors[y === bh - 1 ? step - 1 : step];
    }
  }
  const rim = colors[0];
  const solid = pixels.slice();
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (solid[i] !== 0) continue;
      if ((x > 0 && solid[i - 1]) || (x < w - 1 && solid[i + 1]) || (y > 0 && solid[i - w]) || (y < h - 1 && solid[i + w])) pixels[i] = rim;
    }
  }
  return { w, h, pixels };
}
