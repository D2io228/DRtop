import { AURA_KIND, AURA_LOOK as LOOK, AURAS, BEAM, HIGHLIGHT, NP_MID, NP_NEAR, TICKS_PER_YEAR } from '../engine/config';
import { hash01 } from '../engine/Rng';
import type { Sim } from '../engine/Sim';
import type { Aura } from '../sim/Auras';
import { BAYER_4 } from './dither';
import type { Beam, Fx } from './Fx';
import type { LightSource } from './Glow';
import { ramp } from './Palette';
import { TYPE } from './Particles';
import type { FrameView, RenderLayer } from './Renderer';
import type { Terrain } from './Terrain';
import { nativePixel } from './Water';

/** Signs between the two lines of a circle, by kind: buds and hearts, stars and crosses, eyes and thorns. */
const RUNES: ReadonlyArray<readonly string[][]> = [
  [['.#.#.', '#####', '#####', '.###.', '..#..'], ['#...#', '##.##', '.###.', '..#..', '..#..'], ['..#..', '.###.', '##.##', '.###.', '..#..'], ['.##..', '##.#.', '.###.', '.#.##', '..##.']],
  [['..#..', '..#..', '#####', '..#..', '..#..'], ['#.#.#', '.###.', '##.##', '.###.', '#.#.#'], ['.###.', '#...#', '#.#.#', '#...#', '.###.'], ['..#..', '.#.#.', '#...#', '.#.#.', '..#..']],
  [['#...#', '.#.#.', '..#..', '.#.#.', '#...#'], ['.###.', '#.#.#', '#####', '.#.#.', '.#.#.'], ['#..#.', '.#..#', '#..#.', '.#..#', '#..#.'], ['.###.', '##.##', '#...#', '##.##', '.###.']],
];
/** Steps of opacity, so that light falls off in rings as everywhere else. */
const STEPS = 6;
const MOTES = [TYPE.petal, TYPE.mote, TYPE.gloom];

/** Blessings, curses and fertile years: circles of light on the ground, and what rises from them. */
export class AuraLayer implements RenderLayer, LightSource {
  readonly id = 'auras';
  private sim: Sim | null = null;
  private readonly baked = new Map<string, HTMLCanvasElement>();
  /** When each circle was first seen, by its stamp. */
  private readonly seen = new Map<number, number>();
  private owed = 0;

  constructor(
    private readonly fx: Fx,
    private readonly terrain: Terrain,
  ) {}

  begin(sim: Sim | null): void {
    this.sim = sim;
    this.baked.clear();
    this.seen.clear();
    this.owed = 0;
  }

  draw(ctx: CanvasRenderingContext2D, view: FrameView): void {
    const { sim, seen } = this;
    if (!sim || sim.auras.list.length === 0) {
      if (seen.size > 0) seen.clear();
      return;
    }
    let inView = 0;
    for (const aura of sim.auras.list) {
      let since = seen.get(aura.stamp);
      if (since === undefined) seen.set(aura.stamp, (since = view.time));
      const { x, y, radius } = aura;
      if (x + radius < view.x0 || x - radius > view.x1 || y + radius < view.y0 || y - radius > view.y1) continue;
      const age = view.time - since;
      const breath = view.reduceMotion ? 1 : 1 - LOOK.breath * (0.5 + 0.5 * Math.sin(view.time * LOOK.pace + x));
      const left = (aura.until - sim.tick) / (AURAS[aura.kind].years * TICKS_PER_YEAR);
      const light = LOOK.alpha * breath * Math.min(1, age / LOOK.dawn) * Math.min(1, 0.25 + left / LOOK.dusk);
      this.drawCircle(ctx, view, aura, light);
      if (!view.reduceMotion) this.drawRunners(ctx, view, aura, light);
      if (age < LOOK.wave) this.drawWave(ctx, view, aura, age / LOOK.wave);
      inView += this.seenArea(view, aura);
    }
    ctx.globalAlpha = 1;
    if (view.zoom >= LOOK.zoom) this.raise(sim, view, inView);
  }

  /** The circles are light themselves: they lift the night that lies on them. */
  shine(ctx: CanvasRenderingContext2D, view: FrameView): void {
    const { sim, fx } = this;
    if (!sim || !fx.glow.falls) return;
    for (const { kind, x, y, radius } of sim.auras.list) fx.glow.draw(ctx, view, AURAS[kind].ramp, x, y, radius, LOOK.night);
    ctx.globalAlpha = 1;
  }

  /** The finer picture is laid over the coarser one while the camera comes closer. */
  private drawCircle(ctx: CanvasRenderingContext2D, view: FrameView, aura: Aura, light: number): void {
    const near = this.terrain.nearAlpha;
    const mid = this.terrain.midAlpha * (1 - near);
    this.place(ctx, view, aura, 1, light * (1 - near - mid));
    this.place(ctx, view, aura, NP_MID, light * mid);
    this.place(ctx, view, aura, NP_NEAR, light * near);
  }

