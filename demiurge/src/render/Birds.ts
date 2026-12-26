import { BIRDS, STAGE } from '../engine/config';
import type { Rng } from '../engine/Rng';
import type { World } from '../world/World';
import type { FrameView } from './Renderer';
import { sprites } from './Sprites';

const MAX = BIRDS.flocks * BIRDS.size[1];
const FLYING = 0;
const LANDING = 1;
const PERCHED = 2;
const GLIDE = 3;
const SITTING = 4;

/** Birds of one flock share a course and a mood. */
interface Flock {
  readonly from: number;
  size: number;
  x: number;
  y: number;
  /** Seconds until it changes between flying and resting. */
  left: number;
  resting: boolean;
}

/**
 * Flocks for the eye only: the simulation does not know them. A few follow the view, rest in
 * trees and scatter from anything loud (boids: cohesion, alignment, separation).
 */
export class Birds {
  private readonly x = new Float32Array(MAX);
  private readonly y = new Float32Array(MAX);
  private readonly z = new Float32Array(MAX);
  private readonly vx = new Float32Array(MAX);
  private readonly vy = new Float32Array(MAX);
  private readonly mode = new Uint8Array(MAX);
  private readonly perchX = new Float32Array(MAX);
  private readonly perchY = new Float32Array(MAX);
  /** Seconds of panic left. */
  private readonly fear = new Float32Array(MAX);
  private readonly flocks: Flock[] = [];
  private late = false;

  constructor(private readonly rng: Rng) {}

  begin(): void {
    this.flocks.length = 0;
  }

  /** Everything within `radius` takes off and flies apart. */
  scare(x: number, y: number, radius: number): void {
    for (const flock of this.flocks) {
      let woken = false;
      for (let i = flock.from; i < flock.from + flock.size; i++) {
        const dx = this.x[i] - x;
        const dy = this.y[i] - y;
        const d = Math.hypot(dx, dy);
        if (d > radius) continue;
        woken = true;
        this.mode[i] = FLYING;
        this.fear[i] = BIRDS.fright * this.rng.range(0.6, 1.2);
        this.vx[i] = (dx / Math.max(0.3, d)) * BIRDS.panic + this.rng.range(-2, 2);
        this.vy[i] = (dy / Math.max(0.3, d)) * BIRDS.panic + this.rng.range(-2, 2);
      }
      if (!woken) continue;
      flock.resting = false;
      flock.left = this.rng.range(BIRDS.fly[0], BIRDS.fly[1]);
    }
  }

  /** `late` = night has come: whoever still flies looks for a tree, and nobody leaves one. */
  update(world: World, view: FrameView, dt: number, late: boolean): void {
    if (this.flocks.length === 0) {
      if (late) return;
      this.gather(world, view);
    }
    this.late = late;
    for (const flock of this.flocks) {
      this.lead(world, view, flock, dt);
      for (let i = flock.from; i < flock.from + flock.size; i++) this.move(flock, i, dt);
    }
  }

  private gather(world: World, view: FrameView): void {
    for (let k = 0; k < BIRDS.flocks; k++) {
      const flock: Flock = { from: k * BIRDS.size[1], size: this.rng.int(BIRDS.size[0], BIRDS.size[1]), x: 0, y: 0, left: 0, resting: false };
      this.flocks.push(flock);
      this.enter(world, view, flock, k === 0);
    }
  }

  /** Puts a flock beside the view, on its way in, or (`inside`) right into it. */
  private enter(world: World, view: FrameView, flock: Flock, inside: boolean): void {
    const { rng } = this;
    const cx = (view.x0 + view.x1) / 2;
    const cy = (view.y0 + view.y1) / 2;
    const angle = rng.range(0, Math.PI * 2);
    const reach = inside ? 0.3 : 1;
    const x = cx + Math.cos(angle) * ((view.x1 - view.x0) * 0.5 + 8) * reach;
    const y = cy + Math.sin(angle) * ((view.y1 - view.y0) * 0.5 + 8) * reach;
    for (let i = flock.from; i < flock.from + flock.size; i++) {
      this.x[i] = x + rng.range(-3, 3);
      this.y[i] = y + rng.range(-3, 3);
      this.z[i] = rng.range(BIRDS.height[0], BIRDS.height[1]);
      this.vx[i] = -Math.cos(angle) * BIRDS.speed;
      this.vy[i] = -Math.sin(angle) * BIRDS.speed;
      this.mode[i] = FLYING;
      this.fear[i] = 0;
    }
    flock.resting = false;
    flock.left = rng.range(BIRDS.fly[0], BIRDS.fly[1]);
    this.aim(world, view, flock);
  }

