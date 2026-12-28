import { FALL, LOOSEN, SLIDE, SLOPES, SNOWPACK } from '../engine/config';
import { hash01 } from '../engine/Rng';
import type { Sim } from '../engine/Sim';
import { DX, DY, type World } from '../world/World';
import { isSnow, RUN_OF } from './Slide';
import type { Steadiness } from './Steadiness';

/** Safety below which ground goes along with its failing neighbor: earth and rock, and a pack of snow, which breaks as a whole. */
const ALONG = 1.16;
const ALONG_SNOW = 1.45;
/** Ground that leans another way than the place where it broke (cosine of the angle between) stays. */
const SAME = 0.25;
/** Never deeper than this share of what the ground falls over one tile: a scar is no pit. */
const DEEPEST = 0.55;
/** Clods that the preview sends down. */
const SCOUTS = 7;
/** Thickness of the stream, as the preview reckons with it. */
const CREST = 1.4;
/** Seconds per step of the preview. */
const STEP = 0.1;

export interface Scar {
  /** From the foot up, and how deep each tile goes in height units. */
  readonly scar: number[];
  readonly deep: number[];
}

/** Finds out how much of a slope goes at once, how deep, and where it will run. */
export class Gather {
  /** Tiles already looked at carry the number of the search. */
  private seen = new Int32Array(0);
  private search = 0;
  private readonly found = { scar: [] as number[], deep: [] as number[], kind: 0, top: 0 };

  private readonly picked: number[] = [];
  private readonly ends = Array.from({ length: SCOUTS }, () => ({ x: 0, y: 0 }));

  constructor(private readonly hold: Steadiness) {}

  /** Connected ground around a failing tile that is about to fail too: at most `most` tiles. */
  around(s: Sim, start: number, kind: number, most: number, push: number): Scar {
    const { world } = s;
    const { w } = world;
    if (this.seen.length !== world.size) this.seen = new Int32Array(world.size);
    const mark = ++this.search;
    const snow = isSnow(kind);
    const scar = [start];
    this.seen[start] = mark;
    for (let head = 0; head < scar.length && scar.length < most; head++) {
      const i = scar[head];
      const x = i % w;
      const y = (i / w) | 0;
      for (let d = 0; d < 8 && scar.length < most; d++) {
        const nx = x + DX[d];
        const ny = y + DY[d];
        if (nx < 1 || ny < 1 || nx >= w - 1 || ny >= world.h - 1) continue;
        const j = ny * w + nx;
        // Ragged edges, and rather along the slope than across it.
        if (this.seen[j] === mark || hash01(j, mark, 1361) < ((d & 1) === 1 ? 0.45 : 0.12)) continue;
        this.seen[j] = mark;
        if (world.isDeep(j) || this.hold.along(world, j, start) < SAME) continue;
        const now = this.hold.balance(s, j, push);
        if (snow ? now.snow >= ALONG_SNOW : now.grade < SLOPES.steep * 0.8 || now.safety >= ALONG || (this.hold.fallOf(now) === FALL.rock) !== (kind === FALL.rock)) continue;
        scar.push(j);
      }
    }
    return this.shape(s, kind, scar);
  }

  /** What a god can bring down around a place: snow where enough of it lies, else rock or earth. */
  within(s: Sim, x: number, y: number, radius: number): (Scar & { kind: number; top: number }) | null {
    const { found, picked } = this;
    if (!this.pick(s, x, y, radius)) return null;
    const { scar, deep } = this.shape(s, found.kind, picked);
    found.scar = scar;
    found.deep = deep;
    return found;
  }

  /** The tiles for that: all that lean the way the steepest of them does. */
  private pick(s: Sim, x: number, y: number, radius: number): boolean {
    const { world } = s;
    const { found, picked, hold } = this;
    let steepest = 0;
    this.each(world, x, y, radius, (i) => {
      if (world.isDeep(i)) return;
      // The middle of the hand counts more than its edge.
      const grade = hold.gradeOf(world, i) * (1 - 0.5 * (Math.hypot((i % world.w) + 0.5 - x, ((i / world.w) | 0) + 0.5 - y) / radius));
      if (grade <= steepest) return;
      steepest = grade;
      found.top = i;
    });
    if (steepest === 0) return false;
    let white = 0;
    picked.length = 0;
    this.each(world, x, y, radius, (i) => {
      const grade = hold.gradeOf(world, i);
      if (grade < LOOSEN.steep || world.isDeep(i) || hold.along(world, i, found.top) < SAME) return;
      picked.push(i);
      if (grade >= SLOPES.snowy * 0.7 && this.packed(s, i) >= SNOWPACK.least * 0.8) white++;
    });
    if (picked.length < LOOSEN.least) return false;
    const snow = white * 2 > picked.length;
    found.kind = snow ? FALL.snow : hold.fallOf(hold.balance(s, found.top));
    if (!snow) return true;
    let n = 0;
    for (const i of picked) if (this.packed(s, i) >= SNOWPACK.least * 0.5) picked[n++] = i;
    picked.length = n;
    return true;
  }

  /** Depth of the snow on a tile that could move. */
  private packed({ world, seasons }: Sim, i: number): number {
    return Math.min(SNOWPACK.season, seasons.snowAt(world, i)) + (world.drift[i] / 255) * SNOWPACK.fresh;
  }

