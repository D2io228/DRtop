import { BURST_PARTS, PARTICLE_POOL, PARTICLES, type BurstId, type ParticleDef, type ParticleId } from '../engine/config';
import type { Rng } from '../engine/Rng';
import type { Push } from '../physics/Push';
import { ramp } from './Palette';
import { nativePixel } from './Water';
import type { FrameView } from './Renderer';

const IDS = Object.keys(PARTICLES) as ParticleId[];
const DEFS: readonly ParticleDef[] = IDS.map((id) => PARTICLES[id]);
export const TYPE = Object.fromEntries(IDS.map((id, i) => [id, i])) as Record<ParticleId, number>;

/** Life is cut into this many looks; each is one ready CSS color, so drawing is sorted by color. */
const STEPS = 6;
const MAX_TRACKS = 4;
const LOOKS = MAX_TRACKS * STEPS;
const STYLES: string[] = DEFS.flatMap(styles);
/** Drawing order of the looks: light is added last, on top of smoke and dust. */
const LOOK_ORDER = [false, true].flatMap((glow) =>
  DEFS.flatMap((def, type) => (def.glow === glow ? Array.from({ length: LOOKS }, (_, k) => type * LOOKS + k) : [])),
);
const FIRST_GLOW = LOOK_ORDER.findIndex((look) => DEFS[Math.floor(look / LOOKS)].glow);

/** Small pictures as runs: x, y, width in native pixels around the center. */
/** A speech bubble: a frame with three dots left open. */
const BUBBLE = [-3, -4, 6, -4, -3, 1, -2, -3, 1, 0, -3, 1, 2, -3, 1, -4, -2, 8, -3, -1, 6, -2, 0, 1];
/** Two short strokes and their points: somebody is beside themselves. */
const ANGER = [-2, -4, 1, -2, -3, 1, -2, -2, 1, -2, 0, 1, 1, -4, 1, 1, -3, 1, 1, -2, 1, 1, 0, 1];
const HEART = [-2, -2, 2, 1, -2, 2, -2, -1, 5, -1, 0, 3, 0, 1, 1];
const ZED = [-1, -2, 4, 1, -1, 1, 0, 0, 1, -1, 1, 4];
const STAR = [0, -1, 1, -1, 0, 3, 0, 1, 1];
const DOT = [0, 0, 1];
/** A leaf from its flat side, on edge, upright and aslant. */
const TUMBLE = [[-1, 0, 2], DOT, [0, -1, 1, 0, 0, 1], [-1, -1, 1, 0, 0, 1]];
/** Twelve points of a flat circle. */
const RING_X = Array.from({ length: 16 }, (_, k) => Math.cos((k * Math.PI) / 8));
const RING_Y = Array.from({ length: 16 }, (_, k) => Math.sin((k * Math.PI) / 8) * 0.5);

function styles(def: ParticleDef): string[] {
  const out: string[] = [];
  for (let track = 0; track < MAX_TRACKS; track++) {
    const colors = def.tracks[track % def.tracks.length];
    for (let step = 0; step < STEPS; step++) {
      const t = step / (STEPS - 1);
      const [id, shade] = colors[Math.min(colors.length - 1, Math.floor(t * colors.length))];
      const alpha = def.alpha[0] + (def.alpha[1] - def.alpha[0]) * t;
      const n = Number.parseInt(ramp(id).hex[shade].slice(1), 16);
      out.push(`rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${alpha.toFixed(3)})`);
    }
  }
  return out;
}

/** The wind at a place moves the particles besides their own speed. */
interface Breath {
  at(x: number, y: number, out: Push): number;
}
const breath: Push = { x: 0, y: 0 };
/** Tiles per second of a full storm. */
const AIR_SPEED = 5;

/** One pool for all particles, as plain arrays. Nothing is allocated after the start. */
export class Particles {
  count = 0;
  /** `draw` has sorted them, and `drawGlowing` has not used it yet. */
  private sorted = false;
  /** From the settings: factor on every spawn count. */
  density = 1;
  readonly x = new Float32Array(PARTICLE_POOL);
  readonly y = new Float32Array(PARTICLE_POOL);
  readonly z = new Float32Array(PARTICLE_POOL);
  readonly type = new Uint8Array(PARTICLE_POOL);
  private readonly vx = new Float32Array(PARTICLE_POOL);
  private readonly vy = new Float32Array(PARTICLE_POOL);
  private readonly vz = new Float32Array(PARTICLE_POOL);
  private readonly age = new Float32Array(PARTICLE_POOL);
  private readonly span = new Float32Array(PARTICLE_POOL);
  private readonly track = new Uint8Array(PARTICLE_POOL);
  private readonly seed = new Uint8Array(PARTICLE_POOL);
  private readonly looks = new Uint16Array(PARTICLE_POOL);
  private readonly order = new Uint16Array(PARTICLE_POOL);
  private readonly heads = new Uint16Array(DEFS.length * LOOKS + 1);
  private clock = 0;

