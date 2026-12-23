import { FRAME } from './art/poses';
import { sprites } from './Sprites';

/** One picture in the gallery; `sprite` picks the frame of its animation. */
export interface Cell {
  /** Size in art pixels. */
  w: number;
  h: number;
  label: string;
  draw(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number, time: number): void;
}

export function sprite(label: string, w: number, h: number, pick: (time: number) => number): Cell {
  return {
    w, h, label,
    draw: (ctx, x, y, scale, time) => {
      ctx.save();
      ctx.translate(x, y);
      sprites().atlas.stamp(ctx, pick(time), w / 2, h - 3, scale);
      ctx.restore();
    },
  };
}

/** A cell for pixels that are not in the atlas. */
export function still(label: string, w: number, h: number, pixels: Uint32Array, room: { w: number; h: number } = { w, h }): Cell {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const image = new ImageData(w, h);
  new Uint32Array(image.data.buffer).set(pixels);
  canvas.getContext('2d')?.putImageData(image, 0, 0);
  return { ...room, label, draw: (ctx, x, y, scale) => ctx.drawImage(canvas, x, y, w * scale, h * scale) };
}

export const MOTIONS = [
  ['idle', FRAME.idle, 2, 1.7], ['walk', FRAME.walk, 4, 6], ['run', FRAME.run, 4, 10], ['eat', FRAME.eat, 2, 3],
  ['sleep', FRAME.sleep, 1, 1], ['tumble', FRAME.tipped, 3, 5],
] as const;
