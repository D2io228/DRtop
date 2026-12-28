import { BIOMES, INK, PLOT, ROCK, ROCKS, SEA, SECTION, STAGE, WATER } from '../engine/config';
import { hash01 } from '../engine/Rng';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import { SEAM } from '../planet/Plates';
import { MOOD_OF_FIRE } from '../sim/Volcanoes';
import { toMeters, type World } from '../world/World';
import type { Camera } from './Camera';
import { hexToPixel, mixHex, ramp, type Pixel } from './Palette';

/** What a pixel of the cut is. */
const KIND = { sky: 0, sea: 1, fresh: 2, ice: 3, snow: 4, soil: 5, rock: 6, wet: 7, deep: 8, floor: 9, seam: 10, magma: 11, mantle: 12, trees: 13, house: 14 } as const;

/** Beds below the rock at the surface, from young to old. */
const BEDS = [ROCK.sandstone, ROCK.limestone, ROCK.slate, ROCK.sandstone, ROCK.slate, ROCK.limestone] as const;
const LAYERS = ROCKS.map((r) => ramp(r.key === 'slate' ? 'slate' : r.ramp).pixels);
const GROUND = BIOMES.map((b) => ramp(b.ramp).pixels);
const SKY = ramp('night').pixels;
const DEEP = ramp('deepOcean').pixels;
const SHALLOW = ramp('shallow').pixels;
const ICE = ramp('glacier').pixels;
const SOIL = ramp('soil').pixels;
const LAVA = ramp('lava').pixels;
/** From the crust down: hotter and hotter. */
const MANTLE = [mixHex(ramp('lava').hex[0], INK, 0.55), mixHex(ramp('lava').hex[0], INK, 0.3), ramp('lava').hex[0], ramp('lava').hex[1], ramp('lava').hex[2]].map((hex) => hexToPixel(hex));
const LEAF = ramp('oakLeaf').pixels;
const ROOF = ramp('roofRed').pixels;
const GOLD = ramp('gold').pixels;
const { high: HIGH, sea: SEA_ROW, crust: CRUST, bed: BED, meters: METERS } = SECTION;
/** Ordered 4 × 4 pattern, for even steps between two colors. */
const BAYER = Float32Array.from([0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5], (v) => (v + 0.5) / 16);

const rowOf = (h: number): number =>
  h >= SEA ? SEA_ROW - ((h - SEA) / (1 - SEA)) ** SECTION.lift * SECTION.up : SEA_ROW + ((SEA - h) / SEA) * SECTION.down;

/** Smooth noise along one line, 0..1. */
function waves(x: number, salt: number): number {
  const k = Math.floor(x);
  const f = x - k;
  const u = f * f * (3 - 2 * f);
  return hash01(k, salt, 77) * (1 - u) + hash01(k + 1, salt, 77) * u;
}

/**
 * The world cut open along the middle of the view, from west to east: air, sea and ice, soil, beds of rock with the
 * water in them, the crust with its seams, chambers of magma below the volcanoes, and the mantle. It is a picture,
 * not to scale: high and deep are drawn closer together the farther down one looks.
 */
export class CrossSection {
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private image = new ImageData(1, HIGH);
  private pixels = new Uint32Array(HIGH);
  private kinds = new Uint8Array(HIGH);
  private about = new Uint8Array(HIGH);
  /** Per column: row of the ground, and row of the lower side of the crust. */
  private ground = new Float32Array(1);
  private foot = new Float32Array(1);
  private wide = 1;
  private sim: Sim | null = null;
  private camera: Camera | null = null;
  private x0 = 0;
  private span = 1;
  private row = 0;
  private sinceMs = Infinity;
  private flow = 0;
  private drawnX = NaN;
  private drawnY = NaN;

  attach(canvas: HTMLCanvasElement | null): void {
    this.canvas = canvas;
    this.ctx = canvas?.getContext('2d') ?? null;
    this.sinceMs = Infinity;
  }

