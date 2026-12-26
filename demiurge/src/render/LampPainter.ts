import { CHUNK, LAMP_COLORS, LAMP_LIGHT, LAMPS, NP_NEAR, STAGE, TOWN_GLOW, WATER } from '../engine/config';
import { hash01 } from '../engine/Rng';
import type { Building } from '../world/Building';
import type { World } from '../world/World';
import type { LightSpot } from './art/buildings/lights';
import { POSE } from './art/Easel';
import { type Foliage, mainOf } from './Foliage';
import { LEVELS } from './lampRules';
import { levelIn, type Lamps } from './Lamps';
import { LightBuffer, type Light } from './LightBuffer';
import type { Picture } from './Masonry';
import { kingdomRamp, mixHex } from './Palette';
import { sprites } from './Sprites';
import { frozen } from './Tint';
import { slotOf, spotX, spotY, variantAt } from './TreeSpot';

/** Tiles that trees and roofs reach up over what stands behind them. */
const TREE_REACH = 3;
const ROOF_REACH = 5;
/** Side of the largest building. */
const LARGE = 4;
/** How far light on the ground is tinted by its lamp; the rest is the color of day. */
const TINT = 0.62;
/** How brightly the spark of a house shines from far above. */
const SPARKLE = 0.72;

const toLight = (hex: string): Light => {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};
/** The color of a flame or a window, what falls from it on the ground, and what mirrors it. */
interface Shine {
  readonly lamp: Light;
  readonly fall: Light;
  readonly deep: Light;
}
function shineOf(hex: string): Shine {
  const lamp = toLight(hex);
  return { lamp, fall: toLight(mixHex('#ffffff', hex, TINT)), deep: [lamp[0] ** 2, lamp[1] ** 2, lamp[2] ** 2] };
}
const RACES = LAMP_COLORS.races.map(shineOf);
const FLAMES = { torch: shineOf(LAMP_COLORS.torch), forge: shineOf(LAMP_COLORS.forge), fire: shineOf(LAMP_COLORS.fire) };
const FAITHS = new Map<number, Shine>();

function colorOf(b: Building, kind: LightSpot['kind'], tone: number): Shine {
  if (kind === 'torch' || kind === 'forge' || kind === 'fire') return FLAMES[kind];
  if (tone === 0) return RACES[b.race] ?? RACES[0];
  let shine = FAITHS.get(tone);
  // Lamp light behind colored glass.
  if (!shine) FAITHS.set(tone, (shine = shineOf(mixHex(kingdomRamp(tone - 1).hex[3], LAMP_COLORS.races[0], 0.3))));
  return shine;
}

/** Paints the lamps of one chunk: what they do to the ground, and how they shine themselves. */
export class LampPainter {
  /** Light that falls on things. */
  readonly pools: LightBuffer;
  /** Light that comes from lamps. */
  readonly shine: LightBuffer;
  /** Buildings that can shine into the chunk. */
  private readonly near: number[] = [];
  /** By building: what stands before its lamps, looked up once in a night. */
  private readonly views = new Map<number, Outlook>();
  private world: World | null = null;
  private line = 0;
  /** Native pixel of the world in the corner of the chunk. */
  private left = 0;
  private top = 0;

  constructor(
    private readonly np: number,
    private readonly foliage: Foliage,
  ) {
    this.pools = new LightBuffer(CHUNK * np);
    this.shine = new LightBuffer(CHUNK * np);
  }

  /** Trees and houses may have changed since the last night. */
  forget(): void {
    this.views.clear();
  }

  /** `line` = the snowline of the moment: ice mirrors nothing. */
  paint(world: World, lamps: Lamps, cx: number, cy: number, line: number): void {
    const { pools, shine, near, np } = this;
    pools.clear();
    shine.clear();
    this.world = world;
    this.line = line;
    this.left = cx * CHUNK * np;
    this.top = cy * CHUNK * np;
    this.gather(world, lamps, cx * CHUNK, cy * CHUNK);
    for (const k of near) {
      const code = lamps.codes[k];
      const b = world.buildings[k];
      const picture = lamps.pictures[k];
      if (code === 0 || !b || !picture) continue;
      if (np === 1) this.spark(b, picture.lights, code, lamps.tones[k]);
      else {
        const outlook = this.outlook(k, b, picture);
        let open = 0;
        for (let n = 0; n < picture.lights.length; n++) {
          const level = levelIn(code, n);
          if (level === 0) continue;
          const sight = (outlook.lamps[n] ??= this.look(b, picture.lights[n]));
          this.lamp(b, picture.lights[n], sight, level / LEVELS, lamps.tones[k]);
          if (sight.dots.length > 0) open |= 1 << n;
        }
        if (np === NP_NEAR) lamps.open[k] = open;
      }
    }
  }

