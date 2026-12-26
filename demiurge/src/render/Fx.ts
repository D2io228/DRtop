import { BEAM, CAMERA, FLASH, PUNCH, QUALITY, SHAKE, SHOW, SPAWN, SWAY, type BurstId } from '../engine/config';
import { BURSTS, EFFECT, SOUNDS, type SoundId } from '../engine/Effects';
import type { Rng } from '../engine/Rng';
import type { Sim } from '../engine/Sim';
import type { Camera } from './Camera';
import { Glow } from './Glow';
import { Gusts } from './Gusts';
import { Labels } from './Labels';
import { Particles } from './Particles';
import type { FrameView, RenderLayer } from './Renderer';

export interface Bolt {
  x: number;
  y: number;
  /** Where it ends above the ground. */
  z: number;
  /** 1 = thrown by a god, less = out of a thunderstorm. */
  force: number;
  seed: number;
  ageMs: number;
}
export interface FallingTree {
  x: number;
  y: number;
  species: number;
  slot: number;
  side: number;
  ageMs: number;
  /** From CROWN; -1 until it is first drawn. */
  look: number;
}
/** A shockwave running outward. */
export interface Blast {
  x: number;
  y: number;
  radius: number;
  ageMs: number;
}
/** A shaft of light; `color` 0 = knowledge, else aura kind + 1. */
export interface Beam {
  x: number;
  y: number;
  color: number;
  ageMs: number;
}
/** A creature that has just appeared. */
export interface Newborn {
  slot: number;
  ageMs: number;
}
const MAX_BLASTS = 16;
const MAX_BOLTS = 12;
const BOLT_MS = 340;
const MAX_FALLING = 200;
/** Bursts are pointless where a tile is smaller than this many CSS pixels; small ones sooner. */
const MIN_ZOOM = 2;
const SMALL_ZOOM = 8;
const SMALL = new Set<BurstId>(['heart', 'zzz', 'fur', 'droplets', 'sweat', 'dust', 'steam', 'leaves', 'splash']);
const BURST_ZOOM = BURSTS.map((id) => (SMALL.has(id) ? SMALL_ZOOM : MIN_ZOOM));

/** Carries out the wishes of the simulation: particles, light, shaking, flashes. First layer of a frame. */
export class Fx implements RenderLayer {
  readonly id = 'effects';
  readonly particles: Particles;
  readonly gusts = new Gusts();
  readonly glow = new Glow();
  readonly labels = new Labels();
  readonly bolts: Bolt[] = [];
  readonly falling: FallingTree[] = [];
  readonly blasts: Blast[] = [];
  readonly newborn: Newborn[] = [];
  readonly beams: Beam[] = [];
  /** Offset of the shaking screen in CSS pixels. */
  shakeX = 0;
  shakeY = 0;
  /** Opacity of the white flash. */
  flash = 0;
  /** Milliseconds the sky stays dark before lightning. */
  darkMs = 0;
  /** Pace of visual time: 0 while paused, a little faster at high game speeds. */
  pace = 1;
  /** Wanted share of decoration, and the current one on its way there (0..1). */
  decorated = 1;
  decoration = 1;
  /** Seconds that passed for the effects in this frame. */
  dt = 0;
  /** A sound at a place in the world. */
  onSound: (id: SoundId, x: number, y: number, gain: number, pitch: number) => void = () => {};
  /** Something frightened all birds within a radius. */
  onScare: (x: number, y: number, radius: number) => void = () => {};
  /** Something shook a plant or grass; what flies off depends on the season. `species` and `stage` of a tree that is gone. */
  onLeaves: (x: number, y: number, z: number, amount: number, dx: number, dy: number, species?: number, stage?: number) => void = () => {};
  private sim: Sim | null = null;
  private trauma = 0;
  private flashHoldMs = 0;
  private flashPeak = 0;
  private stopMs = 0;