  draw(sim: Sim | null, camera: Camera, dtMs: number, still: boolean): void {
    const { canvas, ctx } = this;
    this.sim = sim;
    this.camera = camera;
    if (!canvas || !ctx || !sim) return;
    this.sinceMs += dtMs;
    if (!still) this.flow += (dtMs / 1000) * SECTION.flow;
    const { world } = sim;
    const span = Math.min(world.w, Math.max(SECTION.least, camera.tilesWide()));
    const x0 = Math.min(world.w - span, Math.max(0, camera.x - span / 2));
    const y = Math.min(world.h - 1, Math.max(0, camera.y));
    const moved = x0 !== this.drawnX || y !== this.drawnY || span !== this.span;
    if (this.sinceMs < (moved ? SECTION.movingMs : SECTION.restMs)) return;
    this.sinceMs = 0;
    this.fit(canvas);
    this.x0 = this.drawnX = x0;
    this.drawnY = y;
    this.span = span;
    this.row = Math.floor(y);
    this.measure(world);
    this.paint(sim);
    this.sink(sim);
    this.seams(sim);
    this.chambers(sim);
    ctx.putImageData(this.image, 0, 0);
  }

  /** Column of the world at a share of the width. */
  xAt(u: number): number {
    return this.x0 + Math.min(0.999, Math.max(0, u)) * this.span;
  }

  /** Where that column stands on the screen, in CSS pixels. */
  screenX(u: number): number {
    return this.camera?.screenX(this.xAt(u)) ?? 0;
  }

  get y(): number {
    return this.row + 0.5;
  }

  /** What there is at a place of the picture, u and v from 0 to 1. */
  describe(u: number, v: number): string {
    const { sim, wide } = this;
    if (!sim) return '';
    const { world } = sim;
    const c = Math.min(wide - 1, Math.max(0, Math.floor(u * wide)));
    const r = Math.min(HIGH - 1, Math.max(0, Math.floor(v * HIGH)));
    const about = this.about[r * wide + c];
    const i = world.at(this.xAt(u), this.row);
    const depth = Math.round((METERS.scale * Math.max(1, r - this.ground[c]) ** METERS.power) / 10) * 10;
    const n = depth.toLocaleString('en');
    switch (this.kinds[r * wide + c]) {
      case KIND.sky:
        return t('section.sky', { height: Math.max(0, Math.round(toMeters(this.heightOf(r)) / 10) * 10).toLocaleString('en') });
      case KIND.sea:
        return t('section.sea', { depth: Math.max(1, -Math.round(toMeters(world.height[i]))).toLocaleString('en') });
      case KIND.fresh:
        return t('section.lake');
      case KIND.ice:
        return t('section.ice');
      case KIND.snow:
        return t('section.snow');
      case KIND.trees:
        return t('section.trees');
      case KIND.house:
        return t('section.house');
      case KIND.soil:
        return t('section.soil');
      case KIND.rock:
        return t('section.rock', { rock: t(`rock.${ROCKS[about].key}`), depth: n });
      case KIND.wet:
        return t('section.wet', { rock: t(`rock.${ROCKS[about].key}`), depth: n });
      case KIND.deep:
        return t('section.deep');
      case KIND.floor:
        return t('section.basalt');
      case KIND.seam:
        return t('section.seam', { value: about });
      case KIND.magma: {
        const volcano = sim.volcanoes.list[about - 1];
        return volcano ? t('section.magma.of', { name: volcano.name }) : t('section.magma');
      }
      default:
        return t('section.mantle');
    }
  }

  private heightOf(row: number): number {
    return row >= SEA_ROW ? SEA : SEA + Math.min(1, (SEA_ROW - row) / SECTION.up) ** (1 / SECTION.lift) * (1 - SEA);
  }

  private fit(canvas: HTMLCanvasElement): void {
    const wide = Math.max(1, Math.round(canvas.clientWidth / SECTION.pixel));
    if (wide === this.wide && canvas.width === wide) return;
    this.wide = canvas.width = wide;
    canvas.height = HIGH;
    this.image = new ImageData(wide, HIGH);
    this.pixels = new Uint32Array(this.image.data.buffer);
    this.kinds = new Uint8Array(wide * HIGH);
    this.about = new Uint8Array(wide * HIGH);
    this.ground = new Float32Array(wide);
    this.foot = new Float32Array(wide);
  }