  private place(ctx: CanvasRenderingContext2D, view: FrameView, { kind, x, y, radius }: Aura, np: number, alpha: number): void {
    if (alpha <= 0) return;
    const image = this.bake(kind, radius, np);
    const side = Math.round((image.width / np) * view.ppt);
    ctx.globalAlpha = alpha;
    ctx.drawImage(image, Math.round(view.ox + x * view.ppt - side / 2), Math.round(view.oy + y * view.ppt - side / 2), side, side);
  }

  private bake(kind: number, radius: number, np: number): HTMLCanvasElement {
    const key = `${kind} ${radius} ${np}`;
    const ready = this.baked.get(key);
    if (ready) return ready;
    const canvas = document.createElement('canvas');
    const side = Math.ceil(radius * np) * 2 + 4;
    canvas.width = canvas.height = side;
    const image = new ImageData(side, side);
    new Circle(new Uint32Array(image.data.buffer), side, np, kind, radius).paint();
    canvas.getContext('2d')?.putImageData(image, 0, 0);
    this.baked.set(key, canvas);
    return canvas;
  }

  /** Sparks run along the edge, each with a fading tail. */
  private drawRunners(ctx: CanvasRenderingContext2D, view: FrameView, { kind, x, y, radius }: Aura, light: number): void {
    const pixel = Math.max(1, Math.round(nativePixel(view)));
    // A curse turns against the sun.
    const way = kind === AURA_KIND.curse ? -1 : 1;
    const turn = (view.time * LOOK.speed * way) / radius;
    const step = way * 1.2 * (pixel / view.ppt / radius);
    ctx.fillStyle = HIGHLIGHT;
    for (let r = 0; r < LOOK.runners; r++) {
      for (let k = 0; k < LOOK.tail; k++) {
        const a = turn + (r / LOOK.runners) * Math.PI * 2 - k * step;
        ctx.globalAlpha = light * (1 - k / LOOK.tail);
        ctx.fillRect(Math.round(view.ox + (x + Math.cos(a) * radius) * view.ppt - pixel / 2), Math.round(view.oy + (y + Math.sin(a) * radius) * view.ppt - pixel / 2), pixel, pixel);
      }
    }
  }

  /** Light runs from the middle to the edge the moment a circle is laid. */
  private drawWave(ctx: CanvasRenderingContext2D, view: FrameView, { kind, x, y, radius }: Aura, t: number): void {
    const pixel = Math.max(1, Math.round(nativePixel(view)));
    const reach = radius * (1 - (1 - t) ** 2.2);
    const { hex } = ramp(AURAS[kind].ramp);
    for (let ring = 0; ring < 3; ring++) {
      const r = reach - ring * 0.45;
      if (r <= 0.2) return;
      const n = Math.min(900, Math.ceil((r * view.ppt * Math.PI * 2) / pixel / (ring + 1)));
      ctx.fillStyle = hex[4 - ring];
      ctx.globalAlpha = (1 - t) ** 0.7 * (1 - ring * 0.28);
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2;
        ctx.fillRect(Math.round(view.ox + (x + Math.cos(a) * r) * view.ppt), Math.round(view.oy + (y + Math.sin(a) * r) * view.ppt), pixel, pixel);
      }
    }
  }

  /** Tiles of the square around a circle that are on screen. */
  private seenArea(view: FrameView, { x, y, radius }: Aura): number {
    const w = Math.min(view.x1, x + radius) - Math.max(view.x0, x - radius);
    const h = Math.min(view.y1, y + radius) - Math.max(view.y0, y - radius);
    return Math.max(0, w) * Math.max(0, h);
  }

  /** Lights, petals or shadows rise somewhere in the circles in view. */
  private raise(sim: Sim, view: FrameView, area: number): void {
    const { fx } = this;
    this.owed += Math.min(LOOK.motesMost, area * LOOK.motes) * fx.dt * fx.particles.density * fx.decoration;
    const { list } = sim.auras;
    for (; this.owed >= 1; this.owed--) {
      const { kind, x, y, radius } = list[Math.floor(fx.random() * list.length)];
      const a = fx.random() * Math.PI * 2;
      const r = Math.sqrt(fx.random()) * radius;
      const px = x + Math.cos(a) * r;
      const py = y + Math.sin(a) * r;
      if (px < view.x0 || px > view.x1 || py < view.y0 || py > view.y1 + 2) continue;
      fx.particles.spawn(MOTES[kind], px, py, 0.1, 0, 0, 0.35 + fx.random() * 0.5);
    }
  }
}

/** Paints one circle in native pixels. */
class Circle {
  private readonly middle: number;
  private readonly colors: readonly number[];
  private readonly tint: number;

  constructor(
    private readonly pixels: Uint32Array,
    private readonly side: number,
    private readonly np: number,
    private readonly kind: number,
    private readonly radius: number,
  ) {
    this.middle = side / 2;
    this.colors = Array.from(ramp(AURAS[kind].ramp).pixels, (p) => p & 0xffffff);
    const [land, step] = AURAS[kind].tint;
    this.tint = ramp(land).pixels[step] & 0xffffff;
  }

