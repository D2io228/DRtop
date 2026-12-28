import { AGES, SCALES, SEA } from '../engine/config';
import type { DeepTime } from '../world/DeepTime';
import { toMeters } from '../world/World';
import { hexToPixel, mixHex, type Pixel } from './Palette';

const STEPS = 256;
/** Colors of heights from the deepest sea to the highest peak. */
const COLORS: Uint32Array = Uint32Array.from({ length: STEPS }, (_, k): Pixel => {
  const meters = toMeters((k + 0.5) / STEPS);
  const stops: ReadonlyArray<readonly [number, string]> = SCALES.elevation;
  let s = 0;
  while (s < stops.length - 2 && meters > stops[s + 1][0]) s++;
  const u = Math.min(1, Math.max(0, (meters - stops[s][0]) / (stops[s + 1][0] - stops[s][0])));
  return hexToPixel(mixHex(stops[s][1], stops[s + 1][1], u));
});

/** The land while ages go by over it: one picture per beat of the plates. */
export class AgesView {
  private canvas: HTMLCanvasElement | null = null;
  private image: ImageData | null = null;
  private seen = -1;
  private sinceMs = 0;

  attach(canvas: HTMLCanvasElement | null): void {
    this.canvas = canvas;
    this.image = null;
    this.seen = -1;
  }

  draw(deep: DeepTime | null, dtMs: number): void {
    const { canvas } = this;
    this.sinceMs += dtMs;
    if (!deep || !canvas || deep.version === this.seen || this.sinceMs < AGES.pictureMs) return;
    const { height } = deep;
    const side = Math.sqrt(height.length);
    if (canvas.width !== side || !this.image) {
      canvas.width = canvas.height = side;
      this.image = new ImageData(side, side);
    }
    this.sinceMs = 0;
    this.seen = deep.version;
    const pixels = new Uint32Array(this.image.data.buffer);
    for (let i = 0; i < pixels.length; i++) {
      const { [i]: h } = height;
      const color = COLORS[Math.min(STEPS - 1, (h * STEPS) | 0)];
      // Light from the north-west.
      const slope = h < SEA || i < side + 1 ? 0 : (h - height[i - side - 1]) * 14;
      pixels[i] = slope === 0 ? color : lit(color, 1 + Math.max(-0.35, Math.min(0.3, slope)));
    }
    canvas.getContext('2d')?.putImageData(this.image, 0, 0);
  }
}

function lit(pixel: Pixel, by: number): Pixel {
  const channel = (shift: number): number => Math.min(255, ((pixel >>> shift) & 255) * by) | 0;
  return (0xff000000 | (channel(16) << 16) | (channel(8) << 8) | channel(0)) >>> 0;
}