  /** Heights along the cut. The crust swims: below high land it is thick, below deep sea thin. */
  private measure({ w, height }: World): void {
    const { wide, ground, foot, row, x0, span } = this;
    const from = row * w;
    for (let c = 0; c < wide; c++) {
      const x = Math.max(0, Math.min(w - 1.001, x0 + ((c + 0.5) * span) / wide - 0.5));
      const k = x | 0;
      ground[c] = Math.round(rowOf(height[from + k] * (1 - x + k) + height[from + k + 1] * (x - k)));
      let sum = 0;
      for (let n = -3; n <= 3; n++) sum += height[from + Math.max(0, Math.min(w - 1, k + Math.round((n * SECTION.even) / 3)))];
      const mean = sum / 7;
      const base = mean < SEA ? CRUST[0] + (CRUST[1] - CRUST[0]) * (mean / SEA) ** 3 : CRUST[1] + (CRUST[2] - CRUST[1]) * Math.min(1, ((mean - SEA) / (1 - SEA)) * 1.4);
      foot[c] = Math.min(HIGH - 14, (mean < SEA ? rowOf(mean) : SEA_ROW) + base);
    }
  }

  private paint(sim: Sim): void {
    const { wide, ground, foot, pixels, kinds, about, row, span, flow } = this;
    const { world, planet: { crust, aquifers } } = sim;
    const { map } = crust;
    for (let c = 0; c < wide; c++) {
      const x = this.x0 + ((c + 0.5) * span) / wide;
      const i = row * world.w + (x | 0);
      const { [i]: water } = world.water;
      const { [c]: top } = ground;
      const level = water === WATER.ocean ? SEA_ROW : water === WATER.none ? top : Math.min(top - 1, Math.round(rowOf(world.level[i])));
      const cell = crust.cellAt(x, row);
      const floor = map.plates[map.plate[cell]].oceanic;
      const pressed = near(map.seam, map.wide, cell) ? SECTION.fold[1] : SECTION.fold[0];
      const bend = (waves(x / SECTION.wave, 3) - 0.5) * pressed * 2 + (waves(x / 7, 5) - 0.5) * 2;
      const thick = floor ? 3 : SECTION.top[0] + waves(x / 33, 9) * SECTION.top[1];
      const wetFrom = top + SECTION.soil + thick * (1 - aquifers.smoothAt(x, row));
      // Old beds lie thick on land and thin out below the sea.
      const beds = floor ? 0 : Math.max(0, Math.min(SECTION.beds, (foot[c] - top - 12) * 0.9));
      const rock = crust.rockAt(world, i);
      const ice = water !== WATER.none ? (world.ice[i] > 0 ? 1 : 0) : world.glacier[i] > 0 ? 1 + Math.round(world.glacier[i] / 64) : 0;
      const tall = water !== WATER.none ? 0 : world.building[i] !== 0 ? 3 : world.treeStage[i] >= STAGE.sapling && world.treeStage[i] <= STAGE.old && hash01(x | 0, row, 3) < 0.7 ? 3 : 0;
      const tileWide = wide / span;
      const inner = (x - Math.floor(x)) * tileWide;
      const stands = tall > 0 && inner < Math.max(1, tileWide - 1);
      for (let r = 0; r < HIGH; r++) {
        const p = r * wide + c;
        const grain = BAYER[((r & 3) << 2) | (c & 3)];
        let kind: number;
        let what = 0;
        let pixel: Pixel;
        if (r < top) {
          if (r >= level) {
            kind = water === WATER.ocean ? KIND.sea : KIND.fresh;
            const deep = (r - level) / SECTION.down;
            pixel = r === level ? SHALLOW[3] : water !== WATER.ocean ? SHALLOW[2] : grain < deep * 1.5 ? DEEP[grain < deep * 1.5 - 1 ? 1 : 2] : SHALLOW[1];
            if (ice > 0 && r <= level) [kind, pixel] = [KIND.ice, ICE[4]];
          } else if (water === WATER.none && r >= top - ice) [kind, pixel] = [KIND.snow, ICE[r === top - ice ? 4 : 3]];
          else {
            const thing = stands && r >= top - tall;
            const house = world.building[i] !== 0;
            kind = !thing ? KIND.sky : house ? KIND.house : KIND.trees;
            pixel = thing ? (house ? ROOF : LEAF)[r === top - tall ? 4 : 3] : SKY[grain < r / SEA_ROW ? 3 : 2];
          }
        } else if (r >= foot[c]) {
          kind = KIND.mantle;
          const hot = 0.5 + 0.5 * Math.sin(x * 0.055 + flow * 6.3 + 1.7 * Math.sin(r * 0.09 - flow * 3)) * Math.sin(r * 0.13 + 1.3 * Math.sin(x * 0.04 - flow * 4));
          const v = 0.35 + ((r - foot[c]) / (HIGH - foot[c])) * 1.1 + hot * 1.5;
          pixel = MANTLE[Math.min(4, Math.floor(v + grain - 0.5))];
        } else {
          const under = r - top;
          if (under < SECTION.soil && water === WATER.none && rock !== ROCK.basalt) {
            kind = KIND.soil;
            pixel = under === 0 ? GROUND[world.biome[i]][2] : SOIL[1];
          } else if (under < SECTION.soil + thick + beds) {
            what = rock;
            let old = -1;
            if (under >= SECTION.soil + thick) {
              // Older beds were folded before the land above them was worn to its shape.
              old = Math.floor((r + bend) / BED);
              what = BEDS[((old % BEDS.length) + BEDS.length) % BEDS.length];
            }
            const edge = old >= 0 ? Math.floor((r + 1 + bend) / BED) !== old : under >= SECTION.soil + thick - 1;
            const soaked = old < 0 && r >= wetFrom;
            kind = soaked ? KIND.wet : KIND.rock;
            pixel = soaked && grain < 0.55 ? SHALLOW[1] : LAYERS[what][edge ? 1 : grain < 0.3 ? 3 : 2];
          } else {
            kind = floor ? KIND.floor : KIND.deep;
            pixel = LAYERS[floor ? ROCK.basalt : ROCK.granite][hash01(Math.floor(x * 1.3), r, 11) < 0.2 ? 2 : 1];
            // The lowest of the crust is hot already.
            if (foot[c] - r < 4 && grain < (4 - foot[c] + r) / 5) pixel = LAVA[1];
          }
        }
        pixels[p] = pixel;
        kinds[p] = kind;
        about[p] = what;
      }
    }
  }

