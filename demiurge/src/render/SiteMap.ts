import { SITE_MAP, WATER } from '../engine/config';
import { worthOf } from '../civ/Settling';
import type { World } from '../world/World';
import type { Pixel } from './Palette';

/** Milliseconds between two surveys: the land changes slowly. */
const REFRESH_MS = 4000;

/** Where one people would like to live, one pixel per few tiles, a few rows per frame. */
export class SiteMap {
  readonly canvas = document.createElement('canvas');
  ready = false;
  private readonly ctx = this.canvas.getContext('2d') as CanvasRenderingContext2D;
  private image = new ImageData(1, 1);
  private pixels = new Uint32Array(1);
  private row = 0;
  private race = -1;
  private sinceMs = Infinity;

  /** `color` maps 0..1 to a pixel; `claimed` darkens land that has an owner. */
  constructor(private readonly color: (worth: number, claimed: boolean) => Pixel) {}

  begin(world: World | null): void {
    this.open();
    if (!world) return;
    const w = Math.ceil(world.w / SITE_MAP.cell);
    const h = Math.ceil(world.h / SITE_MAP.cell);
    this.canvas.width = w;
    this.canvas.height = h;
    this.image = new ImageData(w, SITE_MAP.rowsPerFrame);
    this.pixels = new Uint32Array(this.image.data.buffer);
  }

  open(): void {
    this.ready = false;
    this.row = 0;
    this.sinceMs = Infinity;
  }

  update(world: World, race: number, dtMs: number): void {
    if (race !== this.race) {
      this.race = race;
      this.row = 0;
      this.sinceMs = Infinity;
    }
    this.sinceMs += dtMs;
    if (this.row === 0 && this.sinceMs < REFRESH_MS) return;
    if (this.row === 0) this.sinceMs = 0;
    const { cell, rowsPerFrame } = SITE_MAP;
    const { width: w, height: h } = this.canvas;
    const rows = Math.min(rowsPerFrame, h - this.row);
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < w; x++) {
        const tx = x * cell + (cell >> 1);
        const ty = (this.row + y) * cell + (cell >> 1);
        const i = ty * world.w + tx;
        this.pixels[y * w + x] = world.water[i] === WATER.ocean || world.water[i] === WATER.lake ? 0 : this.color(worthOf(world, race, tx, ty), world.owner[i] !== 0);
      }
    }
    this.ctx.putImageData(this.image, 0, this.row, 0, 0, w, rows);
    this.row += rows;
    if (this.row < h) return;
    this.row = 0;
    this.ready = true;
  }
}
