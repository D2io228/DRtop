import { hash01, Rng } from '../../engine/Rng';
import type { PixelImage } from '../ascii';
import { ramp } from '../Palette';

export const PUFF_VARIANTS = 4;
/** Radii of the puffs a cloud is built from, in native pixels. */
export const PUFF_SIZES = [5, 8, 11] as const;

/** One round puff of a rain cloud: lit rim in the north-west, dark flat belly, ragged edge. */
export function shapePuff(size: number, variant: number): PixelImage {
  const r = PUFF_SIZES[size];
  const rng = new Rng(8101 + size * 31 + variant);
  const side = r * 2 + 3;
  const pixels = new Uint32Array(side * side);
  const colors = ramp('cloud').pixels;
  const wobble = rng.range(0, 6);
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const dx = (x - r - 1) / r;
      const dy = (y - r - 1) / (dyFlat(y - r - 1) * r);
      const angle = Math.atan2(dy, dx);
      const edge = 1 + 0.09 * Math.sin(angle * 5 + wobble) + (hash01(x, y, variant) - 0.5) * 0.08;
      const d = Math.hypot(dx, dy);
      if (d > edge) continue;
      const light = -dx * 0.5 - dy * 0.75 + (hash01(x, y, 40 + variant) - 0.5) * 0.25;
      pixels[y * side + x] = colors[light > 0.52 ? 4 : light > 0.12 ? 3 : light > -0.38 ? 2 : light > -0.7 ? 1 : 0];
    }
  }
  return { w: side, h: side, pixels };
}

/** The belly of a cloud is flatter than its top. */
const dyFlat = (dy: number): number => (dy > 0 ? 0.7 : 1);