  private outlook(k: number, b: Building, picture: Picture): Outlook {
    const known = this.views.get(k);
    if (known && known.picture === picture && known.b === b) return known;
    const fresh = { b, picture, lamps: [] };
    this.views.set(k, fresh);
    return fresh;
  }

  /** What can be seen of a lamp, and where its light meets water. */
  private look(b: Building, { x, w, dots }: LightSpot): Sight {
    const west = b.x * NP_NEAR;
    const foot = b.y + b.h;
    const open: number[] = [];
    for (let n = 0; n < dots.length; n += 2) {
      const px = west + dots[n];
      const py = foot * NP_NEAR - 1 - dots[n + 1];
      if (!this.covered(b, px, py)) open.push(px, py);
    }
    const middle = b.x + (x + w / 2) / NP_NEAR;
    let shore = foot;
    while (shore < foot + LAMPS.mirror / 2 && !this.wet(middle, shore)) shore++;
    return { dots: open, shore: this.wet(middle, shore) ? shore : -1 };
  }

  /** Buildings whose light can reach the chunk. */
  private gather(world: World, { codes, xs, ys }: Lamps, x0: number, y0: number): void {
    const { near } = this;
    const { reach } = LAMPS;
    near.length = 0;
    const end = Math.min(world.buildings.length, codes.length);
    for (let k = 1; k < end; k++) {
      if (codes[k] !== 0 && xs[k] < x0 + CHUNK + reach && xs[k] > x0 - reach - LARGE && ys[k] < y0 + CHUNK + reach + ROOF_REACH && ys[k] > y0 - reach - LARGE) near.push(k);
    }
  }

  private lamp(b: Building, spot: LightSpot, { dots, shore }: Sight, level: number, tone: number): void {
    const { pools, shine, np, left, top } = this;
    const { kind } = spot;
    const { reach, ground, halo, air } = LAMP_LIGHT[kind];
    const { lamp, fall, deep } = colorOf(b, kind, tone);
    const west = b.x * NP_NEAR;
    const foot = (b.y + b.h) * NP_NEAR;
    const k = np / NP_NEAR;
    for (let n = 0; n < dots.length; n += 2) {
      const x = Math.floor(dots[n] * k) - left;
      const y = Math.floor(dots[n + 1] * k) - top;
      pools.dot(x, y, WHITE, level);
      shine.dot(x, y, lamp, 0.8 * level);
    }
    const x = (west + spot.x + spot.w / 2) * k - left;
    const high = (spot.y + spot.h / 2) / NP_NEAR;
    // From high up light falls farther, and thinner.
    const wide = reach + high * 0.35;
    pools.pool(x, foot * k - top + 0.25 * np, wide * np, (high + 0.9) * np, wide * 0.75 * np, fall, (ground * level) / (1 + high * 0.22));
    if (dots.length === 0) return;
    shine.pool(x, (foot - spot.y - spot.h / 2) * k - top, halo * np, halo * np, halo * np, lamp, air * level);
    if (shore >= 0) this.mirror(b.x + (spot.x + spot.w / 2) / NP_NEAR, shore, lamp, deep, level);
  }

  /** From high above a whole house is one spark. */
  private spark(b: Building, lights: readonly LightSpot[], code: number, tone: number): void {
    let sum = 0;
    let first = -1;
    for (let n = 0; n < lights.length; n++) {
      const level = levelIn(code, n);
      sum += level / LEVELS;
      if (level > 0 && (first < 0 || lights[n].kind === 'forge')) first = n;
    }
    if (first < 0) return;
    const { lamp, fall, deep } = colorOf(b, lights[first].kind, tone);
    const x = Math.floor(b.x + b.w / 2) - this.left;
    const y = b.y + b.h - 1 - this.top;
    const light = Math.min(1, TOWN_GLOW.spark * Math.min(1, sum) + TOWN_GLOW.more * Math.max(0, sum - 1));
    const { haze, air, ground } = TOWN_GLOW;
    // Gold on snow as well as on dark roofs.
    this.pools.dot(x, y, deep, light);
    this.shine.dot(x, y, lamp, light * SPARKLE);
    const share = Math.min(2, sum);
    this.shine.pool(x + 0.5, y + 0.5, haze, haze, haze, lamp, air * share);
    this.pools.pool(x + 0.5, y + 0.5, haze, haze, haze, fall, ground * share);
  }

