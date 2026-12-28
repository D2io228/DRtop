import type { FrameView } from '../Renderer';

/** Cells of a coarse picture, from (x0, y0) up to (x1, y1). */
export interface Extent {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/**
 * The part of the view in which a coarse picture shows anything at all, one cell wider on each side. What lies
 * elsewhere in the world shall cost nothing. `pixels` are RGBA in one number. Returns false if there is nothing.
 */
export function extentIn(pixels: Uint32Array, cols: number, rows: number, cell: number, view: FrameView, out: Extent): boolean {
  const left = Math.max(0, Math.floor(view.x0 / cell) - 1);
  const top = Math.max(0, Math.floor(view.y0 / cell) - 1);
  const right = Math.min(cols, Math.ceil(view.x1 / cell) + 1);
  const bottom = Math.min(rows, Math.ceil(view.y1 / cell) + 1);
  let [x0, y0, x1, y1] = [cols, rows, -1, -1];
  for (let y = top; y < bottom; y++) {
    for (let x = left; x < right; x++) {
      if (pixels[y * cols + x] >>> 24 < 3) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  if (x1 < 0) return false;
  out.x0 = Math.max(0, x0 - 1);
  out.y0 = Math.max(0, y0 - 1);
  out.x1 = Math.min(cols, x1 + 2);
  out.y1 = Math.min(rows, y1 + 2);
  return true;
}
