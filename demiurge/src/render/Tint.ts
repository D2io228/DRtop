import { CHUNK, ICE, SEASON_LOOK, TICKS_PER_YEAR, WATER, YEAR } from '../engine/config';
import { snowOn } from '../sim/Seasons';
import type { World } from '../world/World';
import { CODE_MASK, EDGE_SHADE, FROST, iceSeam, LIES, PAINT, setLook } from './Codes';
import { PATCH_MASK, PATCH_SHIFT, PATCHES, PLATES } from './GroundTextures';

/** Cover that hides every patch of the ground. */
const ALL = 262;
/** Cover from which snow lies on crowns and roofs, and how much later it reaches the last of them. */
const TOP_FROM = 60;
const ICE_FROM = YEAR.ice * ALL;
/** Traces of fire at which no snow stays. */
const SCALDED = 130;
const SKY = LIES.top >> 14;
const DRY = LIES.never >> 14;
const ICY = LIES.ice >> 14;
/** Width of open water between the plates while the ice is thin, and of the seams that are left of it, as distances in PLATES. */
const GAP = 95;
const SEAM = 11;

/** Which code table and which snowline the picture shows. All tiers follow it, a little later or sooner. */
export class SeasonLook {
  /** Goes up with every change; whoever painted with an older one is out of date. */
  version = 1;
  line = 0;
  /** Time of the year, 0..1 from the first day of spring. */
  year = 0;
  private sinceMs = 0;
  private step = -1;

  /** `line` = where the snow begins now. */
  begin(tick: number, line: number): void {
    this.show(tick, line);
  }

  /** Moves on with the year, but never faster than the picture can follow: `settled` = it shows the last look everywhere. */
  update(tick: number, line: number, dtMs: number, settled: boolean): void {
    this.sinceMs += dtMs;
    if (!settled || this.sinceMs < SEASON_LOOK.everyMs || line === this.line) return;
    this.show(tick, line);
  }

  private show(tick: number, line: number): void {
    this.sinceMs = 0;
    this.version++;
    this.line = line;
    this.year = (tick / TICKS_PER_YEAR) % 1;
    const step = Math.floor(this.year * SEASON_LOOK.steps);
    if (step !== this.step) setLook(step);
    this.step = step;
  }
}

/** Snow on a tile as the painters need it: 0..ALL. Feet, plows and wheels keep their ways half free; it melts on burnt and on hot ground. */
export function coverOf(world: World, i: number, line: number): number {
  const burnt = world.scorch[i] + world.ash[i];
  const snow = burnt >= SCALDED ? 0 : snowOn(world, i, line) * ALL * (1 - burnt / SCALDED);
  return snow > 0 && (world.road[i] !== 0 || world.field[i] !== 0) ? snow * YEAR.trodden : snow;
}

/** The same for ice: that of the water, or of the pools on land that freeze with the snow. */
export function sheetOf(world: World, i: number, cover: number): number {
  if (world.water[i] === WATER.none) return cover;
  const { [i]: ice } = world.ice;
  return ice === 0 ? 0 : Math.min(ALL, ICE_FROM + ((ice - ICE.seen) / (ICE.whole - ICE.seen)) * (ALL - ICE_FROM));
}

/** Water under ice stands still: nothing glitters, flows or breaks there. */
export const iced = (world: World, i: number): boolean => world.ice[i] > ICE.seen;

/** Does snow or ice hide a pixel with this code? `patch` and `plate` = what PATCHES and PLATES say about the place. */
export function lies(code: number, cover: number, patch: number, plate: number): boolean {
  const kind = code >>> 14;
  if (kind === 0) return cover > patch;
  if (kind === SKY) return cover > TOP_FROM + (patch >> 1);
  if (kind !== ICY || cover <= ICE_FROM) return false;
  // It closes in plates, and breaks up along their edges.
  const open = 1 - (cover - ICE_FROM) / (ALL - ICE_FROM);
  return plate >= open * GAP && patch > open * open * 200;
}

/** Turns the codes of a chunk into colors, with the snow of the moment. */
export class Tint {
  private readonly side: number;
  /** Cover of the tiles of a chunk and of one row and column around it. */
  private readonly cover = new Float32Array((CHUNK + 2) ** 2);
  private readonly row = new Float32Array(CHUNK + 2);
  /** And the same for ice, which lies elsewhere than snow. */
  private readonly sheet = new Float32Array((CHUNK + 2) ** 2);
  private readonly icy = new Float32Array(CHUNK + 2);
  /** Was the pixel above under snow? */
  private readonly white: Uint8Array;
  /** Patches have the same size on the ground in every tier. */
  private readonly stride: number;

