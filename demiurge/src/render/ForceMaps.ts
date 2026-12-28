import { FORCE_MAPS, FORCES, SEA, SLOPES, WATER, type ScaleId } from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { World } from '../world/World';
import { hexToPixel, ramp, type Pixel } from './Palette';
import { planetColor, type PlanetMode } from './PlanetMaps';

export type ForceMode = 'wind' | 'waters' | 'dangers' | PlanetMode;
export const isForce = (mode: string): mode is ForceMode => mode in FORCE_MAPS.ticks;

/** Colors of the legend and of the map. */
export const FORCE_COLORS = {
  river: '#4f8fd0', risen: '#f0b44c', flood: '#8a6bd8',
  gives: '#d8433f', near: '#eda03e', plain: '#5a7fe0', coast: '#49b7c9',
} as const;
const PIXELS = Object.fromEntries(Object.entries(FORCE_COLORS).map(([key, hex]) => [key, hexToPixel(hex)])) as Record<keyof typeof FORCE_COLORS, Pixel>;
const DIM = ((hexToPixel(ramp('voidMist').hex[0]) & 0x00ffffff) | (150 << 24)) >>> 0;
const DEEP = ((hexToPixel(ramp('voidMist').hex[0]) & 0x00ffffff) | (90 << 24)) >>> 0;
/** Depth above the usual (height units) from which a river counts as risen: half a meter. */
const RISEN = 0.5 / FORCES.meters;
/** A slope that just holds is one to keep an eye on. */
const NEAR = 1.2;

/** What water, waves and slopes threaten here; 0 = nothing. */
export function dangerAt(s: Sim, i: number): keyof typeof FORCE_COLORS | null {
  const { world, slopes, waters, seas } = s;
  if (world.isDeep(i)) return null;
  const { w } = world;
  if (slopes.hold.gradeOf(world, i) >= SLOPES.steep * 0.8) {
    const safety = slopes.steadiness(s, i);
    if (safety < 1.04) return 'gives';
    if (safety < NEAR) return 'near';
  }
  const x = i % w;
  const y = (i / w) | 0;
  const surf = seas.exposureAt(x + 0.5, y + 0.5);
  if (surf > FORCE_MAPS.wild) return 'coast';
  const above = world.height[i] - SEA;
  if (surf > 0.02 && above < FORCE_MAPS.coast) return 'plain';
  const { beds } = waters;
  const bed = beds.outlet[i];
  if (bed < 0 || world.water[bed] !== WATER.river || bed === i) return null;
  // Close to the river, and hardly above it.
  const near = Math.abs((bed % w) - x) + Math.abs(((bed / w) | 0) - y);
  return near < 14 && world.height[i] - world.height[bed] < FORCE_MAPS.plain ? 'plain' : null;
}

/** Color of one tile per map of the forces. `shade` looks a value up on one of the scales. */
export function forceColor(mode: ForceMode, s: Sim, world: World, i: number, shade: (id: ScaleId, v: number) => Pixel): Pixel {
  if (mode !== 'wind' && mode !== 'waters' && mode !== 'dangers') return planetColor(mode, s, world, i, shade);
  const x = (i % world.w) + 0.5;
  const y = ((i / world.w) | 0) + 0.5;
  if (mode === 'wind') return shade('wind', s.air.forceAt(x, y));
  if (mode === 'dangers') {
    const danger = dangerAt(s, i);
    return danger ? PIXELS[danger] : world.isDeep(i) ? DEEP : DIM;
  }
  const water = world.water[i];
  if (water === WATER.ocean) return shade('waves', s.seas.heightAt(x, y));
  if (water === WATER.lake) return PIXELS.river;
  const deep = s.waters.depthAt(i);
  if (water === WATER.river) return deep > RISEN ? PIXELS.risen : PIXELS.river;
  return deep > RISEN * 0.3 ? PIXELS.flood : shade('soak', world.soak[i] / 255);
}
