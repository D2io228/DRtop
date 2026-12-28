import { HURRICANE } from '../engine/config';
import type { Push } from './Push';

const { shape: B, reach: REACH, steps: STEPS } = HURRICANE;

/** Holland's profile: share of its strongest wind that a great storm has this many radii from its eye. */
export function holland(r: number): number {
  if (r <= 0) return 0;
  const near = r ** -B;
  return Math.sqrt(near * Math.exp(1 - near));
}

/** The same, looked up: it is asked for many places. It fades out toward the reach of the storm. */
const PROFILE = Float32Array.from({ length: STEPS + 2 }, (_, k) => {
  const r = (k / STEPS) * REACH;
  const rest = Math.max(0, 1 - Math.max(0, r / REACH - 0.5) * 2);
  return holland(r) * rest * rest * (3 - 2 * rest);
});
const COS = Math.cos(HURRICANE.inflow);
const SIN = Math.sin(HURRICANE.inflow);

/**
 * Puts the wind of a great storm in the place of the one that blows anyway (`out`), `dx`, `dy` tiles from
 * its eye. It turns with the clock (`spin` 1) or against it (-1) and inward; its own way (`vx`, `vy`, as a force)
 * makes it stronger on one side. In the eye it is calm. Returns the share of the old wind that is left.
 */
export function stormWind(dx: number, dy: number, radius: number, force: number, spin: number, vx: number, vy: number, out: Push): number {
  const square = dx * dx + dy * dy;
  if (square >= (REACH * radius) ** 2) return 1;
  const far = Math.sqrt(square);
  const r = far / radius;
  const at = (r / REACH) * STEPS;
  const k = Math.floor(at);
  const share = PROFILE[k] + (PROFILE[k + 1] - PROFILE[k]) * (at - k);
  const left = r < 1 ? 0 : 1 - Math.min(1, share);
  const speed = force * share;
  // Around the eye, and toward it.
  const nx = far > 0 ? dx / far : 0;
  const ny = far > 0 ? dy / far : 0;
  out.x = out.x * left + (-spin * ny * COS - nx * SIN) * speed + vx * share * HURRICANE.way;
  out.y = out.y * left + (spin * nx * COS - ny * SIN) * speed + vy * share * HURRICANE.way;
  return left;
}
