import type { Building } from './Building';
import { BIOMES, BORDER, CHUNK, DROUGHT, FATE, METERS_BOTTOM, METERS_TOP, PLOT, SEA, WATER, type PresetId } from '../engine/config';
import type { Seed } from '../engine/Seed';

export interface WorldParams {
  seed: Seed;
  /** Tiles per side. */
  size: number;
  kind: 'generated' | 'ocean' | 'grassland';
  preset: PresetId;
  seaLevel: number;
  temperature: number;
  moisture: number;
  mountains: number;
  rivers: number;
}

export interface Founder {
  species: number;
  x: number;
  y: number;
  /** Members of one herd or pack share a number; 0 = alone. */
  group: number;
}

/** D8 neighbors, clockwise from east. Index = flowDir. */
export const DX = Int8Array.of(1, 1, 0, -1, -1, -1, 0, 1);
export const DY = Int8Array.of(0, 1, 1, 1, 0, -1, -1, -1);
/** flowDir of a tile that drains nowhere (ocean). */
export const NO_FLOW = 255;

export const landHeight = (h: number): number => (h - SEA) / (1 - SEA);

/** Height as shown to the player. */
export function toMeters(h: number): number {
  return h >= SEA ? landHeight(h) * METERS_TOP : ((SEA - h) / SEA) * METERS_BOTTOM;
}

/** All tile layers of one world, row by row: index = y * w + x. */
export class World {
  readonly w: number;
  readonly h: number;
  readonly size: number;
  name = '';

  readonly height: Float32Array;
  readonly temperature: Float32Array;
  /** What lies below the ground (ROCK). */
  readonly rock: Uint8Array;
  /** Fill of the ground water in cells of PLOT tiles, 0..1; 0.5 = what is usual at the place (`planet/Aquifers`). */
  readonly ground: Float32Array;
  /** Climate moisture; `wet` is the short-lived part added by rain. */
  readonly moisture: Float32Array;
  readonly wet: Uint8Array;
  readonly fertility: Float32Array;
  /** How much a drought has taken from the ground, and how deep a river that has left its bed stands on it, 0..255. */
  readonly dry: Uint8Array;
  readonly flood: Uint8Array;
  /** How full of water the ground is down to the roots: 0 = dust, 255 = not a drop more goes in. */
  readonly soak: Uint8Array;
  /** Loose earth that lies in river beds, and the height of the bed below it: rivers are worked out as if it were not there. */
  readonly heaps = new Map<number, number>();
  /** Water surface height on lakes and the sea. */
  readonly level: Float32Array;
  readonly flow: Float32Array;
  readonly flowDir: Uint8Array;
  readonly water: Uint8Array;
  readonly biome: Uint8Array;
  readonly biomeOverride: Uint8Array;
  readonly grass: Uint8Array;
  readonly treeSpecies: Uint8Array;
  readonly treeStage: Uint8Array;
  readonly treeAge: Uint16Array;
  /** 1 = a berry bush with ripe fruit. */
  readonly berries: Uint8Array;
  readonly resource: Uint8Array;
  readonly resourceAmount: Uint8Array;
  readonly fish: Uint8Array;
  readonly fire: Uint8Array;
  readonly fuel: Uint8Array;
  readonly ash: Uint8Array;
  /** How hard feet have pressed the ground, 0..255; whether it is mud now; how wet its bog has made it (steps of moisture). */
  readonly packed: Uint8Array;
  readonly mud: Uint8Array;
  readonly bog: Uint8Array;
  /** Loose sand on a tile, 0..255. */
  readonly dune: Uint8Array;
  /** Thickness of the ice of glaciers on a tile, 0..255. */
  readonly glacier: Uint8Array;
  readonly scorch: Uint8Array;
  /** Snow left by a front, on top of what the season brings (see `snowOn`). */
  readonly drift: Uint8Array;
  /** Share of the snow of the season that an avalanche has taken along, and what a slide has left of the ground (see `physics/Scars`). */
  readonly swept: Uint8Array;
  readonly slid: Uint8Array;
  /** Height of the earth that people have heaped up here for a dike; 255 = `DIKES.most`. */
  readonly bank: Uint8Array;
  /** What towns have dug (DITCH), and which tiles drink from a canal. */
  readonly ditch: Uint8Array;
  readonly watered: Uint8Array;
  /** How thick the ice on a tile of water is (see ICE). */
  readonly ice: Uint8Array;
  /** Heat of the lava on a tile, 0 = none; how much there is, `sim/Lava` knows. */
  readonly lava: Uint8Array;
  /** How far a crack of an earthquake gapes, 0 = whole ground. */
  readonly rift: Uint8Array;
  /** > 0 land mass, 0 sea, < 0 lake (index -id - 1 in `lakes`). */
  readonly landmass: Int32Array;
  /** Tiles to the nearest river or lake. */
  readonly riverDistance: Float32Array;
  /** Springs placed by the River power: rivers start here whatever the catchment. */
  readonly spring: Uint8Array;