  /** Chooses the next place: a wood in or near the view if there is one, otherwise anywhere. */
  private aim(world: World, view: FrameView, flock: Flock): void {
    const { rng } = this;
    flock.x = rng.range(view.x0, view.x1);
    flock.y = rng.range(view.y0, view.y1);
    for (let n = 0; n < 30; n++) {
      const x = rng.range(view.x0, view.x1);
      const y = rng.range(view.y0, view.y1);
      if (!isTree(world, Math.floor(x), Math.floor(y))) continue;
      flock.x = x;
      flock.y = y;
      return;
    }
  }

  private lead(world: World, view: FrameView, flock: Flock, dt: number): void {
    const first = flock.from;
    const beyond = BIRDS.beyond;
    const x = this.x[first];
    const y = this.y[first];
    if (x < view.x0 - beyond || x > view.x1 + beyond || y < view.y0 - beyond || y > view.y1 + beyond) {
      // Nobody arrives at night.
      if (!this.late) this.enter(world, view, flock, false);
      return;
    }
    if (this.late) flock.left = flock.resting ? Math.max(flock.left, this.rng.range(0, BIRDS.wake) + dt) : Math.min(flock.left, BIRDS.toBed);
    flock.left -= dt;
    if (flock.left > 0) {
      if (!flock.resting && Math.hypot(x - flock.x, y - flock.y) < 3) this.aim(world, view, flock);
      return;
    }
    if (flock.resting) {
      flock.resting = false;
      flock.left = this.rng.range(BIRDS.fly[0], BIRDS.fly[1]);
      for (let i = first; i < first + flock.size; i++) this.mode[i] = FLYING;
      this.aim(world, view, flock);
      return;
    }
    this.settle(world, flock);
  }

  /** Every bird looks for a tree of its own around the place the flock is heading for. */
  private settle(world: World, flock: Flock): void {
    const { rng } = this;
    let found = 0;
    for (let i = flock.from; i < flock.from + flock.size; i++) {
      for (let n = 0; n < 12; n++) {
        const x = Math.floor(flock.x + rng.range(-4, 4));
        const y = Math.floor(flock.y + rng.range(-3, 3));
        if (!isTree(world, x, y)) continue;
        this.perchX[i] = x + rng.range(0.25, 0.75);
        this.perchY[i] = y + 0.6;
        this.mode[i] = LANDING;
        found++;
        break;
      }
    }
    // No wood here: fly on and try again later, at night in another country.
    flock.resting = found > flock.size / 2;
    flock.left = flock.resting ? rng.range(BIRDS.rest[0], BIRDS.rest[1]) : 4;
    if (flock.resting) return;
    for (let i = flock.from; i < flock.from + flock.size; i++) this.mode[i] = FLYING;
    if (this.late) flock.x += BIRDS.beyond * 4;
  }

  private move(flock: Flock, i: number, dt: number): void {
    if (this.mode[i] === PERCHED) return;
    if (this.fear[i] > 0) this.fear[i] -= dt;
    else if (this.mode[i] === LANDING) {
      if (this.land(i, dt)) return;
    } else this.steer(flock, i, dt);
    this.x[i] += this.vx[i] * dt;
    this.y[i] += this.vy[i] * dt;
    const high = this.mode[i] === LANDING ? BIRDS.perch : BIRDS.height[0] + ((i * 7) % 11) / 11 * (BIRDS.height[1] - BIRDS.height[0]);
    this.z[i] += (high - this.z[i]) * Math.min(1, dt * 1.6);
  }

