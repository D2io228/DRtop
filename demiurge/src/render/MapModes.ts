import {
  BIOME, BIOMES, CULTURE_MAP, FORCE_MAPS, LIFE_MAP, MAP_MODES, RESOURCES, SCALES, SITE_MAP, SOCIETY_MAP, SOCIETY_MODES, TRADE_MAP, WATER, type MapModeId, type ScaleId, type SocietyMode,
} from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { Kingdom } from '../civ/Kingdoms';
import { toMeters, type World } from '../world/World';
import { hexToPixel, kingdomRamp, mixHex, ramp, type Pixel } from './Palette';
import { CULTURES, FAITHS, MindMap } from './MindMap';
import { forceColor, isForce } from './ForceMaps';
import { LifeMap } from './LifeMap';
import { RelationMap } from './RelationMap';
import { SiteMap } from './SiteMap';
import { SocietyMap } from './SocietyMap';
import type { FrameView, RenderLayer } from './Renderer';
import { Streaks } from './Streaks';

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
const WILD = alpha(ramp('voidMist').pixels[0], TRADE_MAP.paper.wild);
const SEA = alpha(ramp('voidMist').pixels[0], TRADE_MAP.paper.deep);

const onScale = (id: ScaleId, v: number): Pixel => shade(LUTS[id], v);

/** Modes that keep a map of their own instead of one pixel per tile. */
type CoarseMode = 'terrain' | 'life' | 'sites';
const coarse = (mode: MapModeId): mode is CoarseMode => mode === 'terrain' || mode === 'life' || mode === 'sites';

/** Colors that are worked out city by city before the land is painted. */
interface Maps {
  readonly relations: RelationMap;
  readonly cultures: MindMap;
  readonly faiths: MindMap;
  readonly society: SocietyMap;
}

function minds(world: World, i: number, map: MindMap): Pixel {
  const pixel = map.color(world.owner[i], i % world.w, (i / world.w) | 0);
  return pixel === 0 ? (world.isDeep(i) ? 0 : DIM) : alpha(pixel, world.isDeep(i) ? CULTURE_MAP.deep : CULTURE_MAP.veil);
}

const byCity = (mode: MapModeId): mode is 'relations' | 'cultures' | 'faiths' => mode === 'relations' || mode === 'cultures' || mode === 'faiths';

type Paint = (world: World, i: number, sim: Sim, maps: Maps) => Pixel;
const SOCIETY: ReadonlySet<MapModeId> = new Set(SOCIETY_MODES);
const ofSociety = (mode: MapModeId): mode is SocietyMode => SOCIETY.has(mode);

/** Every town in one color: what it is like in the matter that is asked about. */
const town: Paint = (world, i, _, { society }) => {
  const pixel = society.color(world.owner[i]);
  return pixel === 0 ? (world.isDeep(i) ? 0 : DIM) : alpha(pixel, world.isDeep(i) ? SOCIETY_MAP.deep : SOCIETY_MAP.veil);
};
const SOCIETY_PAINT = Object.fromEntries(SOCIETY_MODES.map((mode) => [mode, town])) as Record<SocietyMode, Paint>;