  /** A lamp by the water draws a broken line of light on it, toward whoever looks. */
  private mirror(x: number, from: number, lamp: Light, deep: Light, level: number): void {
    const { np, left, top, shine, pools } = this;
    const rows = LAMPS.mirror * np;
    for (let row = 1; row < rows; row++) {
      const fade = 1 - row / rows;
      const seed = Math.floor(x * NP_NEAR);
      const y = from * np + row;
      const roll = hash01(seed, y, 6143);
      if (roll > 0.25 + fade * 0.5) continue;
      const wide = 1 + Math.floor(hash01(seed, y, 6151) * (np / 2));
      const px = Math.floor(x * np + (hash01(seed, y, 6163) - 0.5) * (1 + (1 - fade) * np * 0.6) - wide / 2 + 0.5);
      for (let n = 0; n < wide; n++) {
        if (!this.wet((px + n) / np, y / np)) continue;
        // Water takes the color of the lamp before it shines in it, or gold would turn gray on blue.
        pools.dot(px + n - left, y - top, deep, level * Math.min(1, fade * 1.6));
        shine.dot(px + n - left, y - top, lamp, LAMPS.mirrored * level * fade);
      }
    }
  }

  private wet(x: number, y: number): boolean {
    const { world } = this;
    const i = world?.at(x, y) ?? -1;
    return world !== null && i >= 0 && world.water[i] !== WATER.none && world.road[i] === 0 && world.building[i] === 0 && !frozen(world, i, this.line);
  }

  /** Does a tree or a roof farther south hide this native pixel of the world? */
  private covered(b: Building, px: number, py: number): boolean {
    const { world } = this;
    if (!world) return false;
    const store = sprites();
    const { atlas } = store;
    const foot = b.y + b.h;
    const tx = Math.floor(px / NP_NEAR);
    for (let y = foot; y < Math.min(world.h, foot + ROOF_REACH + 1); y++) {
      for (let x = Math.max(0, tx - 1); x <= Math.min(world.w - 1, tx + 1); x++) {
        const f = world.buildings[world.building[y * world.w + x]];
        if (!f || f === b || f.y + f.h <= foot) continue;
        const { id } = store.masonry.picture(f);
        if (solid(atlas.image(id), px - f.x * NP_NEAR + atlas.ax[id], py - (f.y + f.h) * NP_NEAR + atlas.ay[id])) return true;
      }
    }
    for (let y = foot; y < Math.min(world.h, foot + TREE_REACH); y++) {
      for (let x = Math.max(0, tx - 1); x <= Math.min(world.w - 1, tx + 1); x++) {
        const i = y * world.w + x;
        if (world.treeStage[i] === STAGE.none) continue;
        // Light shines through the branches of winter.
        const id = store.grove.tree(world.treeSpecies[i], slotOf(world, i), variantAt(x, y), POSE.rest, mainOf(this.foliage.tree(world, i, x, y)));
        if (solid(atlas.image(id), px - x * NP_NEAR - spotX(x, y) + atlas.ax[id], py - y * NP_NEAR - spotY(x, y) + atlas.ay[id])) return true;
      }
    }
    return false;
  }
}

/** What can be seen of a lamp: its open pixels, as pairs in native pixels of the world, and the first row of water before it, or -1. */
interface Sight {
  readonly dots: readonly number[];
  readonly shore: number;
}
interface Outlook {
  readonly b: Building;
  readonly picture: Picture;
  readonly lamps: Array<Sight | undefined>;
}

const WHITE: Light = [1, 1, 1];

const solid = ({ w, h, pixels }: { w: number; h: number; pixels: Uint32Array }, x: number, y: number): boolean =>
  x >= 0 && y >= 0 && x < w && y < h && pixels[y * w + x] >>> 24 > 128;