  /** Orders the tiles from the foot up and says how deep each of them goes: most in the middle. */
  private shape(s: Sim, kind: number, tiles: number[]): Scar {
    const { world } = s;
    const { w, height } = world;
    if (this.seen.length !== world.size) this.seen = new Int32Array(world.size);
    const mark = ++this.search;
    const { tiles: size, deep: range } = RUN_OF[kind];
    const large = Math.min(1, Math.max(0, (tiles.length - size[0]) / (size[1] - size[0])));
    const scar = [...tiles].sort((a, b) => height[a] - height[b] || a - b);
    for (const i of scar) this.seen[i] = mark;
    const deep: number[] = [];
    for (const i of scar) {
      if (isSnow(kind)) {
        deep.push(this.packed(s, i) * SNOWPACK.high);
        continue;
      }
      let inside = 0;
      let fall = 0;
      for (let d = 0; d < 8; d++) {
        const j = i + DY[d] * w + DX[d];
        if (j < 0 || j >= world.size) continue;
        if (this.seen[j] === mark) inside++;
        fall = Math.max(fall, height[i] - height[j]);
      }
      const wanted = (range[0] + (range[1] - range[0]) * large) * (0.35 + (0.65 * inside) / 8) * (0.75 + 0.5 * hash01(i % w, (i / w) | 0, 1367));
      deep.push(Math.min(wanted, fall * DEEPEST + 0.002));
    }
    return { scar, deep };
  }

  private each({ w, h }: World, x: number, y: number, radius: number, work: (i: number) => void): void {
    for (let ty = Math.max(1, Math.floor(y - radius)); ty <= Math.min(h - 2, Math.floor(y + radius)); ty++) {
      for (let tx = Math.max(1, Math.floor(x - radius)); tx <= Math.min(w - 2, Math.floor(x + radius)); tx++) {
        if (Math.hypot(tx + 0.5 - x, ty + 0.5 - y) <= radius) work(ty * w + tx);
      }
    }
  }

  /** Lets a few thick clods run down from the places that would give way, as the real ones will: the one that ends amid the others shows the way. */
  trace(s: Sim, x: number, y: number, radius: number, seconds: number, out: { x: number; y: number; toX: number; toY: number; kind: number }): boolean {
    if (!this.pick(s, x, y, radius)) return false;
    const { world } = s;
    const { kind } = this.found;
    const loose = this.picked;
    const { ends } = this;
    out.x = out.y = 0;
    for (let k = 0; k < SCOUTS; k++) {
      const i = loose[Math.floor(((k + 0.5) * loose.length) / SCOUTS)];
      const at = ends[k];
      at.x = (i % world.w) + 0.5;
      at.y = ((i / world.w) | 0) + 0.5;
      out.x += at.x / SCOUTS;
      out.y += at.y / SCOUTS;
      this.roll(s, at, kind, seconds);
    }
    out.kind = kind;
    let least = Infinity;
    for (const end of ends) {
      let apart = 0;
      for (const other of ends) apart += Math.hypot(end.x - other.x, end.y - other.y);
      if (apart >= least) continue;
      least = apart;
      out.toX = end.x;
      out.toY = end.y;
    }
    return true;
  }

  /** One clod of the preview: `at` moves to where it comes to rest. */
  private roll(s: Sim, at: { x: number; y: number }, kind: number, seconds: number): void {
    const { world } = s;
    const { w, h, height } = world;
    const run = RUN_OF[kind];
    let [vx, vy] = [0, 0];
    for (let time = 0; time < seconds; time += STEP) {
      const x0 = Math.min(w - 3, Math.max(1, Math.floor(at.x - 0.5)));
      const y0 = Math.min(h - 3, Math.max(1, Math.floor(at.y - 0.5)));
      const a = y0 * w + x0;
      // Over a few tiles: a whole stream does not follow every bump.
      const gx = this.hold.tangent((height[a + 2] - height[a - 1] + height[a + w + 2] - height[a + w - 1]) / 6);
      const gy = this.hold.tangent((height[a + w * 2] - height[a - w] + height[a + w * 2 + 1] - height[a - w + 1]) / 6);
      const tan = Math.hypot(gx, gy);
      const pull = (run.pull / Math.sqrt(1 + tan * tan)) * STEP;
      vx -= gx * pull;
      vy -= gy * pull;
      const v = Math.hypot(vx, vy);
      const i = y0 * w + x0;
      const wet = isSnow(kind) ? 1 : 1 - (1 - SLIDE.soaked) * (world.soak[i] / 255);
      const brake = run.rub * wet * pull + (run.pull * v * v * STEP) / (run.speed * run.speed * CREST) + (world.isDeep(i) ? SLIDE.drag * v * STEP : 0);
      const keep = v > brake ? 1 - brake / v : 0;
      if (keep === 0 && time > 1) return;
      vx *= keep;
      vy *= keep;
      at.x = Math.min(w - 1.5, Math.max(1.5, at.x + vx * STEP));
      at.y = Math.min(h - 1.5, Math.max(1.5, at.y + vy * STEP));
    }
  }
}
