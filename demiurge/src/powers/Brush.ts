import { BRUSH } from '../engine/config';
import type { World } from '../world/World';

export type BrushShape = 'circle' | 'square';
const MAX_TILES = BRUSH.max * BRUSH.max;

/** Is the tile whose center is (dx, dy) away from the middle part of the brush? */
function covers(size: number, shape: BrushShape, dx: number, dy: number): boolean {
  if (shape === 'square') return Math.abs(dx) < size / 2 && Math.abs(dy) < size / 2;
  // A little less than the full radius: round, without single tiles sticking out.
  const r = size / 2 - (size > 2 ? 0.1 : 0);
  return dx * dx + dy * dy <= r * r + 1e-6;
}

/** Size, shape and strength, and the tiles under the brush where it was last placed. */
export class Brush {
  size: number = BRUSH.initial;
  shape: BrushShape = 'circle';
  strength: number = BRUSH.initialStrength;
  /** Middle, snapped so that the brush always covers whole tiles. */
  x = 0;
  y = 0;
  count = 0;
  readonly tiles = new Int32Array(MAX_TILES);
  /** 1 in the middle, falling smoothly to almost 0 at the rim. */
  readonly weight = new Float32Array(MAX_TILES);

  /** Odd sizes have a tile in their middle, even ones a corner. */
  place(world: World, x: number, y: number): void {
    const { size, shape, tiles, weight } = this;
    const odd = size % 2 === 1;
    const cx = odd ? Math.floor(x) + 0.5 : Math.round(x);
    const cy = odd ? Math.floor(y) + 0.5 : Math.round(y);
    this.x = cx;
    this.y = cy;
    const half = size / 2;
    const reach = half + 0.5;
    let n = 0;
    for (let ty = Math.max(0, Math.round(cy - half)); ty < Math.min(world.h, Math.round(cy + half)); ty++) {
      for (let tx = Math.max(0, Math.round(cx - half)); tx < Math.min(world.w, Math.round(cx + half)); tx++) {
        const dx = tx + 0.5 - cx;
        const dy = ty + 0.5 - cy;
        if (!covers(size, shape, dx, dy)) continue;
        const d = shape === 'square' ? Math.max(Math.abs(dx), Math.abs(dy)) : Math.sqrt(dx * dx + dy * dy);
        tiles[n] = ty * world.w + tx;
        weight[n++] = 0.5 + 0.5 * Math.cos((Math.PI * d) / reach);
      }
    }
    this.count = n;
  }
}

/**
 * Corners of the outline in tiles relative to the middle, clockwise. Walked edge by edge, so the
 * dashes of the preview run around the brush without a jump.
 */
export function outline(size: number, shape: BrushShape): Array<[x: number, y: number]> {
  const half = size / 2;
  const has = (x: number, y: number): boolean => covers(size, shape, x + 0.5 - half, y + 0.5 - half);
  const next = new Map<string, [number, number]>();
  const link = (x0: number, y0: number, x1: number, y1: number): void => {
    next.set(`${x0},${y0}`, [x1, y1]);
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!has(x, y)) continue;
      if (!has(x, y - 1)) link(x, y, x + 1, y);
      if (!has(x + 1, y)) link(x + 1, y, x + 1, y + 1);
      if (!has(x, y + 1)) link(x + 1, y + 1, x, y + 1);
      if (!has(x - 1, y)) link(x, y + 1, x, y);
    }
  }
  const [start] = next.keys();
  const corners: Array<[number, number]> = [];
  let at = start;
  let heading = '';
  do {
    const [x, y] = at.split(',').map(Number);
    const to = next.get(at);
    if (!to) break;
    const direction = `${to[0] - x},${to[1] - y}`;
    if (direction !== heading) corners.push([x - half, y - half]);
    heading = direction;
    at = `${to[0]},${to[1]}`;
  } while (at !== start);
  return corners;
}
