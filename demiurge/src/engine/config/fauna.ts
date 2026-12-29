import type { RampId } from './palette';
import type { BiomeKey } from './world';

export interface SpeciesDef {
  key: string;
  ramp: RampId;
  /** Initial animals on the reference map (512²), scaled by area. */
  count: number;
  /** Size of a herd, pack or shoal at the start. */
  group: readonly [number, number];
  /** Keeps with its group: cohesion and alignment. */
  social: number;
  habitat: readonly BiomeKey[];
  aquatic: boolean;
  /** Tiles per second. */
  walk: number;
  run: number;
  accel: number;
  /** Radians per second. */
  turn: number;
  /** Tiles. */
  vision: number;
  litter: readonly [number, number];
  /** Years. */
  cooldown: number;
  maturity: number;
  life: readonly [number, number];
  /** Breeding seasons: spring, summer, autumn, winter. */
  mating: readonly [boolean, boolean, boolean, boolean];
  /** Years from full to starving; seconds of running before it must rest. */
  hungerYears: number;
  stamina: number;
  health: number;
  bite: number;
  /** What the carcass is worth, in meals of one wolf. */
  meat: number;
  diet: {
    grass?: number;
    berries?: boolean;
    saplings?: boolean;
    fish?: boolean;
    carrion?: boolean;
    prey?: readonly string[];
    /** Attacks people when nothing better is around. */
    people?: boolean;
  };
  /** Distance the body covers in one walk cycle, tiles. */
  stride: number;
  /** Weight for knockback and thuds. */
  mass: number;
}

const ANY = [true, true, true, true] as const;
const WARM = [true, true, false, false] as const;

/** Index = species stored in the creature pool. Order is part of the save format: only append. */
export const SPECIES = [
  {
    key: 'rabbit', ramp: 'furBrown', count: 500, group: [3, 7], social: 0.25,
    habitat: ['grassland', 'forest', 'savanna', 'hills'], aquatic: false,
    walk: 1.2, run: 3.6, accel: 14, turn: 12, vision: 6,
    litter: [2, 5], cooldown: 0.4, maturity: 0.3, life: [3, 5], mating: [true, true, true, false],
    hungerYears: 0.7, stamina: 6, health: 12, bite: 0, meat: 0.5,
    diet: { grass: 5, berries: true }, stride: 0.7, mass: 0.3,
  },
  {
    key: 'sheep', ramp: 'wool', count: 300, group: [4, 12], social: 1,
    habitat: ['grassland', 'hills'], aquatic: false,
    walk: 0.8, run: 2.6, accel: 7, turn: 6, vision: 7,
    litter: [1, 2], cooldown: 1, maturity: 1, life: [8, 12], mating: WARM,
    hungerYears: 1, stamina: 7, health: 40, bite: 0, meat: 1.6,
    diet: { grass: 9 }, stride: 0.8, mass: 1,
  },
  {
    key: 'deer', ramp: 'furDeer', count: 250, group: [3, 8], social: 0.8,
    habitat: ['forest', 'taiga', 'grassland', 'hills'], aquatic: false,
    walk: 1, run: 4.2, accel: 10, turn: 8, vision: 9,
    litter: [1, 2], cooldown: 1, maturity: 1.5, life: [10, 15], mating: WARM,
    hungerYears: 1, stamina: 7, health: 45, bite: 3, meat: 2,
    diet: { grass: 8, saplings: true }, stride: 1, mass: 1.2,
  },
  {
    key: 'wolf', ramp: 'furWolf', count: 60, group: [3, 7], social: 0.8,
    habitat: ['forest', 'taiga', 'tundra', 'grassland', 'hills'], aquatic: false,
    walk: 1.3, run: 4.6, accel: 10, turn: 7, vision: 10,
    litter: [2, 4], cooldown: 1.5, maturity: 1.5, life: [9, 13], mating: WARM,
    hungerYears: 2.4, stamina: 5, health: 60, bite: 16, meat: 1,
    diet: { carrion: true, prey: ['rabbit', 'sheep', 'deer', 'horse'], people: true }, stride: 1.1, mass: 1,
  },
  {
    key: 'bear', ramp: 'furBrown', count: 25, group: [1, 1], social: 0,
    habitat: ['forest', 'taiga', 'hills'], aquatic: false,
    walk: 1, run: 3.8, accel: 7, turn: 5, vision: 8,
    litter: [1, 2], cooldown: 2, maturity: 3, life: [20, 30], mating: WARM,
    hungerYears: 3.6, stamina: 5, health: 140, bite: 26, meat: 3,
    diet: { berries: true, fish: true, carrion: true, prey: ['sheep', 'deer'], people: true }, stride: 1.3, mass: 3,
  },
  {
    key: 'fish', ramp: 'scale', count: 400, group: [5, 15], social: 1.2,
    habitat: ['shallows', 'lake'], aquatic: true,
    walk: 0.8, run: 2.5, accel: 6, turn: 6, vision: 4,
    litter: [3, 8], cooldown: 0.5, maturity: 0.5, life: [3, 6], mating: ANY,
    hungerYears: 1, stamina: 8, health: 6, bite: 0, meat: 0.4,
    diet: {}, stride: 0.6, mass: 0.2,
  },
  {
    key: 'horse', ramp: 'furBrown', count: 100, group: [4, 9], social: 0.9,
    habitat: ['grassland', 'savanna', 'hills'], aquatic: false,
    walk: 1.2, run: 4.8, accel: 9, turn: 6, vision: 10,
    litter: [1, 2], cooldown: 0.9, maturity: 1.5, life: [14, 20], mating: WARM,
    hungerYears: 1, stamina: 12, health: 70, bite: 4, meat: 3,
    diet: { grass: 9 }, stride: 1.4, mass: 3,
  },
] as const satisfies readonly SpeciesDef[];
export type SpeciesKey = (typeof SPECIES)[number]['key'];
export const SPECIE = Object.fromEntries(SPECIES.map((s, i) => [s.key, i])) as Record<SpeciesKey, number>;
export const SPECIES_COUNT = SPECIES.length;
