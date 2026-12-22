import {
  BIOME, BIOMES, LIFE_MAP, MAP_MODES, RESOURCES, SCALES, WATER, type MapModeId, type ScaleId,
} from '../engine/config';
import type { Sim } from '../engine/Sim';
import { toMeters, type World } from '../world/World';
import { hexToPixel, mixHex, ramp, type Pixel } from './Palette';
import { LifeMap } from './LifeMap';
import type { FrameView, RenderLayer } from './Renderer';

const LUT_SIZE = 256;

interface Lut {
  readonly from: number;
  readonly to: number;
  readonly pixels: Uint32Array;
}

function buildLut(id: ScaleId): Lut {
  const stops: ReadonlyArray<readonly [number, string]> = SCALES[id];
  const from = stops[0][0];
  const to = stops[stops.length - 1][0];
  const pixels = new Uint32Array(LUT_SIZE);
  for (let k = 0, s = 0; k < LUT_SIZE; k++) {
    const v = from + ((to - from) * k) / (LUT_SIZE - 1);
    while (s < stops.length - 2 && v > stops[s + 1][0]) s++;
    const t = Math.min(1, Math.max(0, (v - stops[s][0]) / (stops[s + 1][0] - stops[s][0])));
    pixels[k] = hexToPixel(mixHex(stops[s][1], stops[s + 1][1], t));
  }
  return { from, to, pixels };
}

const LUTS = Object.fromEntries(
  (Object.keys(SCALES) as ScaleId[]).map((id) => [id, buildLut(id)]),
) as Record<ScaleId, Lut>;

function shade(lut: Lut, value: number): Pixel {
  const k = ((value - lut.from) / (lut.to - lut.from)) * (LUT_SIZE - 1);
  return lut.pixels[k <= 0 ? 0 : k >= LUT_SIZE - 1 ? LUT_SIZE - 1 : k | 0];
}

const alpha = (pixel: Pixel, a: number): Pixel => ((pixel & 0x00ffffff) | (Math.round(a * 255) << 24)) >>> 0;

/** Flat, clearly different colors; a biome looks the same on the map and in the legend. */
export const BIOME_COLORS = BIOMES.map((b) => ramp(b.key === 'lake' ? 'info' : b.key === 'peaks' ? 'foam' : b.ramp).hex[2]);
const BIOME_PIXELS = Uint32Array.from(BIOME_COLORS, (hex) => hexToPixel(hex));
export const RESOURCE_COLORS = RESOURCES.map((r) => ramp(r.ramp).hex[3]);
const RESOURCE_PIXELS = Uint32Array.from(RESOURCE_COLORS, (hex) => hexToPixel(hex));
export const FISH_COLOR = ramp('shallow').hex[4];
const FISH = hexToPixel(FISH_COLOR);
const DIM = alpha(ramp('voidMist').pixels[0], 0.62);

/** Color of one tile per mode; 0 = transparent. */
const PAINT: Record<Exclude<MapModeId, 'terrain' | 'life'>, (world: World, i: number) => Pixel> = {
  biomes: (world, i) => BIOME_PIXELS[world.water[i] === WATER.lake ? BIOME.lake : world.biome[i]],
  elevation: (world, i) => shade(LUTS.elevation, toMeters(world.height[i])),
  temperature: (world, i) => shade(LUTS.temperature, world.temperature[i]),
  moisture: (world, i) => (world.isDeep(i) ? 0 : shade(LUTS.moisture, world.moistureAt(i))),
  fertility: (world, i) => (world.isDeep(i) ? 0 : shade(LUTS.fertility, world.fertilityAt(i))),
  resources: (world, i) => {
    if (world.resource[i] !== 0) return RESOURCE_PIXELS[world.resource[i]];
    const fish = world.fish[i];
    return fish > 24 ? alpha(FISH, 0.25 + (fish / 255) * 0.65) : DIM;
  },
};

const SMOOTH: Record<MapModeId, boolean> = {
  terrain: false, biomes: false, elevation: true, temperature: true, moisture: true, fertility: true, resources: false, life: true,
};

/** One pixel per tile, painted a few rows per frame. */
class ModeMap {
  readonly canvas = document.createElement('canvas');
  mode: MapModeId = 'terrain';
  ready = false;
  strength = 0;
  private readonly ctx = this.canvas.getContext('2d') as CanvasRenderingContext2D;
  private image = new ImageData(1, 1);
  private pixels = new Uint32Array(1);
  private row = 0;
  private seen = -1;
  private target = 0;