  constructor(private readonly rng: Rng) {}

  clear(): void {
    this.count = 0;
  }

  /** Adds one particle; when the pool is full the wish is ignored. `track` -1 picks any color. */
  spawn(type: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, track = -1): void {
    if (this.count >= PARTICLE_POOL) return;
    const { rng } = this;
    const def = DEFS[type];
    const i = this.count++;
    this.type[i] = type;
    this.x[i] = x;
    this.y[i] = y;
    this.z[i] = z;
    this.vx[i] = vx;
    this.vy[i] = vy;
    this.vz[i] = vz;
    this.age[i] = 0;
    this.span[i] = rng.range(def.life[0], def.life[1]);
    this.track[i] = track >= 0 ? track : rng.int(0, def.tracks.length - 1);
    this.seed[i] = rng.int(0, 255);
  }

  /** `dx`, `dy` push everything in one direction, in tiles per second. */
  burst(id: BurstId, x: number, y: number, z = 0, amount = 1, dx = 0, dy = 0, track = -1): void {
    const { rng } = this;
    for (const p of BURST_PARTS[id]) {
      const wanted = p.count === 1 ? 1 : p.count * amount * this.density;
      const n = Math.floor(wanted) + (rng.float() < wanted % 1 ? 1 : 0);
      const turn = rng.range(0, Math.PI * 2);
      for (let k = 0; k < n; k++) {
        const angle = 'even' in p ? turn + (k / n) * Math.PI * 2 : rng.range(0, Math.PI * 2);
        const speed = rng.range(p.speed[0], p.speed[1]);
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        const off = rng.float() * p.spread;
        this.spawn(TYPE[p.type], x + cos * off, y + sin * off * 0.7, z, cos * speed + dx, sin * speed * 0.7 + dy, rng.range(p.up[0], p.up[1]), track);
      }
    }
  }

  update(dt: number, air: Breath): void {
    if (dt <= 0) return;
    this.clock += dt;
    const { x, y, z, vx, vy, vz, age, span, type, seed } = this;
    for (let i = this.count - 1; i >= 0; i--) {
      age[i] += dt;
      if (age[i] >= span[i]) {
        this.remove(i);
        continue;
      }
      const def = DEFS[type[i]];
      const pull = Math.min(1, def.drag * dt);
      if (def.wind !== 0) air.at(x[i], y[i], breath);
      vx[i] += (breath.x * def.wind * AIR_SPEED - vx[i]) * pull;
      vy[i] += (breath.y * def.wind * AIR_SPEED - vy[i]) * pull;
      vz[i] += -def.gravity * dt - vz[i] * pull * 0.6;
      let sideways = 0;
      // What has come to rest on the ground stays there.
      if (def.wobble !== 0 && (z[i] > 0 || def.gravity <= 0)) {
        // Two turning waves instead of real curl noise: cheap, and never in step with each other.
        const phase = seed[i] * 0.41;
        sideways = (Math.sin(this.clock * 3.1 + phase) + Math.sin(this.clock * 5.3 + phase * 2.7 + y[i])) * 0.5 * def.wobble;
      }
      x[i] += (vx[i] + sideways) * dt;
      y[i] += vy[i] * dt;
      z[i] += vz[i] * dt;
      if (z[i] < 0 && def.shape === 'streak') {
        // A raindrop bursts where it lands.
        const lx = x[i];
        const ly = y[i];
        this.remove(i);
        this.spawn(TYPE.drip, lx, ly, 0.05, 0, 0, 1.5);
        continue;
      }
      if (z[i] >= 0 || def.gravity <= 0) continue;
      z[i] = 0;
      if (def.bounce === 0) {
        vx[i] = vy[i] = vz[i] = 0;
      } else {
        vz[i] *= -def.bounce;
        vx[i] *= 0.6;
        vy[i] *= 0.6;
      }
    }
  }

  private remove(i: number): void {
    const last = --this.count;
    if (i === last) return;
    this.x[i] = this.x[last];
    this.y[i] = this.y[last];
    this.z[i] = this.z[last];
    this.vx[i] = this.vx[last];
    this.vy[i] = this.vy[last];
    this.vz[i] = this.vz[last];
    this.age[i] = this.age[last];
    this.span[i] = this.span[last];
    this.type[i] = this.type[last];
    this.track[i] = this.track[last];
    this.seed[i] = this.seed[last];
  }

  /** Counting sort by look, then one fillStyle per look. What glows waits for `drawGlowing`. */
  draw(ctx: CanvasRenderingContext2D, view: FrameView): void {
    const { count, heads, looks, order } = this;
    this.sorted = count > 0;
    if (count === 0) return;
    heads.fill(0);
    const beat = Math.floor(this.clock * 14);
    for (let i = 0; i < count; i++) {
      const type = this.type[i];
      let step = Math.floor((this.age[i] / this.span[i]) * STEPS);
      if (DEFS[type].flicker && ((this.seed[i] + beat) * 73) % 5 === 0) step += 1;
      const look = type * LOOKS + this.track[i] * STEPS + (step >= STEPS ? STEPS - 1 : step);
      looks[i] = look;
      heads[look + 1]++;
    }
    for (let k = 1; k < heads.length; k++) heads[k] += heads[k - 1];
    for (let i = 0; i < count; i++) order[heads[looks[i]]++] = i;
    // `heads[look]` is now the end of its run.
    this.drawLooks(ctx, view, 0, FIRST_GLOW);
  }

