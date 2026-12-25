import { footing, stride } from '../civ/Routes';
import { passable } from '../sim/Ground';
import { DX, DY, type World } from '../world/World';

/** Tiles around a city that are looked at. */
const REACH = 60;
const SIDE = REACH * 2 + 1;
/** Straight steps before diagonal ones, so that ways do not zigzag. */
const TURNS = [0, 2, 4, 6, 1, 3, 5, 7];

/** Looks for ways around one city and into it, past walls, houses and shut gates. */
export class Scout {
  /** Per cell the one from which it was reached, + 1. */
  private readonly from = new Int32Array(SIDE * SIDE);
  private readonly queue = new Int32Array(SIDE * SIDE);

  /** The tiles of the shortest way on foot from one of them to the first that is wanted; null = there is none near (cx, cy). */
  way(world: World, start: number, cx: number, cy: number, wanted: (x: number, y: number) => boolean): number[] | null {
    const { from, queue } = this;
    const { w } = world;
    const x0 = Math.floor(cx) - REACH;
    const y0 = Math.floor(cy) - REACH;
    const [sx, sy] = [(start % w) - x0, ((start / w) | 0) - y0];
    if (start < 0 || sx < 0 || sy < 0 || sx >= SIDE || sy >= SIDE) return null;
    from.fill(0);
    let head = 0;
    let tail = 0;
    queue[tail++] = sy * SIDE + sx;
    from[queue[0]] = queue[0] + 1;
    while (head < tail) {
      const cell = queue[head++];
      const x = (cell % SIDE) + x0;
      const y = ((cell / SIDE) | 0) + y0;
      if (wanted(x, y)) return this.back(w, cell, x0, y0);
      for (let k = 0; k < 8; k++) {
        const d = TURNS[k];
        const [nx, ny] = [x + DX[d], y + DY[d]];
        const [px, py] = [nx - x0, ny - y0];
        if (px < 0 || py < 0 || px >= SIDE || py >= SIDE || !world.inside(nx, ny)) continue;
        const next = py * SIDE + px;
        if (from[next] !== 0 || !passable(world, ny * w + nx, false)) continue;
        if (k >= 4 && !(passable(world, y * w + nx, false) && passable(world, ny * w + x, false))) continue;
        from[next] = cell + 1;
        queue[tail++] = next;
      }
    }
    return null;
  }

  private back(w: number, last: number, x0: number, y0: number): number[] {
    const tiles: number[] = [];
    for (let cell = last; ; cell = this.from[cell] - 1) {
      tiles.push((((cell / SIDE) | 0) + y0) * w + (cell % SIDE) + x0);
      if (this.from[cell] === cell + 1) return tiles.reverse();
    }
  }
}

/** Marks one tile apart along these tiles, for a banner or a wheel to follow. */
export function trail(world: World, tiles: readonly number[]): Float32Array {
  const marks: number[] = [];
  for (const i of tiles) marks.push((i % world.w) + 0.5, ((i / world.w) | 0) + 0.5);
  return stride(world, marks);
}

export { footing };
