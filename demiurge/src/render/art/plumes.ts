import { hash01, Rng } from '../../engine/Rng';
import { hexToPixel, ramp, type Pixel } from '../Palette';

export const PLUME_VARIANTS = 4;
/** Radii in pixels; a growing cloud goes through them one by one. */
export const PLUME_SIZES = [3, 4, 5, 6, 7, 8, 9, 10, 12, 14, 16, 18, 21, 24, 28, 32] as const;
/** Fresh out of the crater and lit from below, dark ash, and old thin ash. */
export const PLUME_SHADES = ['hot', 'dark', 'pale'] as const;
export type PlumeShade = (typeof PLUME_SHADES)[number];

const step = (id: 'ash' | 'rock' | 'lava' | 'basalt' | 'ember', k: number): Pixel => hexToPixel(ramp(id).hex[k]);

const COLORS: Record<PlumeShade, readonly Pixel[]> = {
  hot: [step('lava', 0), step('ash', 1), step('ash', 2), step('basalt', 2), step('basalt', 3)],
  dark: [step('ash', 1), step('ash', 2), step('basalt', 2), step('basalt', 3), step('rock', 2)],
  pale: [step('ash', 3), step('basalt', 3), step('rock', 2), step('rock', 3), step('rock', 4)],
};

/** A billow of ash: round heads piled on each other, each lit from the north-west. */
export function paintPlume(size: number, variant: number, shade: PlumeShade): HTMLCanvasElement {
  const r = PLUME_SIZES[size];
  const side = r * 2 + 3;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = side;
  const data = new ImageData(side, side);
  const pixels = new Uint32Array(data.data.buffer);
  const colors = COLORS[shade];
  const rng = new Rng(9203 + size * 37 + variant * 5);
  const heads: Array<{ x: number; y: number; r: number }> = [];
  const n = r < 5 ? 1 : r < 9 ? 5 : 9;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2 + rng.range(-0.3, 0.3);
    const far = n === 1 ? 0 : k === n - 1 ? 0 : rng.range(0.4, 0.58);
    heads.push({ x: r + 1 + Math.cos(a) * r * far, y: r + 1 + Math.sin(a) * r * far * 0.9, r: r * (n === 1 ? 1 : k === n - 1 ? 0.62 : rng.range(0.38, 0.5)) });
  }
  // Those farther back first, so that the lower ones lie in front.
  heads.sort((a, b) => a.y - b.y);
  for (const [k, head] of heads.entries()) {
    for (let y = 0; y < side; y++) {
      for (let x = 0; x < side; x++) {
        const dx = (x + 0.5 - head.x) / head.r;
        const dy = (y + 0.5 - head.y) / head.r;
        const edge = 1 + (hash01(x, y, 61 + variant + k) - 0.5) * (r < 6 ? 0.1 : 0.16);
        if (dx * dx + dy * dy > edge * edge) continue;
        const light = -dx * 0.55 - dy * 0.75 + (hash01(x, y, 67 + k) - 0.5) * 0.3;
        // The whole billow is darker toward its belly.
        const depth = ((y + 0.5) / side - 0.5) * 0.7;
        const v = light - depth;
        pixels[y * side + x] = colors[v > 0.6 ? 4 : v > 0.18 ? 3 : v > -0.3 ? 2 : v > -0.72 ? 1 : 0];
      }
    }
  }
  canvas.getContext('2d')?.putImageData(data, 0, 0);
  return canvas;
}
