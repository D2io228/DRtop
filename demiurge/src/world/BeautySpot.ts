import { BEAUTY, BIOME, CELL, STAGE, WATER } from '../engine/config';
import type { World } from './World';

const FEATURES = ['water', 'forest', 'mountain', 'river', 'mouth', 'trees', 'animals'] as const;
type Feature = (typeof FEATURES)[number];

/** Share of 8×8 cells where rivers meet the sea counts more than one crossing. */
const EDGE = 0.1;

/** Closeness of a share to the wanted one: 1 at the target, 0 at none or twice as much. */
const near = (value: number, target: number): number => Math.max(0, 1 - Math.abs(value - target) / target);

/**
 * Finds the view that greets the player. Features are counted per cell and summed with
 * summed-area tables, so every possible window costs a few lookups.
 */
export function findBeautySpot(world: World): void {
  const cols = Math.ceil(world.w / CELL);
  const rows = Math.ceil(world.h / CELL);
  const tables = {} as Record<Feature, Float64Array>;
  const biomes: Float64Array[] = [];
  for (const f of FEATURES) tables[f] = new Float64Array((cols + 1) * (rows + 1));
  const kinds = [BIOME.beach, BIOME.desert, BIOME.savanna, BIOME.grassland, BIOME.forest, BIOME.jungle, BIOME.swamp, BIOME.taiga, BIOME.tundra, BIOME.snow, BIOME.hills];
  for (let k = 0; k < kinds.length; k++) biomes.push(new Float64Array((cols + 1) * (rows + 1)));
  const at = (x: number, y: number): number => ((y / CELL + 1) | 0) * (cols + 1) + ((x / CELL + 1) | 0);

  for (let i = 0; i < world.size; i++) {
    const cell = at(i % world.w, (i / world.w) | 0);
    const biome = world.biome[i];
    const water = world.water[i];
    if (water === WATER.ocean || water === WATER.lake) tables.water[cell]++;
    else if (biome === BIOME.mountains || biome === BIOME.peaks) tables.mountain[cell]++;
    else if (world.treeStage[i] !== STAGE.none) tables.trees[cell]++;
    if (biome === BIOME.forest || biome === BIOME.jungle || biome === BIOME.taiga) tables.forest[cell]++;
    if (water === WATER.river) {
      tables.river[cell]++;
      if (touchesSea(world, i)) tables.mouth[cell]++;
    }
    const kind = kinds.indexOf(biome);
    if (kind >= 0) biomes[kind][cell]++;
  }
  for (const f of world.founders) tables.animals[at(f.x | 0, f.y | 0)]++;
  for (const f of FEATURES) sumUp(tables[f], cols + 1, rows + 1);
  for (const table of biomes) sumUp(table, cols + 1, rows + 1);

  const cw = Math.min(cols, Math.round(BEAUTY.width / CELL));
  const ch = Math.min(rows, Math.round(BEAUTY.height / CELL));
  const area = cw * ch * CELL * CELL;
  const margin = Math.floor(cols * EDGE);
  const { weights } = BEAUTY;
  let best = -1;
  world.beautyX = world.w / 2;
  world.beautyY = world.h / 2;
  for (let y = margin; y + ch <= rows - margin; y++) {
    for (let x = margin; x + cw <= cols - margin; x++) {
      const share = (f: Feature): number => box(tables[f], cols + 1, x, y, cw, ch) / area;
      let kindsSeen = 0;
      for (const table of biomes) if (box(table, cols + 1, x, y, cw, ch) / area > 0.03) kindsSeen++;
      const score =
        weights.water * near(share('water'), BEAUTY.water) +
        weights.forest * near(share('forest'), BEAUTY.forest) +
        weights.mountain * near(share('mountain'), BEAUTY.mountain) +
        weights.river * Math.min(1, share('river') * 60) +
        weights.mouth * Math.min(1, share('mouth') * area) +
        weights.trees * Math.min(1, share('trees') * 8) +
        weights.animals * Math.min(1, (share('animals') * area) / 25) +
        weights.variety * Math.min(1, kindsSeen / 5);
      if (score <= best) continue;
      best = score;
      world.beautyX = (x + cw / 2) * CELL;
      world.beautyY = (y + ch / 2) * CELL;
    }
  }
}

function touchesSea(world: World, i: number): boolean {
  const { water, w, size } = world;
  return (
    water[i - 1] === WATER.ocean ||
    water[i + 1] === WATER.ocean ||
    (i >= w && water[i - w] === WATER.ocean) ||
    (i < size - w && water[i + w] === WATER.ocean)
  );
}

/** Summed-area table (Crow, 1984). */
function sumUp(table: Float64Array, cols: number, rows: number): void {
  for (let y = 1; y < rows; y++) {
    for (let x = 1; x < cols; x++) {
      const i = y * cols + x;
      table[i] += table[i - 1] + table[i - cols] - table[i - cols - 1];
    }
  }
}

function box(table: Float64Array, cols: number, x: number, y: number, w: number, h: number): number {
  const top = y * cols + x;
  const bottom = (y + h) * cols + x;
  return table[bottom + w] - table[top + w] - table[bottom] + table[top];
}
