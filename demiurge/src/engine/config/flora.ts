import type { BiomeKey } from './world';
import type { RampId } from './palette';

/** Stored in the treeStage layer. */
export const STAGE = { none: 0, sapling: 1, mature: 2, old: 3, snag: 4, log: 5, charred: 6 } as const;
export const STAGE_KEYS = ['none', 'sapling', 'mature', 'old', 'snag', 'log', 'charred'] as const;
export type StageKey = (typeof STAGE_KEYS)[number];

export interface TreeDef {
  key: string;
  leaf: RampId;
  bark: RampId;
  /** Length of the life stages in years, [min, max]. */
  sapling: readonly [number, number];
  mature: readonly [number, number];
  old: readonly [number, number];
  /** Tiles a seed can travel; `windborne` seeds drift downwind. */
  seedRadius: number;
  windborne: boolean;
  /** Chance per year that a grown tree sows. */
  seedChance: number;
  /** Climate it can live in: temperature °C and moisture, [min, max]. */
  warmth: readonly [number, number];
  wetness: readonly [number, number];
  /** Fertility below which seeds fail. Pioneers accept poor and burnt ground. */
  minFertility: number;
  pioneer: boolean;
  /** Fuel of a grown tree, 0..1 of the fuel layer. */
  fuel: number;
}

/** Index = treeSpecies. Order is part of the save format: only append. */
export const TREES = [
  { key: 'none', leaf: 'ash', bark: 'bark', sapling: [1, 1], mature: [1, 1], old: [1, 1], seedRadius: 0, windborne: false, seedChance: 0, warmth: [0, 0], wetness: [0, 0], minFertility: 1, pioneer: false, fuel: 0 },
  { key: 'oak', leaf: 'oakLeaf', bark: 'bark', sapling: [3, 4], mature: [40, 60], old: [10, 25], seedRadius: 2, windborne: false, seedChance: 0.16, warmth: [2, 24], wetness: [0.38, 0.92], minFertility: 0.34, pioneer: false, fuel: 1 },
  { key: 'birch', leaf: 'birchLeaf', bark: 'birchBark', sapling: [2, 3], mature: [20, 35], old: [5, 12], seedRadius: 3, windborne: true, seedChance: 0.2, warmth: [-3, 21], wetness: [0.34, 0.9], minFertility: 0.2, pioneer: true, fuel: 0.8 },
  { key: 'pine', leaf: 'pineLeaf', bark: 'bark', sapling: [2, 3.5], mature: [30, 50], old: [8, 20], seedRadius: 3, windborne: true, seedChance: 0.18, warmth: [-10, 12], wetness: [0.32, 0.95], minFertility: 0.14, pioneer: true, fuel: 1 },
  { key: 'palm', leaf: 'palmLeaf', bark: 'bark', sapling: [2, 3], mature: [22, 38], old: [5, 10], seedRadius: 1, windborne: false, seedChance: 0.14, warmth: [18, 45], wetness: [0.2, 1], minFertility: 0, pioneer: false, fuel: 0.4 },
  { key: 'jungle', leaf: 'jungleLeaf', bark: 'bark', sapling: [2, 3], mature: [28, 50], old: [8, 18], seedRadius: 2, windborne: false, seedChance: 0.2, warmth: [20, 45], wetness: [0.5, 1], minFertility: 0.25, pioneer: false, fuel: 0.6 },
  { key: 'swamp', leaf: 'swampLeaf', bark: 'bark', sapling: [3, 4], mature: [30, 50], old: [10, 20], seedRadius: 2, windborne: false, seedChance: 0.16, warmth: [1, 32], wetness: [0.6, 1], minFertility: 0.3, pioneer: false, fuel: 0.3 },
  { key: 'snowyPine', leaf: 'spruceLeaf', bark: 'bark', sapling: [3, 4], mature: [35, 55], old: [10, 20], seedRadius: 3, windborne: true, seedChance: 0.15, warmth: [-18, 0], wetness: [0.28, 1], minFertility: 0.05, pioneer: true, fuel: 0.8 },
  { key: 'cactus', leaf: 'cactus', bark: 'cactus', sapling: [3, 4], mature: [30, 60], old: [5, 10], seedRadius: 3, windborne: false, seedChance: 0.1, warmth: [13, 50], wetness: [0, 0.34], minFertility: 0, pioneer: false, fuel: 0 },
  { key: 'berry', leaf: 'oakLeaf', bark: 'bark', sapling: [2, 2.5], mature: [20, 30], old: [3, 6], seedRadius: 2, windborne: false, seedChance: 0.12, warmth: [-2, 25], wetness: [0.3, 0.85], minFertility: 0.25, pioneer: false, fuel: 0.4 },
] as const satisfies readonly TreeDef[];
export type TreeKey = (typeof TREES)[number]['key'];
export const TREE = Object.fromEntries(TREES.map((s, i) => [s.key, i])) as Record<TreeKey, number>;

