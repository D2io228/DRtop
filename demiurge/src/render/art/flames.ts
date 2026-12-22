import { hash01 } from '../../engine/Rng';
import type { PixelImage } from '../ascii';
import { ramp, type Pixel } from '../Palette';

export const FLAME_FRAMES = 6;
/** Width and height in native pixels: grass, bush, burning crown. */
export const FLAME_SIZES = [[5, 6], [7, 10], [11, 15]] as const;

/** One tongue of fire, white-gold inside and red at the tips. The frames loop. */
export function shapeFlame(size: number, frame: number): PixelImage {
  const [w, h] = FLAME_SIZES[size];
  const pixels = new Uint32Array(w * h);
  const ember = ramp('ember').pixels;
  const lava = ramp('lava').pixels;
  const colors: readonly Pixel[] = [lava[0], lava[1], lava[2], ember[2], ember[3], ember[4]];
  const phase = (frame / FLAME_FRAMES) * Math.PI * 2;
  for (let y = 0; y < h; y++) {
    const up = (h - 1 - y) / (h - 1);
    const sway = (Math.sin(phase + up * 4.2) + 0.5 * Math.sin(phase * 2 + up * 7 + size)) * up * w * 0.17;
    const breath = 1 + 0.16 * Math.sin(phase + size * 2);
    // Widest just above the ground, a thin tip at the top.
    const half = (w / 2) * Math.min(1, 0.72 + up * 1.6) * (1 - up / breath) ** 0.62;
    for (let x = 0; x < w; x++) {
      const d = Math.abs(x - (w - 1) / 2 - sway) / Math.max(0.4, half);
      if (Number.isNaN(d) || d > 1) continue;
      const heat = (1 - d * 0.85) * (1.12 - up * 0.95) + (hash01(x, y, frame + size * 9) - 0.5) * 0.22;
      const k = Math.floor(heat * 6.2);
      if (k < 0) continue;
      pixels[y * w + x] = colors[k > 5 ? 5 : k];
    }
  }
  return { w, h, pixels };
}