  constructor(private readonly np: number) {
    this.side = CHUNK * np;
    this.white = new Uint8Array(this.side);
    this.stride = 8 / np;
  }

  paint(world: World, codes: Uint16Array, out: Uint32Array, cx: number, cy: number, line: number): void {
    if (!this.gather(world, cx, cy, line)) {
      for (let p = 0; p < codes.length; p++) out[p] = PAINT[codes[p] & CODE_MASK];
      return;
    }
    const { side, np, white, row, icy, stride } = this;
    const left = cx * CHUNK * 8;
    const top = cy * CHUNK * 8;
    this.blend(-0.5 / np);
    for (let x = 0; x < side; x++) white[x] = this.at(x) > PATCHES[(((top - stride) & PATCH_MASK) << PATCH_SHIFT) | ((left + x * stride) & PATCH_MASK)] ? 1 : 0;
    for (let y = 0, p = 0; y < side; y++) {
      this.blend((y + 0.5) / np);
      const patches = ((top + y * stride) & PATCH_MASK) << PATCH_SHIFT;
      for (let tile = 0, x = 0; x < side; tile++) {
        // Between the middles of two tiles the cover changes evenly.
        const from = row[tile];
        const slope = (row[tile + 1] - from) / np;
        const end = Math.min(side, tile * np + (np >> 1));
        const thin = icy[tile];
        const thicker = (icy[tile + 1] - thin) / np;
        let cover = from + (x - (tile * np - (np >> 1)) + 0.5) * slope;
        let ice = thin + (x - (tile * np - (np >> 1)) + 0.5) * thicker;
        for (; x < end; x++, p++, cover += slope, ice += thicker) {
          const code = codes[p];
          const kind = code >>> 14;
          const k = code & CODE_MASK;
          if (kind === DRY) {
            out[p] = PAINT[k];
            white[x] = 0;
            continue;
          }
          const place = patches | ((left + x * stride) & PATCH_MASK);
          if (lies(code, kind === ICY ? ice : cover, PATCHES[place], PLATES[place])) {
            out[p] = kind === ICY && PLATES[place] < SEAM ? iceSeam(k) : FROST[k];
            white[x] = kind === 0 ? 1 : 0;
          } else {
            // The edge of the snow is thick enough to throw a little shadow.
            out[p] = PAINT[white[x] !== 0 && kind === 0 && k < EDGE_SHADE ? k + EDGE_SHADE : k];
            white[x] = 0;
          }
        }
      }
    }
  }

  /** False when there is neither snow nor ice. */
  private gather(world: World, cx: number, cy: number, line: number): boolean {
    const { cover, sheet } = this;
    let any = false;
    for (let ty = -1, k = 0; ty <= CHUNK; ty++) {
      const y = Math.max(0, Math.min(world.h - 1, cy * CHUNK + ty));
      for (let tx = -1; tx <= CHUNK; tx++, k++) {
        const x = Math.max(0, Math.min(world.w - 1, cx * CHUNK + tx));
        const i = y * world.w + x;
        const c = coverOf(world, i, line);
        cover[k] = c;
        sheet[k] = sheetOf(world, i, c);
        if (c > 0 || sheet[k] > 0) any = true;
      }
    }
    return any;
  }

  /** Cover along a line at `y` tiles below the top of the chunk, at the middles of the tiles. */
  private blend(y: number): void {
    const { cover, row, sheet, icy } = this;
    const wide = CHUNK + 2;
    const from = Math.floor(y + 0.5);
    const share = y + 0.5 - from;
    const a = Math.max(0, from) * wide;
    const b = Math.min(CHUNK + 1, from + 1) * wide;
    for (let x = 0; x < wide; x++) {
      row[x] = cover[a + x] * (1 - share) + cover[b + x] * share;
      icy[x] = sheet[a + x] * (1 - share) + sheet[b + x] * share;
    }
  }

  private at(x: number): number {
    const t = (x + 0.5) / this.np + 0.5;
    const tile = Math.floor(t);
    return this.row[tile] + (this.row[tile + 1] - this.row[tile]) * (t - tile);
  }
}
