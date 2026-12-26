import { BAYER_4 } from './dither';

/** A color of light, channels 0..1. */
export type Light = readonly [r: number, g: number, b: number];

/** Less than this is dark. */
const NOTHING = 1 / 64;
const THRESHOLDS = Float32Array.from(BAYER_4, (v) => (v + 0.5) / 16);

/** Adds up light on a square of pixels and turns it into a picture with visible rings, like every glow of the game. */
export class LightBuffer {
  private readonly r: Float32Array;
  private readonly g: Float32Array;
  private readonly b: Float32Array;
  /** Rows and columns that have got any light. */
  private x0 = 0;
  private y0 = 0;
  private x1 = 0;
  private y1 = 0;

  constructor(readonly side: number) {
    this.r = new Float32Array(side * side);
    this.g = new Float32Array(side * side);
    this.b = new Float32Array(side * side);
    this.clear();
  }

  get isEmpty(): boolean {
    return this.x1 <= this.x0;
  }

  clear(): void {
    if (!this.isEmpty) {
      this.r.fill(0);
      this.g.fill(0);
      this.b.fill(0);
    }
    this.x0 = this.y0 = this.side;
    this.x1 = this.y1 = 0;
  }

  /** A pool of light around a place: `up` and `down` = how far it reaches north and south. */
  pool(x: number, y: number, wide: number, up: number, down: number, light: Light, strength: number): void {
    const { side, r, g, b } = this;
    const px0 = Math.max(0, Math.floor(x - wide));
    const px1 = Math.min(side, Math.ceil(x + wide));
    const py0 = Math.max(0, Math.floor(y - up));
    const py1 = Math.min(side, Math.ceil(y + down));
    if (px0 >= px1 || py0 >= py1) return;
    this.touch(px0, py0, px1, py1);
    const [lr, lg, lb] = light;
    for (let py = py0; py < py1; py++) {
      const dy = (py + 0.5 - y) / (py + 0.5 < y ? up : down);
      const middle = 1 - dy * dy;
      if (middle <= 0) continue;
      // Only the part of the row that lies inside the ellipse.
      const half = Math.sqrt(middle) * wide;
      const end = Math.min(px1, Math.ceil(x + half - 0.5));
      for (let px = Math.max(px0, Math.ceil(x - half - 0.5)), i = py * side + px; px < end; px++, i++) {
        const dx = (px + 0.5 - x) / wide;
        const left = middle - dx * dx;
        const add = left * left * strength;
        r[i] += lr * add;
        g[i] += lg * add;
        b[i] += lb * add;
      }
    }
  }

  /** One pixel that is at least this bright. */
  dot(x: number, y: number, light: Light, strength: number): void {
    const { side } = this;
    if (x < 0 || y < 0 || x >= side || y >= side) return;
    this.touch(x, y, x + 1, y + 1);
    const i = y * side + x;
    this.r[i] = Math.max(this.r[i], light[0] * strength);
    this.g[i] = Math.max(this.g[i], light[1] * strength);
    this.b[i] = Math.max(this.b[i], light[2] * strength);
  }

  /**
   * Writes the light in steps: `falling` = pure colors that cover what is there the more, the stronger the
   * light is; otherwise colors to be added to what is there.
   */
  write(out: Uint32Array, bands: number, falling: boolean): void {
    const { side, r, g, b } = this;
    const step = 255 / bands;
    out.fill(0);
    for (let y = this.y0; y < this.y1; y++) {
      const row = (y & 3) << 2;
      for (let x = this.x0, i = y * side + this.x0; x < this.x1; x++, i++) {
        let most = r[i];
        if (g[i] > most) most = g[i];
        if (b[i] > most) most = b[i];
        if (most < NOTHING) continue;
        const band = (most * bands + THRESHOLDS[row | (x & 3)]) | 0;
        if (band === 0) continue;
        const share = band >= bands ? 255 : (band * step) | 0;
        const k = (falling ? 255 : share) / most;
        out[i] = ((falling ? share : 255) << 24) | ((b[i] * k) << 16) | ((g[i] * k) << 8) | (r[i] * k);
      }
    }
  }

  private touch(x0: number, y0: number, x1: number, y1: number): void {
    if (x0 < this.x0) this.x0 = x0;
    if (y0 < this.y0) this.y0 = y0;
    if (x1 > this.x1) this.x1 = x1;
    if (y1 > this.y1) this.y1 = y1;
  }
}
