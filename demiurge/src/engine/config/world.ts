import type { RampId } from './palette';

/** Grid units. */
export const CHUNK = 32;
export const CELL = 8;

/** Heights run 0..1; the sea surface is always here, whatever the sea-level slider says. */
export const SEA = 0.4;
export const METERS_TOP = 4800;
export const METERS_BOTTOM = -6000;

export const WORLD_SIZES = { S: 256, M: 384, L: 512 } as const;
export type WorldSizeId = keyof typeof WORLD_SIZES;
export const REFERENCE_AREA = 512 * 512;
export const PREVIEW_SIZE = 128;
export const MINI_PREVIEW_SIZE = 64;

export const PRESET_IDS = ['continents', 'pangaea', 'archipelago', 'inlandSea', 'highlands'] as const;
export type PresetId = (typeof PRESET_IDS)[number];

export interface PresetShape {
  /** Share of the map that is land at the neutral sea level. */
  land: number;
  /** Weight of the continent mask against free noise. */
  mask: number;
  /** Noise features across the map. */
  frequency: number;
  /** Height of the rolling lowlands, in landHeight units. */
  base: number;
  /** Strength and spread of mountain belts. */
  mountains: number;
  belts: number;
}

export const PRESETS: Record<PresetId, PresetShape> = {
  continents: { land: 0.36, mask: 1.1, frequency: 2.6, base: 0.31, mountains: 1.08, belts: 0.6 },
  pangaea: { land: 0.39, mask: 1.05, frequency: 2.6, base: 0.33, mountains: 1.08, belts: 0.58 },
  archipelago: { land: 0.22, mask: 0.35, frequency: 6.6, base: 0.34, mountains: 0.95, belts: 0.58 },
  inlandSea: { land: 0.38, mask: 1.25, frequency: 2.8, base: 0.31, mountains: 1.08, belts: 0.58 },
  highlands: { land: 0.42, mask: 0.85, frequency: 2.8, base: 0.46, mountains: 1.12, belts: 0.72 },
};

/** Ocean border as a share of the map. */
export const BORDER = 0.08;

export const SLIDERS = {
  seaLevel: { min: -1, max: 1, step: 0.05, initial: 0 },
  temperature: { min: -10, max: 10, step: 1, initial: 0 },
  moisture: { min: -1, max: 1, step: 0.05, initial: 0 },
  mountains: { min: 0, max: 2, step: 0.05, initial: 1 },
  rivers: { min: 0, max: 2, step: 0.05, initial: 1 },
} as const;
export type SliderId = keyof typeof SLIDERS;

export const EROSION = {
  /** Fixed, never cut by the clock: a slow device must build the same world. */
  dropletsPerTile: 0.25,
  lifetime: 30,
  inertia: 0.05,
  capacity: 4,
  minCapacity: 0.004,
  erode: 0.3,
  deposit: 0.3,
  evaporation: 0.01,
  gravity: 4,
  radius: 2,
  thermalPasses: 2,
} as const;

/** Steepest stable slope (height units per tile) per loose material. */
export const TALUS = { sand: 0.012, soil: 0.02, rock: 0.045 } as const;

export const CLIMATE = {
  equator: 30,
  poles: -25,
  lapsePerKm: 6.5,
  noise: 3,
  /** Shares of the moisture sum. */
  moistureNoise: 0.62,
  moistureWater: 0.34,
  moistureRain: 0.42,
  moistureBase: -0.16,
  /** Falloff of coastal and riverside moisture, as a share of the map and in tiles. */
  waterReach: 0.05,
  riverReach: 3.5,
  riverMoisture: 0.22,
  /** Climate of the Flat Grassland world. */
  flatTemperature: 21.5,
  flatMoisture: 0.42,
  airStart: 0.75,
  airRefill: 0.045,
  airLoss: 0.006,
  airUplift: 3.4,
} as const;

