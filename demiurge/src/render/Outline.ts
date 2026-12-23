import { BORDERS } from '../engine/config';

/** Points per piece of a border: only pieces in view are drawn. */
const PIECE = 48;

export interface BorderPiece {
  /** Kingdom the border belongs to. */
  readonly realm: number;
  readonly path: Path2D;
  /** Length of the line before this piece, so that the dashes go on without a break. */
  readonly offset: number;
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

/**
 * Turns the stepped edge around one kingdom into smooth closed curves. `loop` holds the middles of
 * the tile edges in walking order, the kingdom always on the right-hand side.
 */
export function smoothLoop(realm: number, loop: Float32Array, out: BorderPiece[]): void {
  const n = loop.length / 2;
  if (n < 4) return;
  let from: Float32Array = loop;
  let to: Float32Array = new Float32Array(loop.length);
  for (let pass = 0; pass < BORDERS.smooth; pass++) {
    for (let k = 0; k < n; k++) {
      const a = ((k + n - 1) % n) * 2;
      const b = ((k + 1) % n) * 2;
      to[k * 2] = (from[a] + from[k * 2] * 2 + from[b]) / 4;
      to[k * 2 + 1] = (from[a + 1] + from[k * 2 + 1] * 2 + from[b + 1]) / 4;
    }
    [from, to] = [to, from];
  }
  // A little inward, so that the lines of two neighbors run side by side.
  for (let k = 0; k < n; k++) {
    const a = ((k + n - 1) % n) * 2;
    const b = ((k + 1) % n) * 2;
    const dx = from[b] - from[a];
    const dy = from[b + 1] - from[a + 1];
    const long = Math.hypot(dx, dy) || 1;
    to[k * 2] = from[k * 2] - (dy / long) * BORDERS.inset;
    to[k * 2 + 1] = from[k * 2 + 1] + (dx / long) * BORDERS.inset;
  }
  let offset = 0;
  for (let start = 0; start < n; start += PIECE) {
    const path = new Path2D();
    const end = Math.min(n, start + PIECE);
    const length = offset;
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    // Through the middles of neighboring points, with the points as handles: round everywhere.
    for (let k = start; k <= end; k++) {
      const a = (k % n) * 2;
      const b = ((k + 1) % n) * 2;
      const mx = (to[a] + to[b]) / 2;
      const my = (to[a + 1] + to[b + 1]) / 2;
      if (k === start) path.moveTo(mx, my);
      else path.quadraticCurveTo(to[a], to[a + 1], mx, my);
      if (k < end) offset += Math.hypot(to[b] - to[a], to[b + 1] - to[a + 1]);
      x0 = Math.min(x0, mx);
      y0 = Math.min(y0, my);
      x1 = Math.max(x1, mx);
      y1 = Math.max(y1, my);
    }
    out.push({ realm, path, offset: length, x0, y0, x1, y1 });
  }
}

/**
 * Walks around every region of `at` that belongs to a kingdom. Sides of a tile are numbered
 * north, east, south, west; walking clockwise keeps the land on the right.
 */
export function traceLoops(w: number, h: number, at: (x: number, y: number) => number, visit: (realm: number, loop: Float32Array) => void, seen: Uint8Array, row: number): void {
  for (let x = 0; x < w; x++) {
    const realm = at(x, row);
    if (realm === 0 || at(x, row - 1) === realm || (seen[row * w + x] & 1) !== 0) continue;
    const points: number[] = [];
    let cx = x;
    let cy = row;
    let side = 0;
    do {
      if (side === 0) seen[cy * w + cx] |= 1;
      points.push(cx + MID_X[side], cy + MID_Y[side]);
      // The tile ahead on the same edge, and the one diagonally outside of it.
      const ax = cx + ALONG_X[side];
      const ay = cy + ALONG_Y[side];
      const ox = ax + OUT_X[side];
      const oy = ay + OUT_Y[side];
      const ahead = at(ax, ay) === realm;
      if (ahead && at(ox, oy) === realm) {
        cx = ox;
        cy = oy;
        side = (side + 3) & 3;
      } else if (ahead) {
        cx = ax;
        cy = ay;
      } else side = (side + 1) & 3;
    } while ((cx !== x || cy !== row || side !== 0) && points.length < 4 * w * h);
    visit(realm, Float32Array.from(points));
  }
}

const MID_X = [0.5, 1, 0.5, 0];
const MID_Y = [0, 0.5, 1, 0.5];
const ALONG_X = [1, 0, -1, 0];
const ALONG_Y = [0, 1, 0, -1];
const OUT_X = [0, 1, 0, -1];
const OUT_Y = [-1, 0, 1, 0];
