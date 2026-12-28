import { BIOME, FUNNEL, INK, TORNADO } from '../engine/config';
import { hash01 } from '../engine/Rng';
import type { Sim } from '../engine/Sim';
import type { Tornado } from '../sim/Tornadoes';
import { BAYER_4 } from './dither';
import type { Fx } from './Fx';
import { ramp } from './Palette';
import { TYPE } from './Particles';
import type { FrameView, RenderLayer } from './Renderer';
import { nativePixel } from './Water';

const CLOUD = ramp('cloud').hex;
const EARTH = ramp('soil').hex;
const SAND = ramp('beach').hex;
const SNOW = ramp('snow').hex;
const FOAM = ramp('foam').hex;
const FLAMES = ramp('ember').hex;
const GLOW = ramp('lava').hex;
/** What circles in it: planks, leaves, stones. */
const PIECES = [ramp('bark').hex[2], ramp('bark').hex[3], ramp('oakLeaf').hex[2], ramp('oakLeaf').hex[3], ramp('rock').hex[2], ramp('gold').hex[3]];
/** Native pixels of these pieces. */
const WIDE = [3, 2, 2, 1, 2, 1, 4];
const TALL = [1, 1, 2, 1, 2];
/** Heights as shares of the funnel: up to here it is full of dust, from here on it dissolves in its cloud. */
const DUSTY = 0.3;
const CLOUDY = 0.8;
const LID = 1.2;
const TAU = Math.PI * 2;

/** The funnels of tornadoes, with everything that flies around in them. */
export class TornadoLayer implements RenderLayer {
  readonly id = 'tornadoes';
  private sim: Sim | null = null;
  private clock = 0;
  private owed = 0;

  constructor(private readonly fx: Fx) {}

  begin(sim: Sim | null): void {
    this.sim = sim;
    this.owed = 0;
  }

  draw(ctx: CanvasRenderingContext2D, view: FrameView): void {
    const { sim, fx } = this;
    if (!sim || sim.tornadoes.list.length === 0) return;
    this.clock += fx.dt * (view.reduceMotion ? 0.4 : 1);
    for (const tornado of sim.tornadoes.list) {
      const force = sim.tornadoes.strength(tornado);
      if (force <= 0) continue;
      const x = tornado.prevX + (tornado.x - tornado.prevX) * view.alpha;
      const y = tornado.prevY + (tornado.y - tornado.prevY) * view.alpha;
      const wide = tornado.radius * FUNNEL.mouth * 1.8;
      if (x + wide < view.x0 || x - wide > view.x1 || y < view.y0 || y - FUNNEL.height * LID > view.y1) continue;
      const ground = tornado.hot ? FLAMES : groundOf(sim, x, y);
      this.shadow(ctx, view, x, y, tornado.radius * force);
      this.pieces(ctx, view, tornado, x, y, force, false);
      this.funnel(ctx, view, tornado, x, y, force, ground);
      this.pieces(ctx, view, tornado, x, y, force, true);
      this.stir(tornado, x, y, force, ground);
    }
    ctx.globalAlpha = 1;
  }

  /** Row by row on the native pixel grid: bands of light and dark that run around it. */
  private funnel(ctx: CanvasRenderingContext2D, view: FrameView, tornado: Tornado, x: number, y: number, force: number, ground: readonly string[]): void {
    const p = nativePixel(view);
    const cell = p / view.ppt;
    const base = view.oy + y * view.ppt;
    const phase = this.clock * FUNNEL.turns * TAU * tornado.spin;
    // It grows down from the sky, and draws itself up again in the end.
    const from = Math.floor(((1 - force) * FUNNEL.height * 0.9) / cell);
    const rows = Math.ceil((FUNNEL.height * LID) / cell);
    for (let row = from; row < rows; row++) {
      const t = (row * cell) / FUNNEL.height;
      const half = Math.round((this.width(tornado, t) * (0.55 + 0.45 * force)) / cell);
      if (half < 1) continue;
      const middle = Math.round((view.ox + (x + this.lean(tornado, t)) * view.ppt) / p) * p;
      const top = Math.round(base - (row + 1) * p);
      const tall = Math.round(base - row * p) - top;
      const thin = t > CLOUDY ? 1 - (t - CLOUDY) / (LID - CLOUDY) : 1;
      let run = 0;
      let ink = '';
      for (let k = -half; k <= half; k++) {
        const color = k === half ? '' : this.inkAt(k, row, half, t, thin, phase, tornado.spin, ground);
        if (color === ink) continue;
        if (ink !== '') {
          ctx.fillStyle = ink;
          const left = Math.round(middle + run * p);
          ctx.fillRect(left, top, Math.round(middle + k * p) - left, tall);
        }
        ink = color;
        run = k;
      }
    }
  }