  constructor(
    private readonly camera: Camera,
    private readonly rng: Rng,
    private readonly freeze: (ms: number) => void,
  ) {
    this.particles = new Particles(rng);
  }

  begin(sim: Sim | null): void {
    this.sim = sim;
    this.particles.clear();
    this.labels.clear();
    this.gusts.begin(sim?.wind ?? null);
    this.bolts.length = 0;
    this.falling.length = this.blasts.length = this.newborn.length = this.beams.length = 0;
    this.trauma = this.flash = this.darkMs = this.flashHoldMs = this.stopMs = 0;
    this.shakeX = this.shakeY = 0;
  }

  draw(_: CanvasRenderingContext2D, view: FrameView): void {
    const { sim } = this;
    if (!sim) return;
    this.drain(sim, view);
    // A hit-stop holds the particles as well as the world.
    this.stopMs = Math.max(0, this.stopMs - view.dtMs);
    this.dt = this.stopMs > 0 ? 0 : (Math.min(view.dtMs, 100) / 1000) * this.pace;
    const step = view.dtMs / 1000 / QUALITY.fadeS;
    this.decoration += Math.max(-step, Math.min(step, this.decorated - this.decoration));
    this.gusts.update(this.dt, view.reduceMotion);
    this.particles.update(this.dt, sim.wind);
    this.labels.update(view.dtMs);
    this.age(this.bolts, view.dtMs, BOLT_MS);
    this.age(this.falling, this.dt * 1000, SWAY.fallMs * 2);
    this.age(this.blasts, view.dtMs, SHOW.blastMs);
    this.age(this.newborn, view.dtMs, SPAWN.flashMs);
    this.age(this.beams, view.dtMs, BEAM.fallMs + BEAM.stayMs + BEAM.fadeMs);
    this.darkMs = Math.max(0, this.darkMs - view.dtMs);
    this.shake(view);
    this.fadeFlash(view);
  }

  /** Chance for things that only the eye sees. */
  random(): number {
    return this.rng.float();
  }

  /** A burst if it can be seen. */
  burst(id: BurstId, x: number, y: number, z = 0, amount = 1, dx = 0, dy = 0, track = -1): void {
    this.particles.burst(id, x, y, z, amount, dx, dy, track);
  }

  /** Stops the world for a moment and kicks the camera. */
  impact(ms: number): void {
    if (this.camera.reduceMotion) return;
    this.stopMs = ms;
    this.freeze(ms);
    this.camera.punch = PUNCH;
  }

  private drain(sim: Sim, view: FrameView): void {
    const fx = sim.effects;
    const mask = fx.kind.length - 1;
    for (; fx.head < fx.tail; fx.head++) {
      const i = fx.head & mask;
      const x = fx.x[i];
      const y = fx.y[i];
      const amount = fx.amount[i];
      switch (fx.kind[i]) {
        case EFFECT.burst:
          if (!this.sees(view, x, y) || view.zoom < BURST_ZOOM[fx.id[i]]) break;
          if (BURSTS[fx.id[i]] === 'leaves') this.onLeaves(x, y, fx.z[i], amount, fx.vx[i], fx.vy[i]);
          else this.burst(BURSTS[fx.id[i]], x, y, fx.z[i], amount, fx.vx[i], fx.vy[i]);
          break;
        case EFFECT.sound:
          this.onSound(SOUNDS[fx.id[i]], x, y, amount, fx.vx[i]);
          break;
        case EFFECT.shake:
          this.trauma = Math.min(1, this.trauma + amount * this.nearness(view, x, y));
          break;
        case EFFECT.flash:
          this.startFlash(amount * this.nearness(view, x, y), view.reduceMotion);
          break;
        case EFFECT.stop:
          if (this.sees(view, x, y)) this.impact(amount);
          break;
        case EFFECT.bolt:
          if (this.bolts.length >= MAX_BOLTS) this.bolts.shift();
          this.bolts.push({ x, y, z: fx.z[i], force: amount, seed: this.rng.int(0, 1 << 20), ageMs: 0 });
          break;
        case EFFECT.sway:
          this.gusts.shock(x, y, amount);
          break;
        case EFFECT.birds:
          this.onScare(x, y, amount);
          break;
        case EFFECT.blast:
          if (this.blasts.length < MAX_BLASTS) this.blasts.push({ x, y, radius: amount, ageMs: 0 });
          break;
        case EFFECT.born:
          this.newborn.push({ slot: amount, ageMs: 0 });
          break;
        case EFFECT.beam:
          if (this.beams.length < MAX_BLASTS) this.beams.push({ x, y, color: fx.id[i], ageMs: 0 });
          break;
        case EFFECT.dark:
          if (!view.reduceMotion) this.darkMs = amount;
          break;
        case EFFECT.fell:
          this.fell(view, x, y, fx.id[i], amount);
          break;
        default:
      }
    }
  }

