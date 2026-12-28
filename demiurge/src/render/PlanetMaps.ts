import { WATER, type ScaleId } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { firmnessAt } from '../planet/Firmness';
import { hazardsAt, PERILS } from '../planet/Hazards';
import { SEAM } from '../planet/Plates';
import type { World } from '../world/World';
import { hexToPixel, ramp, type Pixel } from './Palette';

export const PLANET_MODES = ['air', 'ground', 'pressure', 'currents', 'plates', 'wells', 'wear', 'firm', 'hazards'] as const;
export type PlanetMode = (typeof PLANET_MODES)[number];

/** Seams of the crust by what the plates do there; the plates themselves are two quiet tones. */
export const PLATE_COLORS = { presses: '#e0653f', parts: '#4fa7c9', slips: '#d9b44a', land: '#6d7a5e', ocean: '#3d5673' } as const;
const PIXELS = Object.fromEntries(Object.entries(PLATE_COLORS).map(([key, hex]) => [key, hexToPixel(hex)])) as Record<keyof typeof PLATE_COLORS, Pixel>;
const SHADED = { land: hexToPixel('#7f8d6c'), ocean: hexToPixel('#486583') };
const DARK = hexToPixel(ramp('voidMist').hex[0]);
const DIM = ((DARK & 0x00ffffff) | (150 << 24)) >>> 0;
const DEEP = ((DARK & 0x00ffffff) | (90 << 24)) >>> 0;
const TIGHT = hexToPixel('#fff0b8');
/** Share of what the rock bears from which on a seam glows. */
const GLOWS = 0.6;
/** Metres per height unit of the land. */
export const LAND_METERS = 8000;
const chances = new Float32Array(PERILS.length);

/** Color of one tile on the maps of the planet. `shade` looks a value up on a scale. */
export function planetColor(mode: PlanetMode, s: Sim, world: World, i: number, shade: (id: ScaleId, v: number) => Pixel): Pixel {
  const { planet } = s;
  const x = (i % world.w) + 0.5;
  const y = ((i / world.w) | 0) + 0.5;
  const deep = world.isDeep(i);
  switch (mode) {
    case 'air':
      return shade('temperature', s.seasons.airAt(world, i));
    case 'ground':
      return shade('ground', surfaceAt(s, i));
    case 'pressure':
      return shade('pressure', planet.pressure.smoothAt(x, y));
    case 'currents':
      return world.water[i] === WATER.ocean ? shade('currents', s.kit.climate.currents.speedAt(x, y)) : DIM;
    case 'plates':
      return plate(s, x, y);
    case 'wells':
      return deep ? DEEP : shade('wells', planet.aquifers.smoothAt(x, y));
    case 'wear':
      return shade('wear', (world.height[i] - planet.relief.first[i]) * LAND_METERS);
    case 'firm':
      return deep ? DEEP : shade('firm', firmnessAt(world, i));
    case 'hazards':
      return shade('hazards', hazardsAt(s, i, chances));
  }
}

/** Water below the ice does not get colder than it can. */
export const surfaceAt = ({ world, planet: { warmth } }: Sim, i: number): number =>
  world.water[i] !== WATER.none && world.ice[i] === 0 ? Math.max(world.water[i] === WATER.ocean ? -1.8 : 0, warmth.ground[i]) : warmth.ground[i];

function plate({ planet: { crust } }: Sim, x: number, y: number): Pixel {
  const { map, tension } = crust;
  const c = crust.cellAt(x, y);
  const { [c]: kind } = map.seam;
  if (kind !== SEAM.none) {
    // The closer to breaking, the brighter it glows.
    if (tension[c] > GLOWS && ((Math.floor(x) + Math.floor(y)) & 1) === 0) return TIGHT;
    return PIXELS[kind === SEAM.fold ? 'presses' : kind === SEAM.rift ? 'parts' : 'slips'];
  }
  const { [c]: id } = map.plate;
  const tones = (id & 1) === 0 ? PIXELS : SHADED;
  return map.plates[id].oceanic ? tones.ocean : tones.land;
}
