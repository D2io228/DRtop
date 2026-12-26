import { NP_NEAR } from '../engine/config';
import { hash01 } from '../engine/Rng';
import { BAYER_4 } from './dither';
import { tiledNoise } from './GroundTextures';
import { INK_PIXEL, ramp } from './Palette';

const STONE = ramp('basalt').pixels;
const LAVA = ramp('lava').pixels;
const EMBER = ramp('ember').pixels;
/** The picture reaches so many radii out from the middle. */
export const CRATER_REACH = 1.5;
/** How brightly the floor may glow: from cold to open fire. */
export const CRATER_STEPS = 4;

/** The mouth of a volcano: a ragged rim lit from the north-west, steep walls, and a floor with or without fire. */
export function paintCrater(radius: number, seed: number, glow: number): HTMLCanvasElement {
  const r = radius * NP_NEAR;
  const side = Math.ceil(r * CRATER_REACH) * 2;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = side;
  const data = new ImageData(side, side);
  const pixels = new Uint32Array(data.data.buffer);
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const dx = (x + 0.5 - side / 2) / r;
      const dy = (y + 0.5 - side / 2) / r;
      const angle = Math.atan2(dy, dx);
      const rough = 1 + 0.09 * Math.sin(angle * 3 + seed) + 0.06 * Math.sin(angle * 7 + seed * 2.3) + (tiledNoise(x + seed * 7, y, 4, 1451) - 0.5) * 0.16;
      const d = Math.hypot(dx, dy) / rough;
      const dither = (BAYER_4[((y & 3) << 2) | (x & 3)] + 0.5) / 16 - 0.5;
      // 1 = turned to the north-west.
      const facing = d < 0.01 ? 0 : (-dx - dy) / (Math.hypot(dx, dy) * Math.SQRT2);
      const i = y * side + x;
      if (d > 1.08) {
        // The outer slope runs out into the flank.
        if ((d - 1.08) / (CRATER_REACH - 1.18) + dither * 0.9 > 0.55) continue;
        const v = 2 + facing * 1.5 + dither * 0.9;
        pixels[i] = STONE[Math.max(0, Math.min(4, Math.round(v)))];
      } else if (d > 0.94) pixels[i] = STONE[facing > -0.25 ? 4 : 3];
      else if (d > 0.56) {
        // Inside, the far wall gets the light.
        const v = 1 - facing * 1.7 + (d - 0.75) * 1.5 + dither * 1.1;
        const lit = Math.max(0, Math.min(3, Math.round(v)));
        const warm = glow / (CRATER_STEPS - 1) - (d - 0.56) * 2.4 + dither * 0.3;
        pixels[i] = warm > 0.55 ? LAVA[0] : v < 0.1 ? INK_PIXEL : STONE[lit];
      } else {
        const seam = Math.abs(tiledNoise(x + seed * 11, y + seed * 5, 8, 1453) - 0.5);
        const heat = glow === 0 ? 0 : glow * 1.5 - seam * (20 - glow * 5) - d * 2 + hash01(x, y, 1459) * 0.5;
        pixels[i] = heat > 3 ? EMBER[3] : heat > 2 ? LAVA[3] : heat > 1.1 ? LAVA[2] : heat > 0.35 ? LAVA[0] : seam < 0.05 ? INK_PIXEL : STONE[0];
      }
    }
  }
  canvas.getContext('2d')?.putImageData(data, 0, 0);
  return canvas;
}
