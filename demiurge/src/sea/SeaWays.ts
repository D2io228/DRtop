import { SAILING } from '../engine/config';
import { DX, DY, type World } from '../world/World';
import { Chart, drawChart } from './SeaChart';

/** The way to one place at sea from everywhere on the same water: cost per cell of the sea map, 0 = no way. */
export interface Course {
  readonly goal: number;
  readonly far: Uint16Array;
  /** All cells have been reached. */
  ready: boolean;
  used: number;
}

const STRAIGHT = 2;
const DIAGONAL = 3;
/** Buckets of the search: more than the dearest step costs. */
const BUCKETS = 16;
/** Straight steps before diagonal ones, so that ways do not zigzag. */
const TURNS = [0, 2, 4, 6, 1, 3, 5, 7];
/** Cells a straight reach may cover when a way is smoothed. */
const REACH = 40;

/**
 * The map of the seas in cells of a few tiles, and the ways over it. Everything that takes long is
 * done in slices of a fixed number of cells per tick, so that it costs little and comes out the
 * same every time. Trade ships and warships ask here as well.
 */
export class SeaWays {
  cols = 0;
  rows = 0;
  /** Counts the maps: whoever keeps a cell or a way looks whether it is still true. */
  version = 0;
  private chart = new Chart(0);
  private readonly courses = new Map<number, Course>();
  private queue = new Int32Array(0);
  /** The new map, and the way, that are being worked out. */
  private survey: Generator<void, Chart> | null = null;
  private stale = false;
  private readonly wanted: Course[] = [];
  private readonly buckets: number[][] = Array.from({ length: BUCKETS }, () => []);
  private cost = 0;
  private at = 0;
  private waiting = 0;
  private now = 0;
  private readonly cells: number[] = [];

  /** A new world: its map is ready at once. */
  begin(world: World): void {
    this.cols = Math.floor(world.w / SAILING.cell);
    this.rows = Math.floor(world.h / SAILING.cell);
    this.queue = new Int32Array(this.cols * this.rows);
    this.forget();
    this.survey = drawChart(world, this.cols, this.rows, this.queue);
    this.stale = false;
    while (this.survey) this.draw();
  }

  /** The waters have changed: a new map is drawn over the next ticks, the old one serves until then. */
  outdated(): void {
    this.stale = true;
  }

  /** One slice of the new map; when it is finished it takes the place of the old one. */
  private draw(): void {
    const slice = this.survey?.next();
    if (!slice?.done) return;
    this.survey = null;
    this.chart = slice.value;
    this.forget();
  }

  private forget(): void {
    this.courses.clear();
    this.wanted.length = 0;
    this.version++;
  }

  /** One slice of whatever there is to do. */
  tick(world: World, now: number): void {
    this.now = now;
    if (this.stale) {
      this.stale = false;
      this.survey = drawChart(world, this.cols, this.rows, this.queue);
    }
    if (this.survey) this.draw();
    else if (this.wanted.length > 0) this.search(SAILING.search);
  }

  cellAt(x: number, y: number): number {
    const cx = Math.floor(x / SAILING.cell);
    const cy = Math.floor(y / SAILING.cell);
    return cx < 0 || cy < 0 || cx >= this.cols || cy >= this.rows ? -1 : cy * this.cols + cx;
  }

  /** Middle of a cell in tiles. */
  xOf(cell: number): number {
    return ((cell % this.cols) + 0.5) * SAILING.cell;
  }

  yOf(cell: number): number {
    return (((cell / this.cols) | 0) + 0.5) * SAILING.cell;
  }

  /** Cells to the nearest shore, 0 = not open. */
  roomAt(cell: number): number {
    return cell < 0 ? 0 : this.chart.room[cell];
  }

  /** Number of the water around a cell, 0 = none, and how many cells it has. */
  bodyOf(cell: number): number {
    return cell < 0 ? 0 : this.chart.body[cell];
  }

  sizeOf(body: number): number {
    return this.chart.sizes[body] ?? 0;
  }

  /** The open cell nearest to a point within `reach` tiles, in water of at least `least` cells or in the water `body`; -1 = none. */
  nearest(x: number, y: number, reach: number, least = 1, body = 0): number {
    const { chart, cols, rows } = this;
    const cells = Math.ceil(reach / SAILING.cell);
    const cx = Math.floor(x / SAILING.cell);
    const cy = Math.floor(y / SAILING.cell);
    let best = -1;
    let bestD = reach * reach;
    for (let ty = Math.max(0, cy - cells); ty <= Math.min(rows - 1, cy + cells); ty++) {
      for (let tx = Math.max(0, cx - cells); tx <= Math.min(cols - 1, cx + cells); tx++) {
        const cell = ty * cols + tx;
        const found = chart.body[cell];
        if (found === 0 || (body !== 0 && found !== body) || chart.sizes[found] < least) continue;
        const d = (this.xOf(cell) - x) ** 2 + (this.yOf(cell) - y) ** 2;
        if (d >= bestD) continue;
        bestD = d;
        best = cell;
      }
    }
    return best;
  }

  /** The way to a cell; null while it is being worked out. Ask again with a later tick. */
  toward(goal: number): Course | null {
    if (goal < 0 || this.chart.open[goal] === 0) return null;
    let course = this.courses.get(goal);
    if (!course) {
      if (this.courses.size >= SAILING.ways) this.drop();
      course = { goal, far: new Uint16Array(this.chart.open.length), ready: false, used: this.now };
      this.courses.set(goal, course);
      this.wanted.push(course);
      if (this.wanted.length === 1) this.start(course);
    }
    course.used = this.now;
    return course.ready ? course : null;
  }

