import { INK } from '../engine/config';

/** The page's title font; a plain one until it has arrived. */
const FONT = "'Pixelify Sans', ui-monospace, monospace";

/** Words in the pixel font with a dark outline, as a picture. Size in device pixels. */
export function writeText(words: string, size: number, color: string, scale: number): HTMLCanvasElement {
  // The font's "fi" ligature reads as another letter; a zero-width non-joiner keeps both apart.
  const text = words.replace(/f(?=[fil])/g, 'f\u200c');
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  const edge = Math.max(1, Math.round(1.5 * scale));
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
  ctx.fillStyle = color;
  ctx.fillText(text, edge * 2, canvas.height / 2);
  return canvas;
}

/** Whether the title font is there; pictures made before need to be made again. */
export const fontReady = (): boolean => document.fonts.check(`16px ${FONT}`);