  /** Number of the building that stands on a tile, 0 = none. */
  readonly building: Int32Array;
  /** 1 = nobody can walk here although it is land: walls and houses. */
  readonly solid: Uint8Array;
  /** How well what people built here burns, 0..255. */
  readonly timber: Uint8Array;
  /** Fields: number of the farm that works a tile, and how far its crop has come (CROP). */
  readonly field: Int32Array;
  readonly crop: Uint8Array;
  /** Traces of footsteps, and what they have made of the ground (ROAD). */
  readonly traffic: Uint16Array;
  readonly road: Uint8Array;
  /** The city whose influence holds a tile; 0 = nobody's land. */
  readonly owner: Int16Array;
  /** What a god has laid over a tile: one bit per kind of aura. */
  readonly aura: Uint8Array;
  /** By number; torn down buildings leave a gap that is used again. */
  readonly buildings: Array<Building | null> = [null];

  readonly lakes: Array<{ name: string; tiles: number; x: number; y: number }> = [];
  landmassTiles: number[] = [];
  riverTiles = 0;
  treeCount = 0;
  /** Where the first animals stand; the simulation spawns them when it starts. */
  founders: Founder[] = [];
  /** Center of the most scenic view. */
  beautyX = 0;
  beautyY = 0;

  /** Renderers compare versions instead of listening to changes. */
  readonly chunksX: number;
  readonly chunksY: number;
  readonly groundVersion: Uint32Array;
  readonly treeVersion: Uint32Array;
  /** Changes that happen everywhere, little by little; views may lag behind them. */
  readonly grassVersion: Uint32Array;
  /** Changes with any tile; cheap check for maps of the whole world. */
  version = 1;

  constructor(readonly params: WorldParams) {
    const side = params.size;
    this.w = side;
    this.h = side;
    const n = side * side;
    this.size = n;
    this.height = new Float32Array(n);
    this.temperature = new Float32Array(n);
    this.rock = new Uint8Array(n);
    this.moisture = new Float32Array(n);
    this.wet = new Uint8Array(n);
    this.dry = new Uint8Array(n);
    this.flood = new Uint8Array(n);
    this.soak = new Uint8Array(n);
    this.fertility = new Float32Array(n);
    this.aura = new Uint8Array(n);
    this.level = new Float32Array(n);
    this.flow = new Float32Array(n);
    this.flowDir = new Uint8Array(n).fill(NO_FLOW);
    this.water = new Uint8Array(n);
    this.biome = new Uint8Array(n);
    this.biomeOverride = new Uint8Array(n);
    this.grass = new Uint8Array(n);
    this.treeSpecies = new Uint8Array(n);
    this.treeStage = new Uint8Array(n);
    this.treeAge = new Uint16Array(n);
    this.berries = new Uint8Array(n);
    this.resource = new Uint8Array(n);
    this.resourceAmount = new Uint8Array(n);
    this.fish = new Uint8Array(n);
    this.fire = new Uint8Array(n);
    this.fuel = new Uint8Array(n);
    this.ash = new Uint8Array(n);
    this.glacier = new Uint8Array(n);
    this.packed = new Uint8Array(n);
    this.mud = new Uint8Array(n);
    this.bog = new Uint8Array(n);
    this.dune = new Uint8Array(n);
    this.scorch = new Uint8Array(n);
    this.drift = new Uint8Array(n);
    this.swept = new Uint8Array(n);
    this.slid = new Uint8Array(n);
    this.bank = new Uint8Array(n);
    this.ditch = new Uint8Array(n);
    this.watered = new Uint8Array(n);
    this.ice = new Uint8Array(n);
    this.lava = new Uint8Array(n);
    this.rift = new Uint8Array(n);
    this.ground = new Float32Array(Math.ceil(side / PLOT) ** 2).fill(0.5);
    this.landmass = new Int32Array(n);
    this.riverDistance = new Float32Array(n);
    this.spring = new Uint8Array(n);
    this.building = new Int32Array(n);
    this.solid = new Uint8Array(n);
    this.timber = new Uint8Array(n);
    this.field = new Int32Array(n);
    this.crop = new Uint8Array(n);
    this.traffic = new Uint16Array(n);
    this.road = new Uint8Array(n);
    this.owner = new Int16Array(n);
    this.chunksX = Math.ceil(side / CHUNK);
    this.chunksY = Math.ceil(side / CHUNK);
    this.groundVersion = new Uint32Array(this.chunksX * this.chunksY).fill(1);
    this.treeVersion = new Uint32Array(this.chunksX * this.chunksY).fill(1);
    this.grassVersion = new Uint32Array(this.chunksX * this.chunksY).fill(1);
  }

  index(x: number, y: number): number {
    return y * this.w + x;
  }