  /** Tiles to sail from a point to the goal of a course; Infinity = no way. */
  length(course: Course, x: number, y: number): number {
    const cost = course.far[this.cellAt(x, y)] ?? 0;
    return cost === 0 ? Infinity : ((cost - 1) * SAILING.cell) / STRAIGHT;
  }

  /**
   * The way from a point to the goal of a course: x and y of the marks where it turns, in tiles.
   * Returns how many there are; `back` = the same way from the goal to the point.
   */
  trace(course: Course, x: number, y: number, out: Float32Array | Int16Array, from: number, most: number, back = false): number {
    const { cells } = this;
    let cell = this.cellAt(x, y);
    let n = 0;
    cells[n++] = cell;
    while (cell !== course.goal) {
      cell = this.next(course, cell);
      if (cell < 0) return 0;
      cells[n++] = cell;
    }
    if (back) {
      cells.length = n;
      cells.reverse();
    }
    let count = 0;
    let k = 0;
    while (k < n - 1 && count < most) {
      // As far as one can see along the way, without coming closer to the shore than the way itself.
      let to = k + 1;
      let room = Math.min(this.chart.room[cells[k]], this.chart.room[cells[to]]);
      for (let ahead = k + 2; ahead < n && ahead - k < REACH; ahead++) {
        room = Math.min(room, this.chart.room[cells[ahead]]);
        if (!this.sees(cells[k], cells[ahead], Math.min(3, room))) break;
        to = ahead;
      }
      k = to;
      out[from + count * 2] = this.xOf(cells[k]);
      out[from + count * 2 + 1] = this.yOf(cells[k]);
      count++;
    }
    return count;
  }

  /** Is the straight way between two points open water? */
  clear(x0: number, y0: number, x1: number, y1: number): boolean {
    const [a, b] = [this.cellAt(x0, y0), this.cellAt(x1, y1)];
    return a >= 0 && b >= 0 && this.sees(a, b, 1);
  }

  private next({ far }: Course, cell: number): number {
    const { cols, chart } = this;
    const x = cell % cols;
    const y = (cell / cols) | 0;
    let best = -1;
    let least = far[cell];
    for (const d of TURNS) {
      const nx = x + DX[d];
      const ny = y + DY[d];
      if (nx < 0 || ny < 0 || nx >= cols || ny >= this.rows) continue;
      const j = ny * cols + nx;
      if (far[j] === 0 || far[j] >= least) continue;
      if ((d & 1) === 1 && (chart.open[y * cols + nx] === 0 || chart.open[ny * cols + x] === 0)) continue;
      least = far[j];
      best = j;
    }
    return best;
  }

  /** Every cell a straight line touches has at least this much room. */
  private sees(from: number, to: number, least: number): boolean {
    const { cols } = this;
    const { room } = this.chart;
    let x = from % cols;
    let y = (from / cols) | 0;
    const ex = to % cols;
    const ey = (to / cols) | 0;
    const dx = Math.abs(ex - x);
    const dy = Math.abs(ey - y);
    const sx = ex > x ? 1 : -1;
    const sy = ey > y ? 1 : -1;
    let error = dx - dy;
    for (let left = dx + dy; ; left--) {
      if (room[y * cols + x] < least) return false;
      if (left <= 0) return true;
      if (error > 0) {
        x += sx;
        error -= dy * 2;
      } else if (error < 0) {
        y += sy;
        error += dx * 2;
      } else {
        // Exactly through a corner: both neighbors must be open.
        if (room[y * cols + x + sx] < least || room[(y + sy) * cols + x] < least) return false;
        x += sx;
        y += sy;
        error += (dx - dy) * 2;
        left--;
      }
    }
  }

  private drop(): void {
    let oldest: Course | null = null;
    for (const course of this.courses.values()) if (course.ready && (!oldest || course.used < oldest.used)) oldest = course;
    if (oldest) this.courses.delete(oldest.goal);
  }

  private start(course: Course): void {
    for (const bucket of this.buckets) bucket.length = 0;
    course.far[course.goal] = 1;
    this.buckets[1].push(course.goal);
    this.cost = 1;
    this.at = 0;
    this.waiting = 1;
  }

  /** Spreads from the goal in the order of cost (Dial's buckets). The cost of a way is its length, and more close to a shore. */
  private search(budget: number): void {
    const { cols, rows, buckets, chart } = this;
    const { room, open } = chart;
    const [course] = this.wanted;
    const { far } = course;
    while (this.waiting > 0 && budget > 0) {
      const bucket = buckets[this.cost % BUCKETS];
      if (this.at >= bucket.length) {
        bucket.length = 0;
        this.at = 0;
        this.cost++;
        continue;
      }
      const i = bucket[this.at++];
      this.waiting--;
      if (far[i] !== this.cost) continue;
      budget--;
      const x = i % cols;
      const y = (i / cols) | 0;
      for (let d = 0; d < 8; d++) {
        const nx = x + DX[d];
        const ny = y + DY[d];
        if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
        const j = ny * cols + nx;
        if (open[j] === 0) continue;
        if ((d & 1) === 1 && (open[y * cols + nx] === 0 || open[ny * cols + x] === 0)) continue;
        const sum = this.cost + ((d & 1) === 1 ? DIAGONAL : STRAIGHT) + (room[j] < 3 ? SAILING.shy[room[j]] : 0);
        if ((far[j] !== 0 && far[j] <= sum) || sum > 0xffff) continue;
        far[j] = sum;
        buckets[sum % BUCKETS].push(j);
        this.waiting++;
      }
    }
    if (this.waiting > 0) return;
    course.ready = true;
    this.wanted.shift();
    if (this.wanted.length > 0) this.start(this.wanted[0]);
  }
}