  paint(): void {
    const { side, np, radius, middle } = this;
    const line = 1.15 / np;
    // Between the two lines there is room for the signs; from far above there is only one line.
    const band = np >= NP_MID ? (np >= NP_NEAR ? 1 : 0.75) : 0;
    for (let y = 0; y < side; y++) {
      for (let x = 0; x < side; x++) {
        const inside = radius - Math.hypot(x + 0.5 - middle, y + 0.5 - middle) / np;
        if (inside < 0) continue;
        if (inside < line) this.set(x, y, this.colors[3], 1);
        else if (inside < line * 2) this.set(x, y, this.colors[1], 0.7);
        else if (band > 0 && inside >= band && inside < band + line) this.set(x, y, this.colors[3], ((x + y) & 1) === 0 ? 0.85 : 0.35);
        else this.shade(x, y, inside);
      }
    }
    if (np >= NP_MID) this.write(band);
  }

  private set(x: number, y: number, color: number, alpha: number): void {
    this.pixels[y * this.side + x] = (color | (Math.round(alpha * 255) << 24)) >>> 0;
  }

  /** Light falls off toward the middle in dithered steps. */
  private shade(x: number, y: number, inside: number): void {
    const glow = LOOK.middle + (LOOK.edge - LOOK.middle) * Math.max(0, 1 - inside / LOOK.reach) ** 1.5;
    const level = Math.floor((glow / LOOK.edge) * STEPS + (BAYER_4[((y & 3) << 2) | (x & 3)] + 0.5) / 16);
    if (level > 0) this.set(x, y, this.tint, (level / STEPS) * LOOK.edge);
  }

  /** Signs around the circle: small ones far away become plain marks. */
  private write(band: number): void {
    const { np, kind, radius, middle } = this;
    const n = Math.max(6, Math.round((radius * Math.PI * 2) / LOOK.runes));
    const at = radius - (band + 1.15 / np) / 2;
    const full = np >= NP_NEAR;
    for (let k = 0; k < n; k++) {
      const a = ((k + 0.5) / n) * Math.PI * 2;
      const cx = Math.round(middle + Math.cos(a) * at * np);
      const cy = Math.round(middle + Math.sin(a) * at * np);
      if (!full) {
        for (let d = 0; d < 4; d++) this.set(cx + (d & 1), cy + (d >> 1), this.colors[4], 0.95);
        continue;
      }
      const rune = RUNES[kind][Math.floor(hash01(k, n, 911 + kind) * RUNES[kind].length)];
      for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) if (rune[y][x] === '#') this.set(cx + x - 2, cy + y - 2, this.colors[4], 1);
    }
  }
}

/** Shafts of light, wide and faint outside, narrow and bright within. */
const SHAFT = [[1, 0.13], [0.62, 0.2], [0.26, 0.42]] as const;

/** Light that falls from the sky on a place. */
export class BeamLayer implements RenderLayer, LightSource {
  readonly id = 'beams';
  constructor(private readonly fx: Fx) {}

  draw(ctx: CanvasRenderingContext2D, view: FrameView): void {
    const { beams, glow } = this.fx;
    if (beams.length === 0) return;
    ctx.globalCompositeOperation = 'lighter';
    for (const beam of beams) {
      const color = beam.color === 0 ? 'ember' : AURAS[beam.color - 1].ramp;
      const light = strength(beam) * (view.reduceMotion ? 0.5 : 1);
      glow.draw(ctx, view, color, beam.x, beam.y, Math.max(4, 26 / view.zoom), light * 0.7);
      this.shaft(ctx, view, beam, ramp(color).hex, light);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  shine(ctx: CanvasRenderingContext2D, view: FrameView): void {
    const { beams, glow } = this.fx;
    if (!glow.falls) return;
    for (const beam of beams) glow.draw(ctx, view, 'ember', beam.x, beam.y, Math.max(5, 26 / view.zoom), strength(beam));
    ctx.globalAlpha = 1;
  }

  private shaft(ctx: CanvasRenderingContext2D, view: FrameView, { x, y, ageMs }: Beam, hex: readonly string[], light: number): void {
    const pixel = Math.max(1, Math.round(nativePixel(view)));
    const ground = Math.round(view.oy + y * view.ppt);
    const fall = Math.min(1, ageMs / BEAM.fallMs);
    const bottom = Math.round(ground * fall);
    const wide = Math.max(BEAM.width * view.ppt, 14 * view.scale);
    for (const [k, [share, alpha]] of SHAFT.entries()) {
      const w = Math.max(pixel, Math.round((wide * share) / pixel) * pixel);
      ctx.fillStyle = hex[2 + k];
      ctx.globalAlpha = Math.min(1, alpha * light);
      ctx.fillRect(Math.round(view.ox + x * view.ppt - w / 2), 0, w, bottom);
    }
  }
}

/** Comes down in full strength, stays, and fades. */
function strength({ ageMs }: Beam): number {
  const after = ageMs - BEAM.fallMs - BEAM.stayMs;
  return after <= 0 ? 1 : Math.max(0, 1 - after / BEAM.fadeMs);
}
