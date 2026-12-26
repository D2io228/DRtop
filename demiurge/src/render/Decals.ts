import { BIOME, CHUNK, RESOURCES, STAGE, WATER, type RampId } from '../engine/config';
import { hash2 } from '../engine/Rng';
import type { World } from '../world/World';
import { carveRock, ROCK_VARIANTS } from './art/rocks';
import { codesOf, colorCode, ink, LIES, stepCode, type Code, type InkId } from './Codes';

/** Small things on the ground: offsets, ink and ramp step. Drawn inside their tile. */
type Stamp = ReadonlyArray<readonly [dx: number, dy: number, code: Code]>;
const stampOf = (art: ReadonlyArray<readonly [dx: number, dy: number, ink: InkId, step: number]>): Stamp => art.map(([dx, dy, id, step]) => [dx, dy, codesOf(id)[step]]);

const PEBBLE = stampOf([[0, 0, 'peaks', 3], [1, 0, 'peaks', 2], [0, 1, 'rock', 0], [1, 1, 'rock', 0]]);
/** Boulders wear snow on top; their flanks stay bare. */
const ROCKS = Array.from({ length: ROCK_VARIANTS }, (_, v) => {
  const { w, h, pixels } = carveRock(v, 'peaks');
  return { w, h, codes: Uint16Array.from(pixels, (p, k) => (p === 0 ? 0 : colorCode(p) | (k > w && k < (w * h) / 2 ? LIES.top : LIES.never))) };
});
/** A splinter of black glass that catches the light. */
const CLINKER = stampOf([[1, 0, 'basalt', 4], [0, 1, 'basalt', 3], [1, 1, 'basalt', 1], [0, 2, 'basalt', 0], [1, 2, 'basalt', 0]]);
const TWIG = stampOf([[0, 1, 'bark', 1], [1, 1, 'bark', 2], [2, 0, 'bark', 2], [3, 0, 'bark', 3]]);
/** Petals wither in autumn. */
const flower = (kind: RampId): Stamp => {
  const petal: InkId = `petal:${kind}`;
  return stampOf([[1, 0, petal, 3], [0, 1, petal, 3], [1, 1, 'petal:gold', 3], [2, 1, petal, 2], [1, 2, petal, 1]]);
};
const FLOWERS = [flower('blossom'), flower('foam'), flower('info'), flower('gold')];
const SHELL = stampOf([[0, 0, 'foam', 3], [1, 0, 'blossom', 3], [0, 1, 'bone', 1]]);
const BONES = stampOf([[0, 0, 'bone', 4], [1, 0, 'bone', 3], [2, 0, 'bone', 4], [1, 1, 'bone', 2]]);

interface Scatter {
  readonly stamps: readonly Stamp[];
  /** This share of the stamps, in %, is a boulder instead. */
  readonly rocks?: number;
  /** Out of 1000 tiles. */
  readonly chance: number;
}

const BY_BIOME: Partial<Record<number, readonly Scatter[]>> = {
  [BIOME.beach]: [{ stamps: [SHELL], chance: 45 }, { stamps: [PEBBLE], chance: 40 }],
  [BIOME.desert]: [{ stamps: [PEBBLE], rocks: 50, chance: 26 }, { stamps: [BONES], chance: 5 }],
  [BIOME.savanna]: [{ stamps: [PEBBLE, TWIG], chance: 40 }],
  [BIOME.grassland]: [{ stamps: [PEBBLE], chance: 22 }],
  [BIOME.forest]: [{ stamps: [TWIG, PEBBLE], chance: 85 }],
  [BIOME.taiga]: [{ stamps: [TWIG], rocks: 40, chance: 70 }],
  [BIOME.tundra]: [{ stamps: [PEBBLE], rocks: 45, chance: 60 }],
  [BIOME.hills]: [{ stamps: [PEBBLE], rocks: 55, chance: 110 }],
  [BIOME.mountains]: [{ stamps: [PEBBLE], rocks: 85, chance: 120 }],
  [BIOME.soil]: [{ stamps: [PEBBLE], chance: 45 }],
  [BIOME.crater]: [{ stamps: [PEBBLE], rocks: 60, chance: 130 }],
  [BIOME.basalt]: [{ stamps: [CLINKER], chance: 150 }],
};

