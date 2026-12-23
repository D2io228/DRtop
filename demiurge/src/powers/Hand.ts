import { HAND, STAGE } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { FLAG, NONE, STATE } from '../sim/Creatures';
import { SWIMS, VOICE } from '../sim/Kinds';
import { stay } from '../sim/Travel';

/** Longest step of the spring, seconds. */
const STEP = 1 / 120;
const DAMPING = 2 * Math.sqrt(HAND.stiffness);
/** Where the hand holds a body: this far above its feet. */
const GRIP = 0.6;
const MEMORY = 16;

/** The creature whose picture lies under a point, nearest first; -1 = nobody. */
export function creatureAt(s: Sim, x: number, y: number, zoom: number): number {
  const { pool } = s.animals;
  const reach = Math.min(HAND.reachMost, Math.max(HAND.reach, HAND.reachPx / zoom));
  let best = -1;
  let bestD = reach * reach;
  for (let i = 0; i < pool.count; i++) {
    if (pool.alive[i] === 0 || pool.state[i] === STATE.indoors) continue;
    const dx = pool.x[i] - x;
    // Bodies stand above their feet; fish lie flat under the surface.
    const dy = pool.y[i] - pool.z[i] - (SWIMS[pool.species[i]] === 1 ? 0 : 0.45) - y;
    const d = dx * dx + dy * dy + (pool.state[i] === STATE.dead ? 0.2 : 0);
    if (d >= bestD) continue;
    bestD = d;
    best = i;
  }
  return best;
}

/**
 * The Divine Hand. What it holds hangs on a critically damped spring and follows on real time;
 * let go, it flies with the speed of the last moments.
 */
export class Hand {
  private handle: number = NONE;
  /** Point the body hangs from, and its speed. */
  private x = 0;
  private y = 0;
  private vx = 0;
  private vy = 0;
  private lift = 0;
  /** Where the cursor was lately: x, y and age in milliseconds. */
  private readonly path = new Float32Array(MEMORY * 3);
  private steps = 0;

  /** Slot of the captive, or -1. */
  held(s: Sim): number {
    if (this.handle === NONE) return -1;
    const i = s.animals.pool.resolve(this.handle);
    if (i >= 0 && s.animals.pool.state[i] === STATE.held) return i;
    this.handle = NONE;
    return -1;
  }

  grab(s: Sim, i: number, x: number, y: number): void {
    const { pool } = s.animals;
    this.handle = pool.handle(i);
    stay(s, i);
    pool.state[i] = STATE.held;
    pool.vx[i] = pool.vy[i] = pool.vz[i] = 0;
    this.lift = pool.z[i];
    this.x = pool.x[i];
    this.y = pool.y[i] - pool.z[i] - GRIP;
    this.vx = this.vy = 0;
    this.steps = 0;
    this.remember(x, y, 0);
    s.effects.burst('dust', pool.x[i], pool.y[i], 0.6);
    s.effects.sound(VOICE[pool.species[i]], pool.x[i], pool.y[i], 0.9, 1.25);
  }

  /** Once per frame while something is held. */
  move(s: Sim, x: number, y: number, dt: number): void {
    const i = this.held(s);
    if (i < 0) return;
    this.remember(x, y, dt * 1000);
    for (let left = dt; left > 0; left -= STEP) {
      const step = Math.min(left, STEP);
      this.vx += (HAND.stiffness * (x - this.x) - DAMPING * this.vx) * step;
      this.vy += (HAND.stiffness * (y - this.y) - DAMPING * this.vy) * step;
      this.x += this.vx * step;
      this.y += this.vy * step;
      this.lift += (HAND.lift - this.lift) * Math.min(1, step * 14);
    }
    const { pool } = s.animals;
    const { w, h } = s.world;
    pool.x[i] = pool.prevX[i] = Math.min(w - 0.5, Math.max(0.5, this.x));
    pool.y[i] = pool.prevY[i] = Math.min(h - 0.5, Math.max(0.5, this.y + this.lift + GRIP));
    pool.z[i] = pool.prevZ[i] = this.lift;
    if (Math.abs(this.vx) > 1.5) pool.flags[i] = this.vx < 0 ? pool.flags[i] | FLAG.left : pool.flags[i] & ~FLAG.left;
  }

  /** Opens. A quick hand throws, a calm one sets down gently. */
  release(s: Sim): void {
    const i = this.held(s);
    this.handle = NONE;
    if (i < 0) return;
    const { pool } = s.animals;
    let [vx, vy] = this.speed();
    const speed = Math.hypot(vx, vy);
    if (speed < 2) {
      pool.z[i] = pool.prevZ[i] = Math.min(pool.z[i], 1);
      s.bodies.launch(s, i, vx, vy, 0);
      return;
    }
    const k = Math.min(1, HAND.maxThrow / speed);
    vx *= k;
    vy *= k;
    s.bodies.launch(s, i, vx, vy, HAND.toss + HAND.tossShare * speed * k);
    s.effects.sound('whoosh', pool.x[i], pool.y[i], Math.min(1.3, 0.3 + (speed * k) / 24), 0.7 + (speed * k) / 40);
    const tile = s.world.at(pool.x[i], pool.y[i]);
    if (tile >= 0 && s.world.treeStage[tile] !== STAGE.none) s.effects.burst('leaves', pool.x[i], pool.y[i], 1, 1);
  }

  private remember(x: number, y: number, dtMs: number): void {
    const { path } = this;
    path.copyWithin(3, 0, (MEMORY - 1) * 3);
    path[0] = x;
    path[1] = y;
    path[2] = 0;
    this.steps = Math.min(MEMORY, this.steps + 1);
    for (let k = 1; k < this.steps; k++) path[k * 3 + 2] += dtMs;
  }

  /** Mean speed of the cursor over the last moments, tiles per second. */
  private speed(): [number, number] {
    const { path } = this;
    let k = 1;
    while (k < this.steps - 1 && path[k * 3 + 2] < HAND.memoryMs) k++;
    const ms = k < this.steps ? path[k * 3 + 2] : 0;
    if (ms <= 0) return [0, 0];
    return [((path[0] - path[k * 3]) * 1000) / ms, ((path[1] - path[k * 3 + 1]) * 1000) / ms];
  }
}