  private fell(view: FrameView, x: number, y: number, id: number, side: number): void {
    if (!this.sees(view, x, y)) return;
    if (this.falling.length < MAX_FALLING) {
      this.falling.push({ x, y, species: id >> 3, slot: id & 7, side, ageMs: 0, look: -1 });
    }
    this.onLeaves(x, y, 1, 1, side * 1.5, 0, id >> 3, id & 7);
    this.burst('dust', x + side, y, 0, 0.6);
  }

  /** Is a place on screen, or just beside it, and close enough to make out details? */
  private sees(view: FrameView, x: number, y: number): boolean {
    return view.zoom >= MIN_ZOOM && x > view.x0 - 3 && x < view.x1 + 3 && y > view.y0 - 3 && y < view.y1 + 6;
  }

  /** 1 = in the middle of the view, falling to 0 far outside; weaker from high above. */
  private nearness(view: FrameView, x: number, y: number): number {
    const reach = Math.max(8, (Math.max(view.width, view.height) / view.ppt) * 0.9);
    const d = Math.hypot(x - this.camera.x, y - this.camera.y) / reach;
    return Math.max(0, 1.25 - d) * Math.min(1, 0.35 + view.zoom / CAMERA.revealZoom);
  }

  private startFlash(strength: number, calm: boolean): void {
    const peak = FLASH.alpha * Math.min(1, strength) * (calm ? FLASH.calm : 1);
    if (peak <= this.flash) return;
    this.flash = this.flashPeak = peak;
    this.flashHoldMs = FLASH.holdMs;
  }

  private fadeFlash(view: FrameView): void {
    if (this.flash === 0) return;
    if (this.flashHoldMs > 0) this.flashHoldMs -= view.dtMs;
    else this.flash = Math.max(0, this.flash - (this.flashPeak * view.dtMs) / FLASH.fadeMs);
  }

  private shake(view: FrameView): void {
    this.trauma = Math.max(0, this.trauma - (SHAKE.decay * view.dtMs) / 1000);
    if (this.trauma === 0 || view.reduceMotion) {
      this.shakeX = this.shakeY = 0;
      return;
    }
    const reach = this.trauma * this.trauma * SHAKE.pixels;
    const t = view.time * SHAKE.frequency;
    // Smooth, never repeating: sums of waves without a common period.
    this.shakeX = reach * (Math.sin(t * 2.1) * 0.6 + Math.sin(t * 3.7 + 1) * 0.4);
    this.shakeY = reach * (Math.sin(t * 2.6 + 2) * 0.6 + Math.sin(t * 4.3 + 4) * 0.4);
  }

  private age(list: Array<{ ageMs: number }>, dtMs: number, limitMs: number): void {
    for (let k = list.length - 1; k >= 0; k--) {
      list[k].ageMs += dtMs;
      if (list[k].ageMs >= limitMs) list.splice(k, 1);
    }
  }
}