export const HYDRO = {
  epsilon: 1e-5,
  /** Flow (tiles of catchment) that makes a river, on the reference area. */
  riverFlow: 210,
  /** What a spring of the River power gives, in rivers. */
  springFlow: 1.3,
  lakeMinDepth: 0.004,
  lakePeakDepth: 0.009,
  minTiles: 3,
  /** Catchment per tile of surface that keeps a new lake from drying up; reach of ground water. */
  lakeFeed: 3,
  seepage: 4,
  riverCarve: 0.006,
  /** Share of the threshold at which an existing river still runs after an edit. */
  riverKeep: 0.85,
  /** Live edits: wait after the stroke, then work in slices. */
  debounceMs: 400,
  sliceMs: 3,
} as const;

/** landHeight = (h - SEA) / (1 - SEA); depth = SEA - h. */
export const BANDS = {
  deepOcean: 0.12,
  ocean: 0.035,
  beachHeight: 0.03,
  beachReach: 2,
  hills: 0.35,
  mountains: 0.6,
  peaks: 0.8,
  frozenPeak: -10,
} as const;

export const FLAT_SLOPE = 0.006;

export type Material = 'water' | 'sand' | 'soil' | 'grass' | 'forest' | 'rock' | 'snow';
/** Precedence for autotiling, lowest first. */
export const MATERIALS: readonly Material[] = ['water', 'sand', 'soil', 'grass', 'forest', 'rock', 'snow'];

export interface BiomeDef {
  key: string;
  ramp: RampId;
  material: Material;
  /** How much grass the climate supports, 0..1. */
  grass: number;
  /** 0 = never burns. */
  flammable: number;
  /** Walking speed multiplier. */
  speed: number;
}

/** Index = biome id stored in the world. Order is part of the save format: only append. */
export const BIOMES = [
  { key: 'none', ramp: 'ash', material: 'soil', grass: 0, flammable: 0, speed: 1 },
  { key: 'deepOcean', ramp: 'deepOcean', material: 'water', grass: 0, flammable: 0, speed: 0 },
  { key: 'ocean', ramp: 'ocean', material: 'water', grass: 0, flammable: 0, speed: 0 },
  { key: 'shallows', ramp: 'shallow', material: 'water', grass: 0, flammable: 0, speed: 0.5 },
  { key: 'lake', ramp: 'shallow', material: 'water', grass: 0, flammable: 0, speed: 0 },
  { key: 'beach', ramp: 'beach', material: 'sand', grass: 0, flammable: 0, speed: 1 },
  { key: 'desert', ramp: 'desert', material: 'sand', grass: 0.08, flammable: 0, speed: 0.9 },
  { key: 'savanna', ramp: 'savanna', material: 'grass', grass: 0.7, flammable: 1.25, speed: 1 },
  { key: 'grassland', ramp: 'grassland', material: 'grass', grass: 1, flammable: 1, speed: 1 },
  { key: 'forest', ramp: 'forestFloor', material: 'forest', grass: 0.55, flammable: 0.95, speed: 0.8 },
  { key: 'jungle', ramp: 'jungle', material: 'forest', grass: 0.5, flammable: 0.3, speed: 0.8 },
  { key: 'swamp', ramp: 'swamp', material: 'grass', grass: 0.6, flammable: 0.15, speed: 0.6 },
  { key: 'taiga', ramp: 'taiga', material: 'forest', grass: 0.45, flammable: 0.85, speed: 0.8 },
  { key: 'tundra', ramp: 'tundra', material: 'grass', grass: 0.45, flammable: 0.35, speed: 1 },
  { key: 'snow', ramp: 'snow', material: 'snow', grass: 0.04, flammable: 0, speed: 0.7 },
  { key: 'hills', ramp: 'hills', material: 'grass', grass: 0.75, flammable: 0.7, speed: 0.75 },
  { key: 'mountains', ramp: 'rock', material: 'rock', grass: 0.06, flammable: 0, speed: 0.5 },
  { key: 'peaks', ramp: 'snow', material: 'snow', grass: 0, flammable: 0, speed: 0.4 },
  { key: 'soil', ramp: 'soil', material: 'soil', grass: 1, flammable: 0.7, speed: 1 },
  { key: 'crater', ramp: 'rock', material: 'rock', grass: 0.2, flammable: 0, speed: 0.75 },
  { key: 'ashland', ramp: 'ash', material: 'soil', grass: 0.06, flammable: 0, speed: 0.9 },
  { key: 'basalt', ramp: 'basalt', material: 'rock', grass: 0.05, flammable: 0, speed: 0.75 },
] as const satisfies readonly BiomeDef[];

