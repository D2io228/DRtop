import { BUILDING, BUILDINGS, isRampart, LOOKS_OF_BUILDINGS, RACES } from '../engine/config';
import { PHASE, phaseOf, type Building } from '../world/Building';
import type { PixelImage } from './ascii';
import { drawBuilding } from './art/buildings/plans';
import type { Site } from './art/buildings/styles';
import { FLAG_FRAMES, shapeFlag } from './art/flags';
import { haloed } from './art/poses';
import { kingdomRamp, ramp, type Pixel, type Ramp } from './Palette';
import type { SpriteAtlas } from './SpriteAtlas';

/** Different drawings of the same kind of building: houses come in a few, walls in one for every joint. */
const HOUSES = 4;
const VARIANTS = 16;
const PHASES = Object.keys(PHASE).length;

export interface Picture {
  /** Number in the atlas; the next one is the same with a halo. */
  readonly id: number;
  /** Where smoke rises and the flag waves, in tiles from the south-west corner, y upward. */
  readonly smoke: Site['smoke'];
  readonly flag: Site['flag'];
}

/** Half the size, for the middle tier. `ax`, `ay` = south-west corner of the footprint. */
export interface SmallPicture extends PixelImage {
  readonly ax: number;
  readonly ay: number;
}

export const clothOf = (color: number): Ramp => (color === 0 ? ramp('linen') : kingdomRamp(color - 1));

const variantOf = (b: Building): number =>
  isRampart(b.type) ? (b.type === BUILDING.tower ? 0 : b.variant) : b.type === BUILDING.house ? b.variant % HOUSES : b.variant & 1;
const keyOf = (b: Building): number =>
  ((((b.color * RACES.length + b.race) * LOOKS_OF_BUILDINGS + b.look) * BUILDINGS.length + b.type) * VARIANTS + variantOf(b)) * PHASES + phaseOf(b);
const draw = (b: Building): ReturnType<typeof drawBuilding> => drawBuilding(b.type, b.race, b.look, variantOf(b), clothOf(b.color), phaseOf(b));

/** Buildings are drawn when they are first seen: there are thousands of combinations. */
export class Masonry {
  private readonly pictures = new Map<number, Picture>();
  /** First frame of the flag of each kingdom. */
  private readonly flags = new Map<number, number>();

  constructor(private readonly atlas: SpriteAtlas) {}

  picture(b: Building): Picture {
    const key = keyOf(b);
    const ready = this.pictures.get(key);
    if (ready) return ready;
    const image = draw(b);
    const tiles = (p: Site['smoke']): Site['smoke'] => p && [p[0] / 8, p[1] / 8];
    const made = { id: this.atlas.add(image, image.ax, image.ay), smoke: tiles(image.smoke), flag: tiles(image.flag) };
    this.atlas.add(haloed(image), image.ax + 1, image.ay + 1);
    this.atlas.pack();
    this.pictures.set(key, made);
    return made;
  }

  flag(color: number, frame: number): number {
    let first = this.flags.get(color);
    if (first === undefined) {
      first = this.atlas.count;
      for (let k = 0; k < FLAG_FRAMES; k++) this.atlas.add(shapeFlag(clothOf(color), k), 1, 2);
      this.atlas.pack();
      this.flags.set(color, first);
    }
    return first + frame;
  }
}

const small = new Map<number, SmallPicture>();

export function smallPicture(b: Building): SmallPicture {
  const key = keyOf(b);
  let picture = small.get(key);
  if (!picture) small.set(key, (picture = halve(draw(b))));
  return picture;
}

/** One pixel for four: the one that is most like the others, so edges stay crisp and colors pure. */
function halve({ w, h, pixels, ax, ay }: PixelImage & { ax: number; ay: number }): SmallPicture {
  // Blocks are counted from the corner of the footprint, which lies on a whole tile.
  const left = ax & 1;
  const top = ay & 1;
  const sw = (w + left + 1) >> 1;
  const sh = (h + top + 1) >> 1;
  const out = new Uint32Array(sw * sh);
  const four: Pixel[] = [0, 0, 0, 0];
  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      let filled = 0;
      for (let k = 0; k < 4; k++) {
        const px = x * 2 - left + (k & 1);
        const py = y * 2 - top + (k >> 1);
        four[k] = px < 0 || py < 0 || px >= w || py >= h ? 0 : pixels[py * w + px];
        if (four[k] >>> 24 === 255) filled++;
      }
      if (filled < 2) {
        out[y * sw + x] = four.find((p) => p !== 0 && p >>> 24 < 255) ?? 0;
        continue;
      }
      let best = 0;
      let least = Infinity;
      for (const p of four) {
        if (p >>> 24 !== 255) continue;
        let cost = 0;
        for (const q of four) if (q >>> 24 === 255) cost += distance(p, q);
        if (cost >= least) continue;
        least = cost;
        best = p;
      }
      out[y * sw + x] = best;
    }
  }
  return { w: sw, h: sh, pixels: out, ax: (ax + left) >> 1, ay: (ay + top) >> 1 };
}

const distance = (a: Pixel, b: Pixel): number =>
  Math.abs((a & 255) - (b & 255)) + Math.abs(((a >> 8) & 255) - ((b >> 8) & 255)) + Math.abs(((a >> 16) & 255) - ((b >> 16) & 255));

/** Roofs as seen from high above, by race and look. */
const ROOFS = (
  [['thatch', 'timber', 'roofRed'], ['leafRoof', 'leafRoof', 'silverLeaf'], ['grassland', 'slate', 'slate'], ['hide', 'hide', 'hideRed']] as const
).map((looks) => looks.map((id) => ramp(id).pixels));
const RUBBLE = ramp('ash').pixels;

/** Walls as seen from high above, by look. */
const RAMPARTS = (['timber', 'peaks', 'marble'] as const).map((id) => ramp(id).pixels);

/** One tile of a building at one pixel per tile: light on the ridge, dark at the eaves. */
export function roofPixel(b: Building, x: number, y: number): Pixel {
  const phase = phaseOf(b);
  if (phase === PHASE.ruin) return RUBBLE[1 + ((x + y) & 1)];
  if (isRampart(b.type)) return phase < PHASE.whole ? ramp('soil').pixels[2] : RAMPARTS[b.look][b.type === BUILDING.wall ? 2 : b.type === BUILDING.gate ? 1 : 4];
  const row = y - b.y;
  const step = row === 0 ? 4 : row === b.h - 1 ? 1 : 3;
  if (phase < PHASE.whole) return ramp('soil').pixels[step - 1];
  // Halls show whose they are.
  if (b.type === BUILDING.hall && row === 1 && x === b.x + 1) return clothOf(b.color).pixels[3];
  return ROOFS[b.race][b.look][x === b.x + b.w - 1 ? step - 1 : step];
}
