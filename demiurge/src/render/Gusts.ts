import { SWAY, TICKS_PER_SECOND } from '../engine/config';
import { hash2 } from '../engine/Rng';
import type { Sim } from '../engine/Sim';
import type { Push } from '../physics/Push';
import { POSE } from './art/Easel';
import type { FrameView } from './Renderer';

interface Shock {
  x: number;
  y: number;
  radius: number;
  leftMs: number;
}
const MAX_SHOCKS = 8;

/** The gusts of `physics/Air` as they are seen: what bends here is what they hit. */
export class Gusts {
  private sim: Sim | null = null;
  /** Ticks since the last run of the air. */
  private later = 0;
  private clock = 0;
  /** While years rush by, single gusts blur into a steady wind: 0 = every one is seen, 1 = none. */
  private blur = 0;
  private seenAt = 0;
  private readonly shocks: Shock[] = [];
  private readonly here: Push = { x: 0, y: 0 };
  private calm = false;

  begin(sim: Sim | null): void {
    this.sim = sim;
    this.seenAt = sim?.tick ?? 0;
    this.blur = 0;
    this.shocks.length = 0;
  }

  update(view: FrameView, dt: number): void {
    const { sim } = this;
    this.calm = view.reduceMotion;
    if (!sim) return;
    const now = sim.tick + view.alpha;
    const pace = ((now - this.seenAt) / TICKS_PER_SECOND) * (1000 / Math.max(1, view.dtMs));
    const wanted = Math.max(0, Math.min(1, (pace - SWAY.rush[0]) / (SWAY.rush[1] - SWAY.rush[0])));
    this.blur += (wanted - this.blur) * 0.1;
    this.seenAt = now;
    this.later = now - sim.air.ranAt;
    this.clock += dt;
    for (let k = this.shocks.length - 1; k >= 0; k--) {
      this.shocks[k].leftMs -= dt * 1000;
      if (this.shocks[k].leftMs <= 0) this.shocks.splice(k, 1);
    }
  }

  /** Everything around sways hard for a second. */
  shock(x: number, y: number, radius: number): void {
    if (this.shocks.length >= MAX_SHOCKS) this.shocks.shift();
    this.shocks.push({ x, y, radius, leftMs: SWAY.shockMs });
  }

  /** Strength of the gust that runs over a place, 0..1: in a calm it is hardly more than a breath. */
  at(x: number, y: number): number {
    const gust = this.wave(x, y);
    return gust === 0 || !this.sim ? 0 : gust * Math.min(1, 0.3 + this.sim.air.forceAt(x, y) * 1.1);
  }

  /** The gust alone, whatever wind it is a part of. */
  wave(x: number, y: number): number {
    const { sim, blur } = this;
    if (!sim) return 0;
    return (sim.air.gust(x, y, this.later) * (1 - blur) + SWAY.mean * blur) * (this.calm ? 0.6 : 1);
  }

  /** Pose of a tree: upright, its crown leaning with the wind, or in a gale bent as far as it can. */
  pose(x: number, y: number): number {
    const { sim, here, clock } = this;
    const own = hash2(x, y, 409);
    for (const shock of this.shocks) {
      const dx = x - shock.x;
      const dy = y - shock.y;
      if (dx * dx + dy * dy > shock.radius * shock.radius) continue;
      const swing = Math.sin(clock * SWAY.shockRate * 2 + (own & 7) * 0.2);
      if (swing > 0.35) return POSE.east;
      if (swing < -0.35) return POSE.west;
      return POSE.rest;
    }
    if (!sim) return POSE.rest;
    const force = sim.air.at(x + 0.5, y + 0.5, here);
    const gust = this.wave(x, y);
    const beat = Math.sin(clock * SWAY.swing * Math.PI * 2 * (0.8 + (own & 15) * 0.025 + Math.min(1, force) * 0.8) + (own >>> 4));
    const east = here.x >= 0;
    // The load of a gust bends it; between two gusts it springs back, or only trembles.
    const bend = force * (0.62 + gust * 0.86) + beat * (this.calm ? 0.05 : 0.12);
    if (bend > SWAY.gale + ((own >> 5) & 7) * 0.03) return east ? POSE.galeEast : POSE.galeWest;
    if (bend < SWAY.lean + (beat < -0.6 ? 0.14 : 0)) return POSE.rest;
    return east ? POSE.east : POSE.west;
  }
}