  open(world: World, mode: MapModeId): void {
    if (this.canvas.width !== world.w) {
      this.canvas.width = world.w;
      this.canvas.height = world.h;
      this.image = new ImageData(world.w, MAP_MODES.rowsPerFrame);
      this.pixels = new Uint32Array(this.image.data.buffer);
    }
    this.mode = mode;
    this.ready = mode === 'terrain' || mode === 'life';
    this.strength = 0;
    this.row = 0;
    this.seen = -1;
  }

  paint(world: World): void {
    if (this.mode === 'terrain' || this.mode === 'life') return;
    if (this.row === 0) {
      if (this.seen === world.version) return;
      this.target = world.version;
    }
    const color = PAINT[this.mode];
    const rows = Math.min(MAP_MODES.rowsPerFrame, world.h - this.row);
    const count = rows * world.w;
    const start = this.row * world.w;
    for (let k = 0; k < count; k++) this.pixels[k] = color(world, start + k);
    this.ctx.putImageData(this.image, 0, this.row, 0, 0, world.w, rows);
    this.row += rows;
    if (this.row < world.h) return;
    this.row = 0;
    this.seen = this.target;
    this.ready = true;
  }
}

/** Thematic maps over the terrain. Fields are drawn smooth, categories crisp. */
export class MapModes implements RenderLayer {
  readonly id = 'mapModes';
  private world: World | null = null;
  private current = new ModeMap();
  private former = new ModeMap();
  private sim: Sim | null = null;
  /** Empty land stays visible under a thin veil; the more life, the more solid. */
  private readonly life = new LifeMap((v) => alpha(shade(LUTS.life, v), 0.5 + 0.45 * Math.min(1, v * 1.8)));

  get mode(): MapModeId {
    return this.current.mode;
  }

  begin(sim: Sim | null): void {
    const { mode } = this.current;
    this.sim = sim;
    this.world = sim?.world ?? null;
    this.life.begin(sim);
    if (!this.world) return;
    this.current.open(this.world, mode);
    this.former.open(this.world, 'terrain');
  }

  set(mode: MapModeId): void {
    if (mode === this.current.mode || !this.world) return;
    const next = this.former;
    this.former = this.current;
    this.current = next;
    next.open(this.world, mode);
    if (mode === 'life') this.life.open();
  }

  draw(ctx: CanvasRenderingContext2D, view: FrameView): void {
    const { sim, world, current, former } = this;
    if (!sim || !world) return;
    if (current.mode === 'life') this.life.update(sim, view.dtMs);
    else current.paint(world);
    const step = view.reduceMotion ? 1 : view.dtMs / MAP_MODES.fadeMs;
    if (current.ready) {
      current.strength = Math.min(1, current.strength + step);
      former.strength = Math.max(0, former.strength - step);
    }
    this.drawMap(ctx, view, former);
    this.drawMap(ctx, view, current);
    ctx.globalAlpha = 1;
    ctx.imageSmoothingEnabled = false;
  }

  private drawMap(ctx: CanvasRenderingContext2D, view: FrameView, map: ModeMap): void {
    if (map.mode === 'terrain' || map.strength === 0) return;
    const w = view.x1 - view.x0;
    const h = view.y1 - view.y0;
    if (w <= 0 || h <= 0) return;
    ctx.globalAlpha = map.strength * (map.mode === 'resources' || map.mode === 'life' ? 1 : MAP_MODES.opacity);
    ctx.imageSmoothingEnabled = SMOOTH[map.mode];
    const left = Math.round(view.ox + view.x0 * view.ppt);
    const top = Math.round(view.oy + view.y0 * view.ppt);
    const right = Math.round(view.ox + view.x1 * view.ppt);
    const bottom = Math.round(view.oy + view.y1 * view.ppt);
    if (map.mode === 'life') {
      const k = 1 / LIFE_MAP.cell;
      ctx.drawImage(this.life.canvas, view.x0 * k, view.y0 * k, w * k, h * k, left, top, right - left, bottom - top);
      return;
    }
    ctx.drawImage(map.canvas, view.x0, view.y0, w, h, left, top, right - left, bottom - top);
  }
}
