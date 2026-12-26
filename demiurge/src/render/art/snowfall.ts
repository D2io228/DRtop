import { hash01 } from '../../engine/Rng';
import type { PixelImage } from '../ascii';
import { SNOW, type Pixel } from '../Palette';

/** Snow on things: none, a dusting, a thick blanket. */
export const BLANKET = { none: 0, dust: 1, thick: 2 } as const;
export const BLANKETS = 3;
/** Marks in a map of what faces the sky: step of the surface + 1, whether nothing lies above it, and the outline above that. */
export const OPEN = 16;
export const RIM = 32;
/** The relief of what lies below shows through as soft shade. */
const RELIEF = [1, 2, 2, 3, 3];

/** Only the snow that lies on a picture, to be drawn above it. `tops` holds one mark per pixel; where there is none, no snow can lie. */
export function snowOver({ w, h, tops }: { w: number; h: number; tops: Uint8Array }, blanket: number): PixelImage {
  const pixels = new Uint32Array(w * h);
  for (let i = 0; i < pixels.length; i++) {
    if (tops[i] !== 0) pixels[i] = flakes(tops[i], hash01((i % w) >> 1, Math.floor(i / w) >> 1, 97), blanket === BLANKET.thick);
  }
  return { w, h, pixels };
}

function flakes(mark: number, roll: number, thick: boolean): Pixel {
  if (mark === RIM) return thick || roll < 0.6 ? SNOW.pixels[0] : 0;
  const step = (mark & (OPEN - 1)) - 1;
  if ((mark & OPEN) !== 0) return thick || roll < 0.75 ? SNOW.pixels[thick ? 4 : 3] : 0;
  // Dark steps are folds and edges below an overhang: snow gets there last.
  if (thick ? step < 1 || (step === 1 && roll < 0.35) : roll > 0.36 || step < 2) return 0;
  return SNOW.pixels[RELIEF[step]];
}
