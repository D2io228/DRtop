import { fearWater } from '../physics/HighGround';
import type { Sim } from '../engine/Sim';

/** Up to this many burning tiles are faster to walk through than the ground around. */
const FEW_FIRES = 60;
/** Tiles around a creature that are searched for flames. Other terrors are measured on this scale. */
export const REACH = 4;

/** The nearest burning tile and its distance. */
export interface Heat {
  fireAt: number;
  fireX: number;
  fireY: number;
  /** Number of the dragon that spreads this fear, 0 = real flames, or one of DREAD. */
  dragon: number;
}

/** What people and animals run from as if it were fire. */
export const DREAD = { lava: -1, quake: -2, tornado: -3, slide: -5, water: -6 } as const;

/** Lava close by, ground that shakes, and a funnel that comes near. */
export function dread(s: Sim, px: number, py: number, out: Heat): void {
  if (s.lava.tiles.length > 0) s.lava.scare(s.world, px, py, out);
  if (s.quakes.list.length > 0) s.quakes.scare(px, py, out);
  if (s.tornadoes.list.length > 0) s.tornadoes.scare(px, py, out);
  if (s.planet.smoke.any) s.planet.smoke.scare(px, py, out);
  if (s.slopes.slides.busy) s.slopes.scare(px, py, out);
  if (s.floods.list.length > 0 || s.greatWaves.list.length > 0) fearWater(s, px, py, out);
}

/** Finds the nearest flames within a few tiles. `out.fireAt` must be reset by the caller. */
export function feelHeat(s: Sim, px: number, py: number, out: Heat): void {
  const { world, fire } = s;
  if (fire.tiles.length < FEW_FIRES && !anyFire(s, px, py)) return;
  const x1 = Math.min(world.w - 1, Math.floor(px) + REACH);
  const y1 = Math.min(world.h - 1, Math.floor(py) + REACH);
  for (let y = Math.max(0, Math.floor(py) - REACH); y <= y1; y++) {
    for (let x = Math.max(0, Math.floor(px) - REACH); x <= x1; x++) {
      if (world.fire[y * world.w + x] === 0) continue;
      const d = Math.hypot(x + 0.5 - px, y + 0.5 - py);
      if (d >= out.fireAt) continue;
      out.fireAt = d;
      out.fireX = x + 0.5;
      out.fireY = y + 0.5;
      out.dragon = 0;
    }
  }
}

/** Is one of a handful of burning tiles close enough? */
function anyFire(s: Sim, px: number, py: number): boolean {
  const { tiles } = s.fire;
  const { w } = s.world;
  for (let k = 0; k < tiles.length; k++) {
    if (Math.abs((tiles[k] % w) - px) < REACH + 2 && Math.abs(((tiles[k] / w) | 0) - py) < REACH + 2) return true;
  }
  return false;
}