/** Color of one tile per mode; 0 = transparent. */
const PAINT: Record<Exclude<MapModeId, CoarseMode>, Paint> = {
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
  // Neighboring cities of one kingdom differ a little, so that their lands can be told apart.
  relations: (world, i, _, { relations }) => {
    const pixel = relations.color(world.owner[i]);
    return pixel === 0 ? (world.isDeep(i) ? 0 : DIM) : world.isDeep(i) ? alpha(pixel, 0.45) : pixel;
  },
  cultures: (world, i, _, { cultures }) => minds(world, i, cultures),
  faiths: (world, i, _, { faiths }) => minds(world, i, faiths),
  // Paper for the lines of the trade routes: the land of the kingdoms is only hinted at.
  trade: (world, i, { cities }) => {
    const c = cities.get(world.owner[i]);
    if (world.isDeep(i)) return SEA;
    return c ? alpha(kingdomRamp(c.color - 1).pixels[1], TRADE_MAP.paper.owned) : WILD;
  },
  wind: (world, i, sim) => forceColor('wind', sim, world, i, onScale),
  waters: (world, i, sim) => forceColor('waters', sim, world, i, onScale),
  dangers: (world, i, sim) => forceColor('dangers', sim, world, i, onScale),
  air: (world, i, sim) => forceColor('air', sim, world, i, onScale),
  ground: (world, i, sim) => forceColor('ground', sim, world, i, onScale),
  pressure: (world, i, sim) => forceColor('pressure', sim, world, i, onScale),
  currents: (world, i, sim) => forceColor('currents', sim, world, i, onScale),
  plates: (world, i, sim) => forceColor('plates', sim, world, i, onScale),
  wells: (world, i, sim) => forceColor('wells', sim, world, i, onScale),
  wear: (world, i, sim) => forceColor('wear', sim, world, i, onScale),
  firm: (world, i, sim) => forceColor('firm', sim, world, i, onScale),
  hazards: (world, i, sim) => forceColor('hazards', sim, world, i, onScale),
  ...SOCIETY_PAINT,
  political: (world, i, { cities }) => {
    const c = cities.get(world.owner[i]);
    if (!c) return world.isDeep(i) ? 0 : DIM;
    const { pixels } = kingdomRamp(c.color - 1);
    return alpha(pixels[c.id % 3 === 0 ? 1 : c.id % 3 === 1 ? 2 : 3], world.isDeep(i) ? 0.45 : 0.8);
  },
};

const SMOOTH: Record<MapModeId, boolean> = {
  terrain: false, biomes: false, elevation: true, temperature: true, moisture: true, fertility: true, resources: false, life: true, sites: true, political: false, relations: false, cultures: false, faiths: false, trade: false, wind: true, waters: true, dangers: false, air: true, ground: true, pressure: true, currents: true, plates: false, wells: true, wear: true, firm: false, hazards: true,
  wealth: false, density: false, tongues: false, loyalty: false, sickness: false, letters: false, hunger: false, houses: false, lore: false,
};

