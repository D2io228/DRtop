import type { PixelImage } from '../ascii';
import type { Ramp } from '../Palette';

export const FLAG_FRAMES = 6;
const W = 9;
const H = 6;

/** Cloth flying east from its pole; one wave runs through it while the frames loop. */
export function shapeFlag(cloth: Ramp, frame: number): PixelImage {
  const w = W + 2;
  const h = H + 5;
  const pixels = new Uint32Array(w * h);
  const phase = (frame / FLAG_FRAMES) * Math.PI * 2;
  for (let x = 0; x < W; x++) {
    const loose = x / (W - 1);
    const bend = Math.sin(phase - x * 0.85) * (0.3 + loose * 1.1);
    const slope = Math.cos(phase - x * 0.85) * loose;
    const top = 2 + Math.round(bend + loose * 0.6);
    // The tail is cut into two points.
    const tall = x === W - 1 ? 0 : H - 1;
    for (let y = 0; y < tall; y++) {
      if (x === W - 2 && y === 2) continue;
      const step = 2 + (slope > 0.35 ? 1 : slope < -0.35 ? -1 : 0) + (y === 0 ? 1 : 0);
      pixels[(top + y) * w + x + 1] = cloth.pixels[step > 4 ? 4 : step];
    }
  }
  const out = pixels.slice();
  for (let y = 0; y < h; y++) {
    for (let x = 1; x < w; x++) {
      const i = y * w + x;
      if (pixels[i] !== 0) continue;
      const near = (x > 1 && pixels[i - 1] !== 0) || (x < w - 1 && pixels[i + 1] !== 0) || (y > 0 && pixels[i - w] !== 0) || (y < h - 1 && pixels[i + w] !== 0);
      if (near) out[i] = cloth.pixels[0];
    }
  }
  return { w, h, pixels: out };
}
