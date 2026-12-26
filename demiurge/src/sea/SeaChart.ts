import { SAILING } from '../engine/config';
import { DX, DY, type World } from '../world/World';

/** Farthest shore that matters, in cells. */
const OPEN = 6;

/** Can a hull float on this tile? Piers stand in the way. */
export const floats = (world: World, i: number): boolean => i >= 0 && world.isDeep(i) && world.building[i] === 0;

/** One state of the water: which cells are open, how far each is from the shore, and which belong together. */
export class Chart {
  readonly open: Uint8Array;
  /** Cells to the nearest shore, up to OPEN; 0 = no way through. */
  readonly room: Uint8Array;
  /** Number of the water a cell belongs to, 0 = none, and cells per water. */
  readonly body: Uint16Array;
  readonly sizes: number[] = [0];

  constructor(size: number) {
    this.open = new Uint8Array(size);
    this.room = new Uint8Array(size);
    this.body = new Uint16Array(size);
  }
}

/** Looks at every tile, measures the way to the shore, and finds out which waters belong together, in slices. `queue` = room for every cell. */
export function* drawChart(world: World, cols: number, rows: number, queue: Int32Array): Generator<void, Chart> {
  const size = cols * rows;
  const chart = new Chart(size);
  const { open, room, body, sizes } = chart;
  let work = 0;
  for (let cy = 0; cy < rows; cy++) {
    for (let cx = 0; cx < cols; cx++) open[cy * cols + cx] = isOpen(world, cx, cy) ? 1 : 0;
    if ((work += cols) < SAILING.survey) continue;
    work = 0;
    yield;
  }
  // From the shores outward, ring by ring.
  let tail = 0;
  for (let i = 0; i < size; i++) {
    if (open[i] === 0) continue;
    const x = i % cols;
    const y = (i / cols) | 0;
    let shore = false;
    for (let d = 0; d < 8 && !shore; d++) {
      const nx = x + DX[d];
      const ny = y + DY[d];
      // The edge of the world is no shore, but nobody hugs it.
      shore = nx < 0 || ny < 0 || nx >= cols || ny >= rows || open[ny * cols + nx] === 0;
    }
    if (shore) {
      room[i] = 1;
      queue[tail++] = i;
    } else room[i] = OPEN;
    if (++work < SAILING.survey) continue;
    work = 0;
    yield;
  }
  for (let head = 0; head < tail; head++) {
    const i = queue[head];
    if (room[i] < OPEN - 1) {
      const x = i % cols;
      const y = (i / cols) | 0;
      for (let d = 0; d < 8; d++) {
        const nx = x + DX[d];
        const ny = y + DY[d];
        if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
        const j = ny * cols + nx;
        if (open[j] === 0 || room[j] !== OPEN) continue;
        room[j] = room[i] + 1;
        queue[tail++] = j;
      }
    }
    if (++work < SAILING.survey) continue;
    work = 0;
    yield;
  }
  for (let i = 0; i < size; i++) {
    if (open[i] === 0 || body[i] !== 0) continue;
    const id = sizes.length;
    if (id > 0xffff) break;
    let end = 0;
    queue[end++] = i;
    body[i] = id;
    for (let head = 0; head < end; head++) {
      const at = queue[head];
      const x = at % cols;
      const y = (at / cols) | 0;
      for (let d = 0; d < 8; d += 2) {
        const nx = x + DX[d];
        const ny = y + DY[d];
        if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
        const j = ny * cols + nx;
        if (open[j] === 0 || body[j] !== 0) continue;
        body[j] = id;
        queue[end++] = j;
      }
      if (++work < SAILING.survey) continue;
      work = 0;
      yield;
    }
    sizes.push(end);
  }
  return chart;
}

/** All of its tiles are deep, and nothing stands in them. */
function isOpen(world: World, cx: number, cy: number): boolean {
  for (let y = cy * SAILING.cell; y < (cy + 1) * SAILING.cell; y++) {
    for (let x = cx * SAILING.cell; x < (cx + 1) * SAILING.cell; x++) if (!floats(world, y * world.w + x)) return false;
  }
  return true;
}