  /** The rest of what `draw` has sorted. */
  drawGlowing(ctx: CanvasRenderingContext2D, view: FrameView): void {
    if (!this.sorted) return;
    this.sorted = false;
    ctx.globalCompositeOperation = 'lighter';
    this.drawLooks(ctx, view, FIRST_GLOW, LOOK_ORDER.length);
    ctx.globalCompositeOperation = 'source-over';
  }

  private drawLooks(ctx: CanvasRenderingContext2D, view: FrameView, first: number, end: number): void {
    const { heads, order } = this;
    const pixel = nativePixel(view);
    for (let k = first; k < end; k++) {
      const look = LOOK_ORDER[k];
      const from = look === 0 ? 0 : heads[look - 1];
      const to = heads[look];
      if (from === to) continue;
      ctx.fillStyle = STYLES[look];
      const def = DEFS[Math.floor(look / LOOKS)];
      for (let n = from; n < to; n++) this.drawOne(ctx, view, def, order[n], pixel);
    }
  }

  private drawOne(ctx: CanvasRenderingContext2D, view: FrameView, def: ParticleDef, i: number, pixel: number): void {
    const sx = view.ox + this.x[i] * view.ppt;
    const sy = view.oy + (this.y[i] - this.z[i]) * view.ppt;
    const margin = 14 * pixel;
    if (sx < -margin || sy < -margin || sx > view.width + margin || sy > view.height + margin) return;
    const t = this.age[i] / this.span[i];
    const size = def.size[0] + (def.size[1] - def.size[0]) * t;
    switch (def.shape) {
      case 'pixel': {
        const s = Math.max(1, Math.round(Math.max(1, Math.round(size)) * pixel));
        ctx.fillRect(Math.round(sx - s / 2), Math.round(sy - s / 2), s, s);
        return;
      }
      case 'puff':
        return puff(ctx, sx, sy, Math.max(2, Math.round(size)), pixel);
      case 'streak': {
        const slant = this.vx[i] / Math.max(1, -this.vz[i]);
        const p = Math.max(1, Math.round(pixel));
        for (let k = 0; k < 4; k++) ctx.fillRect(Math.round(sx - slant * k * pixel), Math.round(sy - k * pixel), p, p + 1);
        return;
      }
      case 'ring': {
        const s = Math.max(1, Math.round(pixel));
        for (let k = 0; k < 16; k++) ctx.fillRect(Math.round(sx + RING_X[k] * size * pixel), Math.round(sy + RING_Y[k] * size * pixel), s, s);
        return;
      }
      case 'leaf':
        // Tumbles on its way down and lies flat in the end.
        return runs(ctx, TUMBLE[this.z[i] > 0 ? (this.seed[i] + Math.floor(this.age[i] * 7)) & 3 : 0], sx, sy, pixel);
      case 'heart':
        return runs(ctx, HEART, sx, sy, pixel);
      case 'zzz':
        return runs(ctx, ZED, sx, sy, pixel);
      case 'anger':
        return runs(ctx, ANGER, sx, sy, pixel);
      case 'talk':
        return runs(ctx, BUBBLE, sx, sy, pixel);
      case 'star':
        // Twinkles between a cross and a dot.
        return runs(ctx, (this.seed[i] + Math.floor(this.age[i] * 9)) % 3 === 0 ? STAR : DOT, sx, sy, pixel);
    }
  }
}

/** A disc of whole pixels: rows without overlap, so that see-through smoke stays even. */
function puff(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, pixel: number): void {
  const left = Math.round(x - (size * pixel) / 2);
  const top = Math.round(y - (size * pixel) / 2);
  const s = Math.round(size * pixel);
  const cut = Math.max(1, Math.round(pixel * (size > 5 ? 2 : 1)));
  if (s <= cut * 2) {
    ctx.fillRect(left, top, s, s);
    return;
  }
  ctx.fillRect(left + cut, top, s - cut * 2, cut);
  ctx.fillRect(left, top + cut, s, s - cut * 2);
  ctx.fillRect(left + cut, top + s - cut, s - cut * 2, cut);
}

function runs(ctx: CanvasRenderingContext2D, shape: readonly number[], x: number, y: number, pixel: number): void {
  const h = Math.max(1, Math.round(pixel));
  for (let k = 0; k < shape.length; k += 3) {
    ctx.fillRect(Math.round(x + shape[k] * pixel), Math.round(y + shape[k + 1] * pixel), Math.max(1, Math.round(shape[k + 2] * pixel)), h);
  }
}
