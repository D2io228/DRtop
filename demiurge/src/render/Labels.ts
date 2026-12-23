import { HIGHLIGHT, INK, LABELS, type RampId } from '../engine/config';
import { ramp } from './Palette';
import type { FrameView } from './Renderer';

interface Label {
  picture: HTMLCanvasElement;
  x: number;
  y: number;
  ageMs: number;
}
const CACHE = 48;
/** The page's title font; a plain one until it has arrived. */
const FONT = "'Pixelify Sans', ui-monospace, monospace";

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
    // The font's "fi" ligature reads as another letter; a zero-width non-joiner keeps both apart.
    const text = words.replace(/f(?=[fil])/g, 'f\u200c');
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
    const size = Math.round(LABELS.size * this.scale);
    const edge = Math.max(1, Math.round(1.5 * this.scale));
    const font = `600 ${size}px ${FONT}`;
    ctx.font = font;
    canvas.width = Math.ceil(ctx.measureText(text).width) + edge * 4;
    canvas.height = Math.ceil(size * 1.4) + edge * 2;
    ctx.font = font;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = INK;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) ctx.fillText(text, edge * 2 + dx * edge, canvas.height / 2 + dy * edge);
    }
    ctx.fillStyle = color === 'wool' ? HIGHLIGHT : ramp(color).hex[3];
    ctx.fillText(text, edge * 2, canvas.height / 2);
    this.pictures.set(key, canvas);
    return canvas;
  }
}
