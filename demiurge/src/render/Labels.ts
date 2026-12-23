import { HIGHLIGHT, LABELS, type RampId } from '../engine/config';
import { ramp } from './Palette';
import { writeText } from './PixelText';
import type { FrameView } from './Renderer';

interface Label {
  picture: HTMLCanvasElement;
  x: number;
  y: number;
  ageMs: number;
}
const CACHE = 48;

/** Short words that rise from a place on the map: "Wildfire!", "+8 Sheep". */
export class Labels {
  private readonly live: Label[] = [];
  private readonly pictures = new Map<string, HTMLCanvasElement>();
  private scale = 1;

  clear(): void {
    this.live.length = 0;
  }

  add(text: string, x: number, y: number, color: RampId = 'gold'): void {
    if (this.live.length >= LABELS.max) this.live.shift();
    this.live.push({ picture: this.picture(text, color), x, y, ageMs: 0 });
  }

  update(dtMs: number): void {
    const { live } = this;
    for (let k = live.length - 1; k >= 0; k--) {
      live[k].ageMs += dtMs;
      if (live[k].ageMs >= LABELS.lifeMs) live.splice(k, 1);
    }
  }

  draw(ctx: CanvasRenderingContext2D, view: FrameView): void {
    if (this.scale !== view.scale) {
      this.scale = view.scale;
      this.pictures.clear();
    }
    for (const { picture, x, y, ageMs } of this.live) {
      const t = ageMs / LABELS.lifeMs;
      ctx.globalAlpha = t < 0.6 ? 1 : (1 - t) / 0.4;
      const rise = (1 - (1 - t) ** 2) * LABELS.rise * view.scale;
      const left = Math.round(view.ox + x * view.ppt - picture.width / 2);
      ctx.drawImage(picture, left, Math.round(view.oy + y * view.ppt - picture.height - rise));
    }
    ctx.globalAlpha = 1;
  }

  private picture(words: string, color: RampId): HTMLCanvasElement {
    const key = `${color} ${words}`;
    const ready = this.pictures.get(key);
    if (ready) return ready;
    if (this.pictures.size >= CACHE) this.pictures.clear();
    const canvas = writeText(words, Math.round(LABELS.size * this.scale), color === 'wool' ? HIGHLIGHT : ramp(color).hex[3], this.scale);
    this.pictures.set(key, canvas);
    return canvas;
  }
}
