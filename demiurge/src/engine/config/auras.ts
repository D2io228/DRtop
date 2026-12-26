import type { RampId } from './palette';

/** What a god lays over a place for some years. Order is part of the save format: only append. */
interface AuraDef {
  key: string;
  /** Color of its rim and signs, and the step of a ramp that the land inside takes on. */
  ramp: RampId;
  tint: readonly [RampId, number];
  years: number;
  /** Added to the fertility of the soil (0..1). */
  soil: number;
  /** Factors: children and young, pace of work, harm taken, healing, force of blows, hunger. */
  births: number;
  toil: number;
  harm: number;
  heal: number;
  might: number;
  hunger: number;
  /** Health lost per year, down to `AURA.floor`. */
  ebb: number;
}

const NOTHING = { soil: 0, births: 1, toil: 1, harm: 1, heal: 1, might: 1, hunger: 1, ebb: 0 } as const;

export const AURAS = [
  { ...NOTHING, key: 'fertility', ramp: 'blossom', tint: ['success', 2], years: 12, soil: 0.3, births: 2.5 },
  { ...NOTHING, key: 'bless', ramp: 'gold', tint: ['gold', 2], years: 12, toil: 1.4, harm: 0.5, heal: 4, might: 1.3, hunger: 0.85 },
  { ...NOTHING, key: 'curse', ramp: 'gems', tint: ['gems', 0], years: 10, soil: -0.3, births: 0.35, toil: 0.6, harm: 1.5, heal: 0, might: 0.7, hunger: 1.3, ebb: 0.22 },
] as const satisfies readonly AuraDef[];
export type AuraKey = (typeof AURAS)[number]['key'];
export const AURA_KIND = Object.fromEntries(AURAS.map((a, i) => [a.key, i])) as Record<AuraKey, number>;

export const AURA = {
  /** Radius in tiles: base + share of the brush size. */
  base: 3,
  perSize: 1,
  /** No curse takes the last strength. */
  floor: 0.35,
  /** Blessing: what a wound heals at once. Fertility: share of the time to the next child that is left. */
  relief: 0.35,
  soon: 0.25,
  /** The opposite wipes out circles up to this many times its own size. */
  wipes: 1.3,
  /** Circles in one world; the oldest gives way. */
  most: 48,
} as const;

/**
 * Tiles hold a mask with one bit per kind. For every mask, what all kinds in it do together:
 * factors multiplied, or amounts added up.
 */
function together(field: 'births' | 'toil' | 'harm' | 'heal' | 'might' | 'hunger' | 'soil' | 'ebb', adds = false): Float32Array {
  const out = new Float32Array(1 << AURAS.length).fill(adds ? 0 : 1);
  for (let mask = 0; mask < out.length; mask++) {
    for (let kind = 0; kind < AURAS.length; kind++) {
      if ((mask & (1 << kind)) === 0) continue;
      out[mask] = adds ? out[mask] + AURAS[kind][field] : out[mask] * AURAS[kind][field];
    }
  }
  return out;
}

export const FATE = {
  births: together('births'),
  toil: together('toil'),
  harm: together('harm'),
  heal: together('heal'),
  might: together('might'),
  hunger: together('hunger'),
  soil: together('soil', true),
  ebb: together('ebb', true),
} as const;

/** How circles look on the ground. */
export const AURA_LOOK = {
  /** Seconds of the wave when it is laid, and until it has faded in. */
  wave: 0.9,
  dawn: 0.7,
  /** The last share of its life in which it grows pale. */
  dusk: 0.2,
  /** Opacity, and how it breathes: share and speed. */
  alpha: 0.9,
  /** How far the ground under it gets the colors of day back at night. */
  night: 0.24,
  breath: 0.12,
  pace: 1.3,
  /** Tiles from the edge over which the light fades, and what is left in the middle. */
  reach: 5,
  edge: 0.42,
  middle: 0.13,
  /** Tiles between two runes. */
  runes: 2.4,
  /** Sparks that run along the edge: how many, tiles per second, length of the tail. */
  runners: 3,
  speed: 2.6,
  tail: 7,
  /** Rising lights: per tile in view and second, most per second, zoom from which they are seen. */
  motes: 0.09,
  motesMost: 110,
  zoom: 5,
} as const;

/** A shaft of light from above: milliseconds to come down, to stay and to fade; width in tiles. */
export const BEAM = { fallMs: 160, stayMs: 620, fadeMs: 620, width: 1.7 } as const;