  /** The color of one pixel of the funnel, or '' where one looks through. */
  private inkAt(k: number, row: number, half: number, t: number, thin: number, phase: number, spin: number, ground: readonly string[]): string {
    const u = (k + 0.5) / half;
    const grain = BAYER_4[((row & 3) << 2) | (k & 3)] / 16;
    // Ragged at both sides, and dissolving in the cloud above.
    const edge = (1 - Math.abs(u)) * half * 0.5;
    if (grain > thin || grain > edge) return '';
    const around = u * (1 + 0.45 * u * u);
    const bands = Math.sin(around * 2.6 - phase + t * 11 * spin) * 0.85 + Math.sin(around * 6.5 - phase * 1.6 + t * 27 * spin) * 0.5;
    const shade = Math.max(0, Math.min(4, Math.floor(1.75 - u * 0.75 + bands + (grain - 0.5) * 0.9 - (t > 1 ? (t - 1) * 5 : 0))));
    return (t < DUSTY && grain > t / DUSTY ? ground : ground === FLAMES ? GLOW : CLOUD)[shade];
  }

  private width({ radius }: Tornado, t: number): number {
    return radius * (FUNNEL.waist + (FUNNEL.mouth - FUNNEL.waist) * Math.min(1.35, t) ** 2.3 + 0.4 * Math.exp(-t * 16));
  }

  /** How far the funnel is beside its foot at a height: it bends, and its cloud goes ahead. */
  private lean(tornado: Tornado, t: number): number {
    return (Math.sin(this.clock * 1.4 + t * 4.2) * FUNNEL.sway * Math.sin(Math.min(1, t) * Math.PI) + Math.cos(tornado.dir) * t * 1.1) * (0.6 + tornado.radius * 0.3);
  }

  private shadow(ctx: CanvasRenderingContext2D, view: FrameView, x: number, y: number, radius: number): void {
    const p = nativePixel(view);
    const rows = Math.ceil((radius * 1.5 * view.ppt) / p / 2);
    ctx.fillStyle = INK;
    ctx.globalAlpha = 0.24;
    for (let row = -rows; row < rows; row++) {
      const half = Math.round(Math.sqrt(Math.max(0, rows * rows - (row + 0.5) ** 2)) * 2) * p;
      const top = Math.round(view.oy + y * view.ppt + row * p);
      if (half > 0) ctx.fillRect(Math.round(view.ox + x * view.ppt - half), top, Math.round(half * 2), Math.round(view.oy + y * view.ppt + (row + 1) * p) - top);
    }
    ctx.globalAlpha = 1;
  }

  /** Planks, leaves and stones on their way around: first those behind it, later those in front. */
  private pieces(ctx: CanvasRenderingContext2D, view: FrameView, tornado: Tornado, x: number, y: number, force: number, front: boolean): void {
    const p = nativePixel(view);
    const n = Math.round(FUNNEL.pieces * force * (0.5 + tornado.radius * 0.25));
    for (let k = 0; k < n; k++) {
      const roll = hash01(k, tornado.id, 911);
      const t = (hash01(k, tornado.id, 919) + this.clock * (0.1 + 0.12 * roll)) % 1;
      const angle = roll * TAU + this.clock * TAU * tornado.spin * (1.5 - 0.7 * t);
      const deep = Math.sin(angle);
      if (deep > 0 !== front || t < 1 - force) continue;
      const far = this.width(tornado, t) * (1.05 + 0.5 * hash01(k, tornado.id, 929));
      ctx.fillStyle = PIECES[k % PIECES.length];
      ctx.fillRect(
        Math.round(view.ox + (x + this.lean(tornado, t) + Math.cos(angle) * far) * view.ppt),
        Math.round(view.oy + (y - t * FUNNEL.height + deep * far * 0.35) * view.ppt),
        Math.max(1, Math.round(p * WIDE[k % WIDE.length])), Math.max(1, Math.round(p * TALL[k % TALL.length])),
      );
    }
  }

  /** Dust, leaves or spray from the ground. */
  private stir(tornado: Tornado, x: number, y: number, force: number, ground: readonly string[]): void {
    const { particles, dt } = this.fx;
    this.owed += dt * FUNNEL.dust * force;
    for (; this.owed >= 1; this.owed--) {
      const roll = hash01(Math.round(this.clock * 997), Math.round(this.owed * 31), 937);
      const angle = roll * 997 % TAU;
      const far = tornado.radius * (0.8 + 0.9 * ((roll * 61) % 1));
      const speed = TORNADO.spin * 0.4 * tornado.spin;
      const type = ground === FLAMES ? TYPE.flame : ground === FOAM ? TYPE.droplet : roll > 0.8 ? TYPE.leaf : TYPE.dust;
      particles.spawn(type, x + Math.cos(angle) * far, y + Math.sin(angle) * far * 0.6, 0.1, -Math.sin(angle) * speed, Math.cos(angle) * speed * 0.6, 1.2 + 4 * ((roll * 17) % 1));
    }
  }
}

/** What it sucks up here. */
function groundOf({ world, seasons }: Sim, x: number, y: number): readonly string[] {
  const i = world.at(x, y);
  if (i < 0 || world.isDeep(i)) return FOAM;
  if (seasons.snowAt(world, i) > 0.5) return SNOW;
  const { [i]: biome } = world.biome;
  return biome === BIOME.desert || biome === BIOME.beach || biome === BIOME.savanna ? SAND : EARTH;
}
