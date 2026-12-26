import { BOAT_LOOK, NP_NEAR, SAILING } from '../engine/config';
import { hash2 } from '../engine/Rng';
import { SLANT } from './art/shipwright';
import { ramp } from './Palette';
import type { FrameView } from './Renderer';

const { marks: MOST, crowd: CROWD, every: EVERY, lasts: LASTS, widens: WIDENS } = BOAT_LOOK;
const FOAM = ramp('foam').hex;
/** Steps in which a mark fades. */
const STEPS = 5;

/** Foam on the water behind everything that sails: a ring of marks that drift apart and dissolve. */
export class Wakes {
  /** Seconds of visual time; stands still while the world does. */
  clock = 0;
  private readonly x = new Float32Array(MOST);
  private readonly y = new Float32Array(MOST);
  /** Across the way it went, half the width of the stern in it. */
  private readonly ax = new Float32Array(MOST);
  private readonly ay = new Float32Array(MOST);
  private readonly born = new Float32Array(MOST).fill(-Infinity);
  private readonly force = new Float32Array(MOST);
  private next = 0;
  /** The marks in view, and in which step of fading each of them is. */
  private readonly seen = new Uint16Array(MOST);
  private readonly fade = new Uint8Array(MOST);
  /** Where each boat left its last mark. */
  private readonly lastX = new Float32Array(SAILING.most).fill(NaN);
  private readonly lastY = new Float32Array(SAILING.most).fill(NaN);

  begin(): void {
    this.clock = 0;
    this.next = 0;
    this.born.fill(-Infinity);
    this.lastX.fill(NaN);
  }

  /** Boat `b` has its stern here; `wide` = half its width in tiles. */
  trail(b: number, x: number, y: number, dir: number, wide: number, force: number): void {
    const dx = x - this.lastX[b];
    const dy = y - this.lastY[b];
    const d = dx * dx + dy * dy;
    if (d < EVERY * EVERY) return;
    this.lastX[b] = x;
    this.lastY[b] = y;
    // The first time, and after a leap, there is nothing behind it yet.
    if (!(d < 4) || force <= 0) return;
    const k = this.next;
    this.next = (k + 1) % MOST;
    this.x[k] = x;
    this.y[k] = y;
    this.ax[k] = -Math.sin(dir) * wide;
    this.ay[k] = Math.cos(dir) * wide * SLANT;
    this.force[k] = force;
    this.born[k] = this.clock;
  }

  /** Finds the marks in view; returns how many there are. */
  private look({ x0, x1, y0, y1 }: FrameView): number {
    const { x, y, born, clock, seen, fade } = this;
    let n = 0;
    for (let k = 0; k < MOST; k++) {
      const age = (clock - born[k]) / LASTS;
      if (age >= 1 || x[k] < x0 - 1 || x[k] > x1 + 1 || y[k] < y0 - 1 || y[k] > y1 + 1) continue;
      seen[n] = k;
      fade[n++] = age * STEPS;
    }
    return n;
  }

  /** Straight onto the canvas: water lies below everything that stands. */
  draw(ctx: CanvasRenderingContext2D, view: FrameView): void {
    const { x, y, ax, ay, born, force, clock, seen, fade } = this;
    const solid = ctx.globalAlpha;
    const px = Math.max(1, Math.round(view.ppt / NP_NEAR));
    const { ox, oy, ppt } = view;
    const n = this.look(view);
    // Where a whole fleet stirs up the sea nobody counts the bubbles.
    const thin = (256 * CROWD) / Math.max(1, n);
    for (let step = 0; step < STEPS; step++) {
      ctx.fillStyle = FOAM[step === 0 ? 4 : step < 3 ? 3 : 2];
      ctx.globalAlpha = solid * (0.9 - step * 0.15);
      for (let m = 0; m < n; m++) {
        if (fade[m] !== step) continue;
        const k = seen[m];
        const age = (clock - born[k]) / LASTS;
        const roll = hash2(k, Math.floor(born[k] * 7), 71);
        if (((roll >> 20) & 255) >= thin) continue;
        // It dissolves spot by spot.
        const left = force[k] * (1.3 - age) * 255;
        const wide = 0.7 + (age * LASTS * WIDENS) / Math.max(0.2, Math.hypot(ax[k], ay[k]));
        for (let side = -1; side <= 1; side += 2) {
          // Two crests to each side, the outer one thinner, both a little ragged.
          for (let crest = 0; crest < 2; crest++) {
            const spot = roll >> ((side + 1) * 2 + crest * 7);
            if ((spot & 255) * (1 + crest * 0.9) > left) continue;
            const away = side * wide * (crest === 0 ? 1 : 1.32) + ((spot >> 4) & 3) * 0.05;
            const along = (((spot >> 2) & 7) - 3.5) * 0.09;
            const sx = Math.round(ox + (x[k] + ax[k] * away + ay[k] * along) * ppt);
            const sy = Math.round(oy + (y[k] + ay[k] * away - ax[k] * along) * ppt);
            ctx.fillRect(sx, sy, step < 3 && crest === 0 ? px * 2 : px, px);
          }
        }
        // The water boils right behind the stern.
        if (step > 1) continue;
        const boil = ((roll >> 12) & 15) / 11 - 0.68;
        ctx.fillRect(Math.round(ox + (x[k] + ax[k] * boil) * ppt), Math.round(oy + (y[k] + ay[k] * boil) * ppt), step === 0 ? px * 2 : px, px);
      }
    }
    ctx.globalAlpha = solid;
  }
}