  private put(c: number, r: number, pixel: Pixel, kind: number, about: number): void {
    if (c < 0 || c >= this.wide || r < 0 || r >= HIGH) return;
    const p = r * this.wide + c;
    this.pixels[p] = pixel;
    this.kinds[p] = kind;
    this.about[p] = about;
  }

  /** Floor of the ocean goes down below its neighbor where the two press together. */
  private sink({ planet: { crust: { map } } }: Sim): void {
    this.eachSeam(map.seam, map.wide, (c, cell) => {
      if (map.seam[cell] !== SEAM.fold) return;
      const west = map.plates[map.plate[Math.max(0, cell - 2)]].oceanic;
      const east = map.plates[map.plate[Math.min(map.plate.length - 1, cell + 2)]].oceanic;
      if (!west && !east) return;
      const way = west ? 1 : -1;
      const from = Math.min(this.foot[c], this.ground[c] + CRUST[0]);
      for (let r = Math.floor(from); r < HIGH; r++) {
        const at = c + Math.round(way * (r - from) * SECTION.slab[0]);
        for (let n = 0; n < SECTION.slab[1]; n++) this.put(at - way * n, r, LAYERS[ROCK.basalt][n === 0 ? 2 : 1], KIND.floor, 0);
      }
    });
  }

  private seams({ planet: { crust: { map, tension } } }: Sim): void {
    this.eachSeam(map.seam, map.wide, (c, cell) => {
      const { [c]: foot } = this.foot;
      const top = this.ground[c] + 1;
      if (map.seam[cell] === SEAM.rift) {
        for (let r = Math.floor(top) + 3; r < foot; r++) {
          const half = 1 + ((r - top) / (foot - top)) * 5;
          for (let n = -Math.floor(half); n <= half; n++) this.put(c + n, r, LAVA[Math.abs(n) >= half - 1 ? 2 : 3], KIND.magma, 0);
        }
      }
      const tight = Math.min(1, tension[cell]);
      let at = c;
      for (let r = Math.floor(top); r < foot; r++) {
        const turn = hash01(cell, r, 19);
        at += turn < 0.2 ? -1 : turn > 0.8 ? 1 : 0;
        this.put(at, r, tight > 0.6 ? GOLD[4] : tight > 0.3 ? LAVA[3] : LAVA[2], KIND.seam, Math.round(tight * 100));
      }
    });
  }

