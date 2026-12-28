import { CHUNK, STAGE, TREES, WATER } from '../engine/config';
import { hash2 } from '../engine/Rng';
import type { World } from '../world/World';
import { sheds, TREE_VARIANTS } from './art/trees';
import { hollowAt, lightAt, surfaceInk, waterStep } from './ChunkWindow';
import { type Code, CODE_MASK, FROST, ink, LIES, PAINT, poolCode, riverCode, stepCode, WATER_LAST, waterCode } from './Codes';
import { cropCode, isTilled } from './Crops';
import { BAYER_4 } from './dither';
import { shedsAt } from './Foliage';
import { PATCH_MASK, PATCH_SHIFT, PATCHES, PLATES } from './GroundTextures';
import { roofCode } from './Masonry';
import { crownInk } from './MidTrees';
import { roadCode } from './Roads';
import { coverOf, lies, sheetOf, type SeasonLook } from './Tint';
import { variantAt } from './TreeSpot';

const ASH = ink('ash');
const SOIL = ink('soil');
const DRY = LIES.never >> 14;
const ICY = LIES.ice >> 14;
/** Inks of the crowns by species: for each variant, and last for trees that keep their leaves. */
const LEAVES = TREES.map((_, species) =>
  Array.from({ length: TREE_VARIANTS + 1 }, (_, v) => crownInk(species, v, v < TREE_VARIANTS && sheds(species))),
);
/** Snow melts in patches of a few tiles. */
const PATCH = 5;

/** The whole world at one pixel per tile. Also the source of the minimap. */
export class FarTerrain {
  readonly canvas = document.createElement('canvas');
  /** Goes up with every upload; the minimap compares it. */
  version = 0;
  private readonly ctx = this.canvas.getContext('2d') as CanvasRenderingContext2D;
  private image = new ImageData(1, 1);
  private pixels = new Uint32Array(0);
  private codes = new Uint16Array(0);
  private ground = new Uint32Array(0);
  private trees = new Uint32Array(0);
  private grass = new Uint32Array(0);
  /** Look of each chunk, and whose turn it is to get the latest one. */
  private looks = new Uint32Array(0);
  private turn = 0;
  private seen = 0;
  private next = 0;

  constructor(private readonly look: SeasonLook) {}

  begin(world: World): void {
    this.canvas.width = world.w;
    this.canvas.height = world.h;
    this.image = new ImageData(world.w, world.h);
    this.pixels = new Uint32Array(this.image.data.buffer);
    this.codes = new Uint16Array(world.w * world.h);
    this.ground = new Uint32Array(world.groundVersion.length);
    this.trees = new Uint32Array(world.groundVersion.length);
    this.grass = new Uint32Array(world.groundVersion.length);
    this.looks = new Uint32Array(world.groundVersion.length);
    this.turn = 0;
    this.seen = 0;
    this.next = 0;
  }

  /** Repaints changed chunks until the deadline; returns true when everything is current. */
  update(world: World, deadline: number): boolean {
    if (this.seen === world.version) return true;
    const count = this.ground.length;
    const target = world.version;
    for (let n = 0; n < count; n++) {
      const c = this.next;
      this.next = (this.next + 1) % count;
      const same = this.ground[c] === world.groundVersion[c] && this.trees[c] === world.treeVersion[c];
      if (same && this.grass[c] === world.grassVersion[c]) continue;
      this.ground[c] = world.groundVersion[c];
      this.trees[c] = world.treeVersion[c];
      this.grass[c] = world.grassVersion[c];
      this.paint(world, (c % world.chunksX) * CHUNK, ((c / world.chunksX) | 0) * CHUNK);
      if (performance.now() >= deadline) return false;
    }
    this.seen = target;
    return true;
  }