/** Fertility from which meadows flower, and how quickly they fill up. */
const BLOOM_FROM = 0.46;
const BLOOM_RATE = 620;

/** Paints pebbles, twigs, flowers and ore into a finished chunk. */
export function paintDecals(world: World, codes: Uint16Array, side: number, np: number, cx: number, cy: number): void {
  const x1 = Math.min(world.w, (cx + 1) * CHUNK);
  const y1 = Math.min(world.h, (cy + 1) * CHUNK);
  for (let y = cy * CHUNK; y < y1; y++) {
    for (let x = cx * CHUNK; x < x1; x++) {
      const i = y * world.w + x;
      if (world.water[i] !== WATER.none) continue;
      const px = (x - cx * CHUNK) * np;
      const py = (y - cy * CHUNK) * np;
      const roll = hash2(x, y, 83);
      if (world.resource[i] !== 0) paintOre(world, codes, side, np, px, py, i, roll);
      if (np < 8 || world.ash[i] > 0 || world.treeStage[i] !== STAGE.none) continue;
      const biome = world.biome[i];
      let ticket = roll % 1000;
      if (biome === BIOME.grassland || biome === BIOME.savanna || biome === BIOME.hills || biome === BIOME.forest) {
        const bloom = (world.fertility[i] - BLOOM_FROM) * BLOOM_RATE * (world.grass[i] / 255);
        if (ticket < bloom) {
          // Neighbors share a kind, so flowers grow in drifts of one color.
          const kind = hash2(x >> 2, y >> 2, 89) % FLOWERS.length;
          stamp(codes, side, px, py, FLOWERS[kind], roll);
          if (roll & 0x100000) stamp(codes, side, px, py, FLOWERS[kind], roll >>> 9);
          continue;
        }
        ticket -= Math.max(0, bloom);
      }
      const rules = BY_BIOME[biome];
      if (!rules) continue;
      for (let r = 0; r < rules.length; r++) {
        ticket -= rules[r].chance;
        if (ticket >= 0) continue;
        const { stamps, rocks } = rules[r];
        if (rocks && (roll >>> 16) % 100 < rocks) {
          boulder(codes, side, px, py, roll);
          break;
        }
        stamp(codes, side, px, py, stamps[(roll >>> 12) % stamps.length], roll);
        break;
      }
    }
  }
}

function stamp(codes: Uint16Array, side: number, px: number, py: number, art: Stamp, roll: number): void {
  const ox = px + ((roll >>> 4) % 5);
  const oy = py + ((roll >>> 7) % 6);
  for (let k = 0; k < art.length; k++) {
    const cell = art[k];
    codes[(oy + cell[1]) * side + ox + cell[0]] = cell[2];
  }
}

/** Rocks may reach over the edge of their tile but never over the edge of the chunk. */
function boulder(codes: Uint16Array, side: number, px: number, py: number, roll: number): void {
  const { w, h, codes: art } = ROCKS[(roll >>> 4) % ROCK_VARIANTS];
  const left = Math.min(side - w, Math.max(0, px + ((roll >>> 7) % 4) - 1));
  const top = Math.min(side - h, Math.max(0, py + ((roll >>> 9) % 3)));
  for (let k = 0; k < art.length; k++) {
    if (art[k] !== 0) codes[(top + ((k / w) | 0)) * side + left + (k % w)] = art[k];
  }
}

const ORE_INK = Uint8Array.from(RESOURCES, (r) => ink(r.ramp));

function paintOre(
  world: World, codes: Uint16Array, side: number, np: number, px: number, py: number, i: number, roll: number,
): void {
  // Rich deposits show on most tiles, poor ones here and there.
  if ((roll & 255) > 50 + world.resourceAmount[i] * 0.5) return;
  const ore = ORE_INK[world.resource[i]];
  const specks = np > 4 ? 1 + (world.resourceAmount[i] >> 7) : 1;
  for (let k = 0; k < specks; k++) {
    const bits = hash2(i, k, 97);
    const x = px + (bits % (np - 1));
    const y = py + ((bits >>> 9) % (np - 1));
    codes[y * side + x] = stepCode(ore, 3);
    codes[y * side + x + 1] = stepCode(ore, 2);
    if (np > 4) codes[(y + 1) * side + x] = stepCode(ore, 1);
  }
}