/** Maps whose colors already let the land shine through. */
const OWN_VEIL: ReadonlySet<MapModeId> = new Set(['resources', 'life', 'sites', 'political', 'relations', 'cultures', 'faiths', 'trade', 'dangers', ...SOCIETY_MODES]);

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
  private seen: number | string = -1;
  private target: number | string = 0;

  open(world: World, mode: MapModeId): void {
    if (this.canvas.width !== world.w) {
      this.canvas.width = world.w;
      this.canvas.height = world.h;
      this.image = new ImageData(world.w, MAP_MODES.rowsPerFrame);
      this.pixels = new Uint32Array(this.image.data.buffer);
    }
    this.mode = mode;
    this.ready = coarse(mode);
    this.strength = 0;
    this.row = 0;
    this.seen = -1;
  }

  paint(sim: Sim, maps: Maps): void {
    if (coarse(this.mode)) return;
    const { world } = sim;
    if (this.row === 0) {
      const now = this.mode === 'political' || this.mode === 'trade' ? sim.territory.version : byCity(this.mode) ? maps[this.mode].version(sim) : ofSociety(this.mode) ? maps.society.version(sim) : isForce(this.mode) ? Math.floor(sim.tick / FORCE_MAPS.ticks[this.mode]) : world.version;
      if (this.seen === now) return;
      if (byCity(this.mode)) maps[this.mode].read(sim);
      else if (ofSociety(this.mode)) maps.society.read(sim, this.mode);
      this.target = now;
    }
    const color = PAINT[this.mode];
    const rows = Math.min(isForce(this.mode) && this.ready ? FORCE_MAPS.rowsPerFrame : MAP_MODES.rowsPerFrame, world.h - this.row);
    const count = rows * world.w;
    const start = this.row * world.w;
    for (let k = 0; k < count; k++) this.pixels[k] = color(world, start + k, sim, maps);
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

  /** Like it, but for good places to settle, seen with the eyes of one people. */
  private readonly sites = new SiteMap((v, claimed) => {
    const pixel = shade(LUTS.sites, v);
    return alpha(pixel, claimed ? SITE_MAP.claimed : 0.88);
  });
  private readonly relations = new RelationMap();
  private readonly maps: Maps = { relations: this.relations, cultures: new MindMap(CULTURES), faiths: new MindMap(FAITHS), society: new SocietyMap(onScale) };
  private readonly streaks = new Streaks();
  /** The people whose taste the settlement map shows. */
  race = 0;

  /** The kingdom through whose eyes the map of relations looks. */
  seer(s: Sim): Kingdom | null {
    return this.relations.seer(s);
  }

  set realm(id: number) {
    this.relations.realm = id;
  }

  get mode(): MapModeId {
    return this.current.mode;
  }

  /** How much of the picture belongs to a map now, 0..1. */
  get veil(): number {
    const { current, former } = this;
    return Math.min(1, (current.mode === 'terrain' ? 0 : current.strength) + (former.mode === 'terrain' ? 0 : former.strength));
  }

  begin(sim: Sim | null): void {
    const { mode } = this.current;
    this.sim = sim;
    this.world = sim?.world ?? null;
    this.life.begin(sim);
    this.sites.begin(this.world);
    this.relations.realm = 0;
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
    if (mode === 'sites') this.sites.open();
  }

  draw(ctx: CanvasRenderingContext2D, view: FrameView): void {
    const { sim, world, current, former } = this;
    if (!sim || !world) return;
    if (current.mode === 'life') this.life.update(sim, view.dtMs);
    else if (current.mode === 'sites') {
      this.sites.update(world, this.race, view.dtMs);
      current.ready = this.sites.ready;
    } else current.paint(sim, this.maps);
    const step = view.reduceMotion ? 1 : view.dtMs / MAP_MODES.fadeMs;
    if (current.ready) {
      current.strength = Math.min(1, current.strength + step);
      former.strength = Math.max(0, former.strength - step);
    }
    this.drawMap(ctx, view, former);
    this.drawMap(ctx, view, current);
    if (isForce(current.mode)) this.streaks.draw(ctx, view, sim, current.mode, current.strength);
    ctx.globalAlpha = 1;
    ctx.imageSmoothingEnabled = false;
  }

  private drawMap(ctx: CanvasRenderingContext2D, view: FrameView, map: ModeMap): void {
    if (map.mode === 'terrain' || map.strength === 0) return;
    const w = view.x1 - view.x0;
    const h = view.y1 - view.y0;
    if (w <= 0 || h <= 0) return;
    ctx.globalAlpha = map.strength * (OWN_VEIL.has(map.mode) ? 1 : MAP_MODES.opacity);
    ctx.imageSmoothingEnabled = SMOOTH[map.mode];
    const left = Math.round(view.ox + view.x0 * view.ppt);
    const top = Math.round(view.oy + view.y0 * view.ppt);
    const right = Math.round(view.ox + view.x1 * view.ppt);
    const bottom = Math.round(view.oy + view.y1 * view.ppt);
    if (map.mode === 'life' || map.mode === 'sites') {
      const k = 1 / (map.mode === 'life' ? LIFE_MAP.cell : SITE_MAP.cell);
      ctx.drawImage(map.mode === 'life' ? this.life.canvas : this.sites.canvas, view.x0 * k, view.y0 * k, w * k, h * k, left, top, right - left, bottom - top);
      return;
    }
    ctx.drawImage(map.canvas, view.x0, view.y0, w, h, left, top, right - left, bottom - top);
  }
}