  /** Colors chunks anew when the season has moved on, one after the other. True when all of them show its latest look. */
  recolor(world: World, deadline: number): boolean {
    const { looks, look } = this;
    for (let n = 0; n < looks.length; n++) {
      const c = this.turn;
      if (looks[c] !== look.version) {
        if (performance.now() >= deadline) return false;
        looks[c] = look.version;
        this.color(world, (c % world.chunksX) * CHUNK, ((c / world.chunksX) | 0) * CHUNK);
      }
      this.turn = (c + 1) % looks.length;
    }
    return true;
  }

  private paint(world: World, x0: number, y0: number): void {
    for (let y = y0; y < y0 + CHUNK; y++) for (let x = x0; x < x0 + CHUNK; x++) this.codes[y * world.w + x] = farCode(world, x, y);
    this.color(world, x0, y0);
  }

  /** Turns the codes of a chunk into colors. */
  private color(world: World, x0: number, y0: number): void {
    const { codes, pixels } = this;
    const { line } = this.look;
    for (let y = y0; y < y0 + CHUNK; y++) {
      const patches = ((y * PATCH) & PATCH_MASK) << PATCH_SHIFT;
      for (let x = x0, i = y * world.w + x0; x < x0 + CHUNK; x++, i++) {
        const code = codes[i];
        const k = code & CODE_MASK;
        const kind = code >>> 14;
        const snow = kind === DRY ? 0 : coverOf(world, i, line);
        const cover = kind === ICY ? sheetOf(world, i, snow) : snow;
        const place = patches | ((x * PATCH) & PATCH_MASK);
        pixels[i] = cover > 0 && lies(code, cover, PATCHES[place], PLATES[place]) ? FROST[k] : PAINT[k];
      }
    }
    this.ctx.putImageData(this.image, 0, 0, x0, y0, CHUNK, CHUNK);
    this.version++;
  }
}

/** One tile seen from far away. */
export function farCode(world: World, x: number, y: number): Code {
  const i = y * world.w + x;
  const water = world.water[i];
  const bayer = (BAYER_4[((y & 3) << 2) | (x & 3)] + 0.5) / 16;
  if (water === WATER.ocean || water === WATER.lake) {
    const step = Math.floor(waterStep(world, x, y) + 0.5 + (bayer - 0.5) * 0.9);
    return waterCode(step < 0 ? 0 : step > WATER_LAST ? WATER_LAST : step);
  }
  const way = roadCode(world, i, Math.round(lightAt(world, x, y)));
  if (way !== 0) return way;
  if (water === WATER.river) return riverCode(1);
  if (world.flood[i] > 80) return poolCode(((x + y * 3) & 7) === 0 ? 2 : 1);
  const b = world.building[i] === 0 ? null : world.buildings[world.building[i]];
  if (b) return roofCode(b, x, y);
  const roll = hash2(x, y, 131);
  if (isTilled(world, i)) return cropCode(world, i, roll);
  // A rare one-step variation keeps plains alive.
  const grain = (roll & 15) === 0 ? 1 : (roll & 15) === 1 ? -1 : 0;
  const light = lightAt(world, x, y) * 1.25 - hollowAt(world, x, y);
  const stage = world.treeStage[i];
  if (stage === STAGE.mature || stage === STAGE.old) {
    const crown = 1 + Math.floor(light * 0.7 + 0.5 + (bayer - 0.5) * 0.6) + ((roll >> 4) % 3 === 0 ? 1 : 0);
    return stepCode(LEAVES[world.treeSpecies[i]][shedsAt(world, i, x, y) ? variantAt(x, y) : TREE_VARIANTS], crown < 0 ? 0 : crown > 4 ? 4 : crown) | LIES.top;
  }
  let ground = surfaceInk(world, i, x, y);
  if (world.ash[i] > 40 || stage === STAGE.charred) ground = ASH;
  else if (world.grassLevel(i) === 0 && (roll & 3) !== 0) ground = SOIL;
  const shade = 2 + Math.floor(light + 0.5 + (bayer - 0.5) * 0.6) + grain;
  return stepCode(ground, shade < 0 ? 0 : shade > 4 ? 4 : shade);
}
