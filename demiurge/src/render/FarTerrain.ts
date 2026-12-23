import { CHUNK, STAGE, TREES, WATER } from '../engine/config';
import { hash2 } from '../engine/Rng';
import type { World } from '../world/World';
import { hollowAt, lightAt, surfaceInk, waterStep } from './ChunkWindow';
import { cropPixel, isTilled } from './Crops';
import { BAYER_4 } from './dither';
import { GROUND, ink, RIVER_PIXELS, WATER_LAST, WATER_STEPS } from './GroundPalette';
import { roofPixel } from './Masonry';
import { ramp, type Pixel } from './Palette';
import { roadPixel } from './Roads';

const ASH = ink('ash');
const SOIL = ink('soil');
const LEAVES = TREES.map((tree) => ramp(tree.leaf).pixels);

/** The whole world at one pixel per tile. Also the source of the minimap. */
export class FarTerrain {
  readonly canvas = document.createElement('canvas');
  /** Goes up with every upload; the minimap compares it. */
  version = 0;
  private readonly ctx = this.canvas.getContext('2d') as CanvasRenderingContext2D;
  private readonly image = new ImageData(CHUNK, CHUNK);
  private readonly pixels = new Uint32Array(this.image.data.buffer);
  private ground = new Uint32Array(0);
  private trees = new Uint32Array(0);
  private grass = new Uint32Array(0);
  private seen = 0;
  private next = 0;

  begin(world: World): void {
    this.canvas.width = world.w;
    this.canvas.height = world.h;
    this.ground = new Uint32Array(world.groundVersion.length);
    this.trees = new Uint32Array(world.groundVersion.length);
    this.grass = new Uint32Array(world.groundVersion.length);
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
      this.paint(world, c % world.chunksX, (c / world.chunksX) | 0);
      if (performance.now() >= deadline) return false;
    }
    this.seen = target;
    return true;
  }

  private paint(world: World, cx: number, cy: number): void {
    for (let ty = 0; ty < CHUNK; ty++) {
      const y = cy * CHUNK + ty;
      for (let tx = 0; tx < CHUNK; tx++) {
        this.pixels[ty * CHUNK + tx] = farPixel(world, cx * CHUNK + tx, y);
      }
    }
    this.ctx.putImageData(this.image, cx * CHUNK, cy * CHUNK);
    this.version++;
  }
}

/** Color of one tile seen from far away. */
export function farPixel(world: World, x: number, y: number): Pixel {
  const i = y * world.w + x;
  const water = world.water[i];
  const bayer = (BAYER_4[((y & 3) << 2) | (x & 3)] + 0.5) / 16;
  if (water === WATER.ocean || water === WATER.lake) {
    const step = Math.floor(waterStep(world, x, y) + 0.5 + (bayer - 0.5) * 0.9);
    return WATER_STEPS[step < 0 ? 0 : step > WATER_LAST ? WATER_LAST : step];
  }
  const way = roadPixel(world, i, Math.round(lightAt(world, x, y)));
  if (way !== 0) return way;
  if (water === WATER.river) return RIVER_PIXELS[1];
  const b = world.building[i] === 0 ? null : world.buildings[world.building[i]];
  if (b) return roofPixel(b, x, y);
  const roll = hash2(x, y, 131);
  if (isTilled(world, i)) return cropPixel(world, i, roll);
  // A rare one-step variation keeps plains alive.
  const grain = (roll & 15) === 0 ? 1 : (roll & 15) === 1 ? -1 : 0;
  const light = lightAt(world, x, y) * 1.25 - hollowAt(world, x, y);
  const stage = world.treeStage[i];
  if (stage === STAGE.mature || stage === STAGE.old) {
    const crown = 1 + Math.floor(light * 0.7 + 0.5 + (bayer - 0.5) * 0.6) + ((roll >> 4) % 3 === 0 ? 1 : 0);
    return LEAVES[world.treeSpecies[i]][crown < 0 ? 0 : crown > 4 ? 4 : crown];
  }
  let color = surfaceInk(world, i, x, y);
  if (world.ash[i] > 40 || stage === STAGE.charred) color = ASH;
  else if (world.grassLevel(i) === 0 && (roll & 3) !== 0) color = SOIL;
  const shade = 2 + Math.floor(light + 0.5 + (bayer - 0.5) * 0.6) + grain;
  return GROUND[color * 5 + (shade < 0 ? 0 : shade > 4 ? 4 : shade)];
}