  /** Calls once for each run of seam cells along the cut, with the column of its middle. */
  private eachSeam(seam: Uint8Array, across: number, tell: (column: number, cell: number) => void): void {
    const line = ((this.row / PLOT) | 0) * across;
    let start = -1;
    for (let k = 0; k <= across; k++) {
      const on = k < across && seam[line + k] !== SEAM.none;
      if (on && start < 0) start = k;
      else if (!on && start >= 0) {
        const middle = (start + k) / 2;
        const c = Math.round(((middle * PLOT - this.x0) / this.span) * this.wide);
        if (c >= 0 && c < this.wide) tell(c, line + (middle | 0));
        start = -1;
      }
    }
  }

  private chambers({ volcanoes }: Sim): void {
    const { deep, wide, high } = SECTION.chamber;
    for (let k = 0; k < volcanoes.list.length; k++) {
      const v = volcanoes.list[k];
      const off = Math.abs(v.y - this.y) / (v.radius * 1.2);
      const c = Math.round(((v.x - this.x0) / this.span) * this.wide);
      if (off >= 1 || c < 0 || c >= this.wide) continue;
      const near = Math.sqrt(1 - off * off);
      const rx = Math.max(2, (wide[0] + v.size * wide[1]) * near);
      const ry = Math.max(1, (high[0] + v.size * high[1]) * near);
      const { [c]: top } = this.ground;
      const middle = Math.round(top + deep);
      const awake = v.mood !== MOOD_OF_FIRE.asleep;
      const open = v.mood === MOOD_OF_FIRE.erupting || v.mood === MOOD_OF_FIRE.rising;
      for (let r = -Math.ceil(ry); r <= ry; r++) {
        const half = rx * Math.sqrt(Math.max(0, 1 - (r / ry) ** 2));
        for (let n = -Math.floor(half); n <= half; n++) this.put(c + n, middle + r, LAVA[(awake ? 3 : 1) + (Math.abs(n) < half - 2 && Math.abs(r) < ry - 1 ? 1 : 0)], KIND.magma, k + 1);
      }
      // The way up is open while it is awake; below, a thread feeds it from the mantle.
      const reach = open ? top : v.mood === MOOD_OF_FIRE.stirring ? top + deep * 0.4 : top + deep * 0.7;
      for (let r = middle; r >= reach; r--) for (let n = 0; n < 2; n++) this.put(c + n, r, LAVA[open ? 4 : awake ? 3 : 1], KIND.magma, k + 1);
      for (let r = middle; r < this.foot[c]; r++) this.put(c + (hash01(k, r >> 1, 5) < 0.5 ? 0 : 1), r, LAVA[awake ? 3 : 2], KIND.magma, k + 1);
    }
  }
}

/** Whether a seam where plates press together runs through this cell or beside it. */
function near(seam: Uint8Array, wide: number, c: number): boolean {
  for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) if (seam[c + y * wide + x] === SEAM.fold) return true;
  return false;
}