export type BiomeKey = (typeof BIOMES)[number]['key'];
export const BIOME = Object.fromEntries(BIOMES.map((b, i) => [b.key, i])) as Record<BiomeKey, number>;

export const WATER = { none: 0, ocean: 1, lake: 2, river: 3 } as const;

export const RESOURCES = [
  { key: 'none', ramp: 'ash' },
  { key: 'iron', ramp: 'ironOre' },
  { key: 'copper', ramp: 'copperOre' },
  { key: 'gold', ramp: 'gold' },
  { key: 'gems', ramp: 'gems' },
] as const satisfies ReadonlyArray<{ key: string; ramp: RampId }>;
export type ResourceKey = (typeof RESOURCES)[number]['key'];

/** Clustered deposits: noise frequency, threshold, lowest landHeight. */
export const DEPOSITS = [
  { resource: 1, frequency: 22, threshold: 0.6, minHeight: 0.33 },
  { resource: 2, frequency: 20, threshold: 0.63, minHeight: 0.33 },
  { resource: 3, frequency: 26, threshold: 0.78, minHeight: 0.42 },
  { resource: 4, frequency: 30, threshold: 0.82, minHeight: 0.62 },
] as const;

/**
 * While a world is made, only a progress bar moves: each frame may last `frameMs`, and generation gets
 * what drawing leaves of it, within these limits.
 */
export const GEN_SLICE = { frameMs: 33, leastMs: 12, mostMs: 27 } as const;

/** Pipeline stages in order, with their share of the total time for the progress bar. */
export const STAGES = [
  { id: 'height', weight: 30 },
  { id: 'erosion', weight: 24 },
  { id: 'rivers', weight: 24 },
  { id: 'biomes', weight: 8 },
  { id: 'forests', weight: 7 },
  { id: 'animals', weight: 3 },
  { id: 'views', weight: 4 },
] as const;
export type StageId = (typeof STAGES)[number]['id'];

/** Lowland climate limits (section 7.2). Temperatures in °C, moisture 0..1. */
export const CLIMATE_TABLE = {
  polar: -10,
  cold: 2,
  mild: 14,
  warm: 24,
  taigaMoisture: 0.4,
  forestMoisture: 0.4,
  swampMoisture: 0.8,
  desertWarm: 0.2,
  savannaWarm: 0.4,
  grassWarm: 0.6,
  desertHot: 0.3,
  savannaHot: 0.55,
  /** Floodplain swamps: moisture, highest land, distance to fresh water, warmth. */
  floodMoisture: 0.62,
  floodHeight: 0.1,
  floodReach: 2,
  floodWarmth: 4,
  floodFlow: 2.5,
} as const;

export const FERTILITY = {
  base: 0.12,
  moisture: 0.55,
  /** Bonus on floodplains and its reach in tiles. */
  flood: 0.35,
  floodReach: 3,
  height: 0.35,
  cold: 0.03,
  desert: 0.35,
} as const;

/** The view that greets the player: size in tiles and what a good one shows. */
export const BEAUTY = {
  width: 96,
  height: 56,
  water: 0.3,
  forest: 0.32,
  mountain: 0.14,
  weights: { water: 1, forest: 1, mountain: 0.8, river: 0.7, mouth: 0.6, trees: 0.5, animals: 0.6, variety: 0.7 },
} as const;