  inside(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.w && y < this.h;
  }

  /** Tile under a float position, or -1 outside. */
  at(x: number, y: number): number {
    const tx = Math.floor(x);
    const ty = Math.floor(y);
    return this.inside(tx, ty) ? ty * this.w + tx : -1;
  }

  /** Standing water: sea or lake. Rivers are waded through. */
  isDeep(i: number): boolean {
    const water = this.water[i];
    return water === WATER.ocean || water === WATER.lake;
  }

  /** Shallow enough to stand in. */
  isWadeable(i: number): boolean {
    return this.level[i] - this.height[i] < 0.012;
  }

  groundAt(i: number): number {
    return this.ground[(((i / this.w) | 0) >> 3) * Math.ceil(this.w / PLOT) + ((i % this.w) >> 3)];
  }

  moistureAt(i: number): number {
    return Math.min(1, Math.max(0, this.moisture[i] + this.wet[i] / 510 - (this.dry[i] * DROUGHT.moisture) / 255));
  }

  fertilityAt(i: number): number {
    return Math.min(1, Math.max(0, this.fertility[i] + (this.ash[i] > 0 ? 0.1 : 0) + FATE.soil[this.aura[i]]));
  }

  /** Grass this tile can carry: biome first, then how rich the ground is. */
  grassLimit(i: number): number {
    return 255 * BIOMES[this.biome[i]].grass * (0.5 + 0.5 * Math.min(1, this.fertilityAt(i) * 1.7));
  }

  /** 0 = grazed bare … 3 = full; the ground shows these four levels. */
  grassLevel(i: number): number {
    const limit = this.grassLimit(i);
    return limit < 1 ? 3 : Math.min(3, Math.floor((this.grass[i] / limit) * 4.2));
  }

  /** The ground of this tile looks different now. Neighbor chunks share the border tiles. */
  touch(i: number): void {
    this.version++;
    this.bump(this.groundVersion, i % this.w, (i / this.w) | 0);
  }

  /** Something has changed slowly: grass has grown or was eaten, ash and burns have faded, high water has come or gone. The picture may follow a little later. */
  touchGrass(i: number): void {
    this.version++;
    this.bump(this.grassVersion, i % this.w, (i / this.w) | 0);
  }

  touchTree(i: number): void {
    this.version++;
    const x = i % this.w;
    const y = (i / this.w) | 0;
    // Crowns reach into the chunks above and beside, shadows a little into the one below.
    const cx1 = (Math.min(this.w - 1, x + 3) / CHUNK) | 0;
    const cy1 = (Math.min(this.h - 1, y + 1) / CHUNK) | 0;
    for (let cy = (Math.max(0, y - 3) / CHUNK) | 0; cy <= cy1; cy++) {
      for (let cx = (Math.max(0, x - 2) / CHUNK) | 0; cx <= cx1; cx++) this.treeVersion[cy * this.chunksX + cx]++;
    }
  }

  touchRect(x0: number, y0: number, x1: number, y1: number): void {
    this.version++;
    const cx0 = Math.max(0, Math.floor((x0 - 1) / CHUNK));
    const cy0 = Math.max(0, Math.floor((y0 - 1) / CHUNK));
    const cx1 = Math.min(this.chunksX - 1, Math.floor(x1 / CHUNK));
    const cy1 = Math.min(this.chunksY - 1, Math.floor(y1 / CHUNK));
    for (let cy = cy0; cy <= cy1; cy++) {
      for (let cx = cx0; cx <= cx1; cx++) this.groundVersion[cy * this.chunksX + cx]++;
    }
  }

  private bump(versions: Uint32Array, x: number, y: number): void {
    const cx = (x / CHUNK) | 0;
    const cy = (y / CHUNK) | 0;
    const row = cy * this.chunksX;
    versions[row + cx]++;
    const mx = x % CHUNK;
    const my = y % CHUNK;
    const sideX = mx === 0 ? -1 : mx === CHUNK - 1 ? 1 : 0;
    const sideY = my === 0 ? -1 : my === CHUNK - 1 ? 1 : 0;
    const okX = sideX !== 0 && cx + sideX >= 0 && cx + sideX < this.chunksX;
    const okY = sideY !== 0 && cy + sideY >= 0 && cy + sideY < this.chunksY;
    if (okX) versions[row + cx + sideX]++;
    if (okY) versions[row + sideY * this.chunksX + cx]++;
    if (okX && okY) versions[row + sideY * this.chunksX + cx + sideX]++;
  }

  /** 0 at the edge of the map, 1 from the inner end of the ocean border on. */
  borderFade(x: number, y: number): number {
    const edge = Math.min(x + 0.5, y + 0.5, this.w - x - 0.5, this.h - y - 0.5) / (this.w * BORDER);
    const t = Math.min(1, edge);
    return t * t * (3 - 2 * t);
  }
}
