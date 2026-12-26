import type { RampId } from '../engine/config';
import { BAYER_4 } from './dither';
import { hexToPixel, mixHex, ramp } from './Palette';
import type { FrameView } from './Renderer';

/** Native pixels across a light. */
const SIDE = 48;
/** Light fades in visible rings, like everything else drawn by hand. */
const BANDS = 7;

/** Light on the ground is paler than its source, and reaches farther than the glow in the air. */
const PALE = 0.55;
const FALLS = { reach: 1.7, gain: 3.2 } as const;

/** Something that shines at night. */
export interface LightSource {
  /** Called twice per frame: while `Glow.falls`, for the light that it throws on things, and then for its own glow. */
  shine(ctx: CanvasRenderingContext2D, view: FrameView): void;
}

/** Round lights, baked once per color and added on top of the picture. */
export class Glow {
  /** Lights are laid over the darkness of the night right now, not on the picture. */
  falls = false;
  private readonly baked = new Map<string, HTMLCanvasElement>();

  /** Before and after a batch of lights. */
  open(ctx: CanvasRenderingContext2D): void {
    ctx.globalCompositeOperation = this.falls ? 'source-over' : 'lighter';
  }

  close(ctx: CanvasRenderingContext2D): void {
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }

  /** `radius` in tiles. */
  draw(ctx: CanvasRenderingContext2D, view: FrameView, color: RampId, x: number, y: number, radius: number, alpha: number): void {
    const cx = view.ox + x * view.ppt;
    const cy = view.oy + y * view.ppt;
    const r = Math.max(2, radius * view.ppt * (this.falls ? FALLS.reach : 1));
    if (cx + r < 0 || cy + r < 0 || cx - r > view.width || cy - r > view.height) return;
    ctx.globalAlpha = Math.min(1, alpha * (this.falls ? FALLS.gain : 1));
    const s = Math.round(r * 2);
    ctx.drawImage(this.sprite(color), Math.round(cx - r), Math.round(cy - r), s, s);
  }

  private sprite(color: RampId): HTMLCanvasElement {
    const key = this.falls ? `${color} falls` : color;
    const ready = this.baked.get(key);
    if (ready) return ready;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIDE;
    const data = new ImageData(SIDE, SIDE);
    const pixels = new Uint32Array(data.data.buffer);
    const [middle, light] = this.falls ? [2, 3].map((k) => hexToPixel(mixHex(ramp(color).hex[k], '#ffffff', PALE))) : ramp(color).pixels.slice(2, 4);
    for (let y = 0; y < SIDE; y++) {
      for (let x = 0; x < SIDE; x++) {
        const d = Math.hypot(x + 0.5 - SIDE / 2, y + 0.5 - SIDE / 2) / (SIDE / 2);
        if (d >= 1) continue;
        const level = (1 - d) ** 1.7 * BANDS + (BAYER_4[((y & 3) << 2) | (x & 3)] + 0.5) / 16 - 0.5;
        const band = Math.floor(level + 0.5);
        if (band <= 0) continue;
        const base = band > BANDS * 0.7 ? light : middle;
        pixels[y * SIDE + x] = ((base & 0xffffff) | (Math.round((Math.min(band, BANDS) / BANDS) * 255) << 24)) >>> 0;
      }
    }
    canvas.getContext('2d')?.putImageData(data, 0, 0);
    this.baked.set(key, canvas);
    return canvas;
  }
}