/** Trees of a young world: density 0..1 of the planting grid, and the mix of species. */
export const WOODS: Partial<Record<BiomeKey, { density: number; mix: ReadonlyArray<readonly [TreeKey, number]> }>> = {
  forest: { density: 0.95, mix: [['oak', 5], ['birch', 3], ['berry', 0.5]] },
  jungle: { density: 1, mix: [['jungle', 6], ['palm', 0.6]] },
  taiga: { density: 0.92, mix: [['pine', 6], ['birch', 0.7]] },
  swamp: { density: 0.5, mix: [['swamp', 5]] },
  snow: { density: 0.07, mix: [['snowyPine', 1]] },
  tundra: { density: 0.06, mix: [['snowyPine', 2], ['pine', 1]] },
  grassland: { density: 0.09, mix: [['oak', 2], ['birch', 1.5], ['berry', 2.2]] },
  savanna: { density: 0.045, mix: [['oak', 1], ['palm', 0.4]] },
  hills: { density: 0.2, mix: [['pine', 2], ['oak', 1.4], ['birch', 1], ['berry', 0.5]] },
  mountains: { density: 0.05, mix: [['pine', 1], ['snowyPine', 1]] },
  desert: { density: 0.05, mix: [['cactus', 1]] },
  beach: { density: 0.16, mix: [['palm', 1]] },
};

export const GROVES = {
  /** Side of the jittered planting grid in tiles, and noise features across the map. */
  spacing: 2,
  frequency: 26,
  /** Where groves close up, a second offset grid fills the gaps. */
  thicket: 0.08,
  /** Forest biomes keep clearings below this noise value. */
  clearing: -0.42,
} as const;

export const VEGETATION = {
  /** Air (°C) below which no berry ripens. */
  berryAir: 6,
  /** Every tile is visited this often per year; treeAge counts these visits. */
  visitsPerYear: 10,
  snagYears: 1,
  logYears: 1.5,
  maxNeighbors: 4,
  /** Fertility returned when a log is gone. */
  logFertility: 0.03,
  /** Chance of a seed taking root on burnt land, for pioneers and for the others. */
  ashPioneer: 1.5,
  ashOther: 0.12,
  /** Deaths of saplings in a climate that does not suit them, per year. */
  misfit: 0.6,
  /** Chance per visit that an empty tile of a forest gets a seed from far away. */
  stray: 0.0012,
} as const;

export const GRASS = {
  /** Growth per visit at full fertility and moisture. */
  growth: 26,
  /** Light of the seasons. What the air does to it: `GRASS_AIR`. */
  season: [1.15, 1, 0.75, 0.5],
  /** Growth divided by this under a closed canopy. */
  shade: 1.6,
  /** Levels the ground texture distinguishes. */
  levels: 4,
  dryBelow: 0.12,
  /** Share of it that withers in the greatest heat where the ground is dry. */
  wither: 0.6,
} as const;
