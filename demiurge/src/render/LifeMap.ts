import { LIFE_MAP } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { STATE } from '../sim/Creatures';
import type { Pixel } from './Palette';

/** Smoothed heat map of where animals are, on its own small canvas, refreshed twice a second. */
export class LifeMap {
  readonly canvas = document.createElement('canvas');
  private readonly ctx = this.canvas.getContext('2d') as CanvasRenderingContext2D;
  private image = new ImageData(1, 1);
  private pixels = new Uint32Array(1);
  /** What is shown, what is counted, and room for blurring. */
  private shown = new Float32Array(1);
  private counted = new Float32Array(1);
  private spare = new Float32Array(1);
  private sinceMs = Infinity;

  /** `color` maps 0..1 to a pixel. */
  constructor(private readonly color: (liveliness: number) => Pixel) {}

  begin(sim: Sim | null): void {
    this.sinceMs = Infinity;
    if (!sim) return;
    const w = Math.ceil(sim.world.w / LIFE_MAP.cell);
    const h = Math.ceil(sim.world.h / LIFE_MAP.cell);
    this.canvas.width = w;
    this.canvas.height = h;
    this.image = new ImageData(w, h);
    this.pixels = new Uint32Array(this.image.data.buffer);
    this.shown = new Float32Array(w * h);
    this.counted = new Float32Array(w * h);
    this.spare = new Float32Array(w * h);
  }

  /** Forgets the past, so that the next picture is the present. */
  open(): void {
    this.sinceMs = Infinity;
  }

  update(sim: Sim, dtMs: number): void {
    this.sinceMs += dtMs;
    if (this.sinceMs < LIFE_MAP.refreshMs) return;
    const blend = this.sinceMs === Infinity ? 1 : LIFE_MAP.blend;
    this.sinceMs = 0;
    this.count(sim);
    for (let n = 0; n < LIFE_MAP.blur; n++) this.blur();
    const { shown, counted, pixels } = this;
    for (let k = 0; k < shown.length; k++) {
      shown[k] += (counted[k] - shown[k]) * blend;
      // The root makes single animals visible next to large herds.
      pixels[k] = this.color(Math.min(1, Math.sqrt(shown[k] / LIFE_MAP.full)));
    }
    this.ctx.putImageData(this.image, 0, 0);
  }

  private count(sim: Sim): void {
    const { count, alive, state, x, y } = sim.animals.pool;
    const { counted } = this;
    const { width } = this.canvas;
    counted.fill(0);
    for (let i = 0; i < count; i++) {
      if (alive[i] === 0 || state[i] === STATE.dead) continue;
      counted[((y[i] / LIFE_MAP.cell) | 0) * width + ((x[i] / LIFE_MAP.cell) | 0)]++;
    }
  }

  /** One 3×3 box blur in two passes. */
  private blur(): void {
    const { counted, spare } = this;
    const { width: w, height: h } = this.canvas;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const k = y * w + x;
        spare[k] = (counted[x > 0 ? k - 1 : k] + counted[k] + counted[x < w - 1 ? k + 1 : k]) / 3;
      }
    }
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const k = y * w + x;
        counted[k] = (spare[y > 0 ? k - w : k] + spare[k] + spare[y < h - 1 ? k + w : k]) / 3;
      }
    }
  }
}
