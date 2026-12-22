import { SWAY } from '../engine/config';
import { hash2 } from '../engine/Rng';
import type { Wind } from '../sim/Wind';
import { POSE } from './art/Easel';

interface Shock {
  x: number;
  y: number;
  radius: number;
  leftMs: number;
}
const MAX_SHOCKS = 8;

/** Gusts as waves that travel over the map with the one wind of the simulation. */
export class Gusts {
  private wind: Wind | null = null;
  private travel = 0;
  private clock = 0;
  private readonly shocks: Shock[] = [];
  private calm = false;

  begin(wind: Wind | null): void {
    this.wind = wind;
    this.shocks.length = 0;
  }

  update(dt: number, reduceMotion: boolean): void {
    const { wind } = this;
    this.calm = reduceMotion;
    if (!wind) return;
    this.clock += dt;
    this.travel += (SWAY.gustSpeed * (0.35 + wind.strength) * dt) / SWAY.gustLength;
    // Wrapped at a full turn of the wave powers, long before floats lose precision.
    if (this.travel > 4096) this.travel -= 4096;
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

  /** Strength of the gust at a place, 0..1: a steep front, a long tail, bent and uneven. */
  at(x: number, y: number): number {
    const { wind } = this;
    if (!wind) return 0;
    const along = (x * wind.x + y * wind.y) / SWAY.gustLength;
    const across = (y * wind.x - x * wind.y) / SWAY.gustLength;
    const phase = along - this.travel + 0.35 * Math.sin(across * 3.1) + 0.15 * Math.sin(across * 7.7 + 1.3);
    const wave = Math.floor(phase);
    const front = phase - wave;
    const shape = front > 0.84 ? (1 - front) / 0.16 : front > 0.4 ? (front - 0.4) / 0.44 : 0;
    if (shape === 0) return 0;
    const power = 0.62 + 0.38 * Math.sin(wave * 2.39996 + across * 2.3);
    return shape * power * Math.min(1, 0.3 + wind.strength * 1.1) * (this.calm ? 0.6 : 1);
  }

  /** Pose of a tree: upright, or its crown one pixel along the wind. */
  pose(x: number, y: number): number {
    const own = hash2(x, y, 409);
    for (const shock of this.shocks) {
      const dx = x - shock.x;
      const dy = y - shock.y;
      if (dx * dx + dy * dy > shock.radius * shock.radius) continue;
      const swing = Math.sin(this.clock * SWAY.shockRate * 2 + (own & 7) * 0.2);
      if (swing > 0.35) return POSE.east;
      if (swing < -0.35) return POSE.west;
      return POSE.rest;
    }
    const gust = this.at(x, y);
    const beat = Math.sin(this.clock * SWAY.swing * Math.PI * 2 * (0.8 + (own & 15) * 0.025) + (own >>> 4));
    // In a gust the crown leans and springs back; between gusts it only stirs now and then.
    if (gust + beat * 0.2 < SWAY.lean + (beat < -0.6 ? 0.3 : 0)) return POSE.rest;
    return (this.wind?.x ?? 1) >= 0 ? POSE.east : POSE.west;
  }
}
