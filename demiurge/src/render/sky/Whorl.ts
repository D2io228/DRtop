import { CYCLONE } from '../../engine/config';
import { densityOf, type Front } from '../../sim/Fronts';
import { cloudInks } from '../art/clouds';
import { BAYER_4 } from '../dither';

/** How far around the pixel its slope is measured. */
const STEP = 2;

/**
 * The clouds of a great storm from above, one pixel per tile: a relief of long streaks that wind
 * around the eye, lit from the north-west. It is worked out row by row, so that it can take several frames.
 */
export class Whorl {
  readonly side: number;
  readonly image: ImageData;
  private readonly pixels: Uint32Array;
  /** Height of the clouds; 0 = none. */
  private readonly heights: Float32Array;
  private row = 0;
  private turn = 0;
  private readonly inks = cloudInks.tempest();

  constructor(private readonly front: Front) {
    this.side = Math.ceil(front.length) * 2 + 1;
    this.image = new ImageData(this.side, this.side);
    this.pixels = new Uint32Array(this.image.data.buffer);
    this.heights = new Float32Array(this.side * this.side);
  }

  /** Paints on until the time is up. Returns whether the picture is complete. */
  paint(deadline: number): boolean {
    const { side, front } = this;
    if (this.row === 0) this.turn = front.swirl?.turn ?? 0;
    while (this.row < side * 2) {
      if (performance.now() >= deadline) return false;
      if (this.row < side) this.raise(this.row);
      else this.light(this.row - side);
      this.row++;
    }
    this.row = 0;
    return true;
  }

  private raise(y: number): void {
    const { side, front, heights, turn } = this;
    const { swirl } = front;
    if (!swirl) return;
    const middle = (side - 1) / 2;
    const dy = y - middle;
    for (let x = 0, p = y * side; x < side; x++, p++) {
      const dx = x - middle;
      const density = densityOf(front, dx, dy);
      if (density <= 0) {
        heights[p] = 0;
        continue;
      }
      // Streaks lie along the arms and get finer toward the eye.
      const far = Math.log(Math.hypot(dx, dy) / swirl.radius);
      const across = Math.atan2(dy, dx) * swirl.spin + CYCLONE.wound * far - turn;
      const streaks = Math.sin(across * 7 + Math.sin(far * 5 + front.seed) * 1.6) * 0.5 + Math.sin(across * 13 - far * 4 + front.seed) * 0.32 + Math.sin(across * 23 + far * 9) * 0.18;
      heights[p] = density * (1 + streaks * 0.3);
    }
  }

  private light(y: number): void {
    const { side, heights, pixels, inks } = this;
    for (let x = 0, p = y * side; x < side; x++, p++) {
      const { [p]: high } = heights;
      const grid = (BAYER_4[((y & 3) << 2) | (x & 3)] + 0.5) / 16;
      // Thin clouds fray, and between the arms one looks through.
      if (high < 0.04 + grid * 0.3) {
        pixels[p] = 0;
        continue;
      }
      const inside = x >= STEP && y >= STEP && x < side - STEP && y < side - STEP;
      const slope = inside ? heights[p + STEP * (side + 1)] - heights[p - STEP * (side + 1)] : 0;
      const step = Math.floor(1.3 + high * 3.1 + Math.max(-1.6, Math.min(1.6, slope * 4.5)) + grid);
      pixels[p] = inks[step < 0 ? 0 : step >= inks.length ? inks.length - 1 : step];
    }
  }
}