  /** Slows down toward the branch. Returns true once it sits. */
  private land(i: number, dt: number): boolean {
    const dx = this.perchX[i] - this.x[i];
    const dy = this.perchY[i] - this.y[i];
    const d = Math.hypot(dx, dy);
    if (d < 0.25 && Math.abs(this.z[i] - BIRDS.perch) < 0.2) {
      this.mode[i] = PERCHED;
      this.x[i] = this.perchX[i];
      this.y[i] = this.perchY[i];
      this.z[i] = BIRDS.perch;
      return true;
    }
    const speed = Math.min(BIRDS.speed, 0.6 + d * 1.6);
    const pull = Math.min(1, dt * 5);
    this.vx[i] += ((dx / Math.max(0.01, d)) * speed - this.vx[i]) * pull;
    this.vy[i] += ((dy / Math.max(0.01, d)) * speed - this.vy[i]) * pull;
    return false;
  }

  private steer(flock: Flock, i: number, dt: number): void {
    const { x, y, vx, vy } = this;
    let cx = 0;
    let cy = 0;
    let ax = 0;
    let ay = 0;
    let px = 0;
    let py = 0;
    for (let j = flock.from; j < flock.from + flock.size; j++) {
      cx += x[j];
      cy += y[j];
      ax += vx[j];
      ay += vy[j];
      const dx = x[i] - x[j];
      const dy = y[i] - y[j];
      const d2 = dx * dx + dy * dy;
      if (j === i || d2 > BIRDS.near * BIRDS.near) continue;
      const d = Math.sqrt(d2) + 0.01;
      px += (dx / d) * (1 - d / BIRDS.near);
      py += (dy / d) * (1 - d / BIRDS.near);
    }
    const n = flock.size;
    const toX = flock.x - x[i];
    const toY = flock.y - y[i];
    const far = Math.hypot(toX, toY) + 0.01;
    let wx = (toX / far) * BIRDS.steer + (cx / n - x[i]) * BIRDS.together + (ax / n - vx[i]) * BIRDS.align + px * BIRDS.apart;
    let wy = (toY / far) * BIRDS.steer + (cy / n - y[i]) * BIRDS.together + (ay / n - vy[i]) * BIRDS.align + py * BIRDS.apart;
    // Everybody has a small will of their own, so the flock breathes.
    wx += Math.sin(x[i] * 0.7 + i) * 2;
    wy += Math.cos(y[i] * 0.7 + i * 2) * 2;
    vx[i] += wx * dt;
    vy[i] += wy * dt;
    const speed = Math.hypot(vx[i], vy[i]);
    const wanted = speed + (BIRDS.speed - speed) * Math.min(1, dt * 3);
    vx[i] *= wanted / Math.max(0.01, speed);
    vy[i] *= wanted / Math.max(0.01, speed);
  }

  draw(ctx: CanvasRenderingContext2D, view: FrameView): void {
    const store = sprites();
    const { atlas } = store;
    const solid = ctx.globalAlpha;
    for (const flock of this.flocks) {
      for (let i = flock.from; i < flock.from + flock.size; i++) {
        const x = this.x[i];
        const y = this.y[i];
        const z = this.z[i];
        if (x < view.x0 - 2 || x > view.x1 + 2 || y < view.y0 - 2 || y > view.y1 + 8) continue;
        const left = this.vx[i] < 0 ? 1 : 0;
        if (this.mode[i] === PERCHED) {
          atlas.draw(ctx, view, store.bird(SITTING, i & 1), x, y - z);
          continue;
        }
        ctx.globalAlpha = solid * 0.5;
        atlas.draw(ctx, view, store.shadow(0), x, y);
        ctx.globalAlpha = solid;
        // Flaps in bursts and glides in between.
        const beat = view.time * BIRDS.flapsPerSecond + i * 1.7;
        const glides = this.fear[i] <= 0 && Math.sin(view.time * 0.8 + i) > 0.55;
        atlas.draw(ctx, view, store.bird(glides ? GLIDE : Math.floor(beat) & 3, left), x, y - z);
      }
    }
  }
}

function isTree(world: World, x: number, y: number): boolean {
  if (!world.inside(x, y)) return false;
  const stage = world.treeStage[y * world.w + x];
  return stage === STAGE.mature || stage === STAGE.old || stage === STAGE.snag;
}
