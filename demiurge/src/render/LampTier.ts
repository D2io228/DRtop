import { CHUNK, LAMPS } from '../engine/config';
import type { Foliage } from './Foliage';
import type { World } from '../world/World';
import { LampPainter } from './LampPainter';
import type { Lamps } from './Lamps';
import type { LightBuffer } from './LightBuffer';
import type { FrameView } from './Renderer';

/** Lamplight of one chunk; without pictures where nothing burns. */
interface Plate {
  pools: HTMLCanvasElement | null;
  shine: HTMLCanvasElement | null;
  version: number;
  paintedMs: number;
}
export type LampPicture = 'pools' | 'shine';
/** Plates kept per chunk in view, on large screens. */
const SPARE = 1.3;

/**
 * Lamplight painted chunk by chunk and kept: a town of a thousand lamps costs a few pictures per frame,
 * however many of them burn. Chunks are painted again when somebody lights or puts out a lamp.
 */
export class LampTier {
  /** Chunks painted since the counter was last read. */
  painted = 0;
  private readonly painter: LampPainter;
  private readonly plates = new Map<number, Plate>();
  private readonly spare: HTMLCanvasElement[] = [];
  private readonly side: number;
  /** Chunks in view. */
  private visible = 0;
  private readonly image: ImageData;
  private readonly pixels: Uint32Array;

  constructor(np: number, foliage: Foliage) {
    this.side = CHUNK * np;
    this.painter = new LampPainter(np, foliage);
    this.image = new ImageData(this.side, this.side);
    this.pixels = new Uint32Array(this.image.data.buffer);
  }

  begin(): void {
    for (const plate of this.plates.values()) this.release(plate);
    this.plates.clear();
    this.painter.forget();
  }

  /** Paints what has changed in view, longest waiting first, until the deadline; what is missing until `urgent`. */
  update(world: World, lamps: Lamps, view: FrameView, line: number, deadline: number, urgent: number): void {
    const nowMs = view.time * 1000;
    this.visible = (Math.ceil(view.x1 / CHUNK) - Math.floor(view.x0 / CHUNK)) * (Math.ceil(view.y1 / CHUNK) - Math.floor(view.y0 / CHUNK));
    for (;;) {
      const key = this.choose(world, lamps, view, nowMs);
      if (key < 0) return;
      const former = this.plates.get(key);
      if (performance.now() >= (former ? deadline : urgent)) return;
      this.painter.paint(world, lamps, key % world.chunksX, (key / world.chunksX) | 0, line);
      this.painted++;
      const plate = former ?? { pools: null, shine: null, version: 0, paintedMs: 0 };
      plate.version = lamps.versions[key];
      plate.paintedMs = nowMs;
      plate.pools = this.upload(plate.pools, this.painter.pools, LAMPS.bands, true);
      plate.shine = this.upload(plate.shine, this.painter.shine, LAMPS.haloBands, false);
      this.plates.delete(key);
      this.plates.set(key, plate);
      this.evict();
    }
  }

  private choose(world: World, lamps: Lamps, view: FrameView, nowMs: number): number {
    let best = -1;
    let oldest = Infinity;
    for (let cy = Math.floor(view.y0 / CHUNK); cy * CHUNK < view.y1; cy++) {
      for (let cx = Math.floor(view.x0 / CHUNK); cx * CHUNK < view.x1; cx++) {
        const key = cy * world.chunksX + cx;
        if (lamps.versions[key] === 0) continue;
        const plate = this.plates.get(key);
        if (!plate) return key;
        if (plate.version === lamps.versions[key] || nowMs - plate.paintedMs < LAMPS.againMs || plate.paintedMs >= oldest) continue;
        oldest = plate.paintedMs;
        best = key;
      }
    }
    return best;
  }

  private upload(canvas: HTMLCanvasElement | null, buffer: LightBuffer, bands: number, falling: boolean): HTMLCanvasElement | null {
    if (buffer.isEmpty) {
      if (canvas) this.spare.push(canvas);
      return null;
    }
    buffer.write(this.pixels, bands, falling);
    let target = canvas ?? this.spare.pop();
    if (!target) {
      target = document.createElement('canvas');
      target.width = target.height = this.side;
    }
    target.getContext('2d')?.putImageData(this.image, 0, 0);
    return target;
  }

  /** The map keeps its order of painting: the first plate is the oldest. */
  private evict(): void {
    if (this.plates.size <= Math.max(LAMPS.cache, this.visible * SPARE)) return;
    for (const [key, plate] of this.plates) {
      this.release(plate);
      this.plates.delete(key);
      return;
    }
  }

  private release(plate: Plate): void {
    if (plate.pools) this.spare.push(plate.pools);
    if (plate.shine) this.spare.push(plate.shine);
  }

  draw(ctx: CanvasRenderingContext2D, world: World, view: FrameView, what: LampPicture, alpha: number): void {
    ctx.globalAlpha = alpha;
    for (let cy = Math.floor(view.y0 / CHUNK); cy * CHUNK < view.y1; cy++) {
      const top = Math.round(view.oy + cy * CHUNK * view.ppt);
      const height = Math.round(view.oy + (cy + 1) * CHUNK * view.ppt) - top;
      for (let cx = Math.floor(view.x0 / CHUNK); cx * CHUNK < view.x1; cx++) {
        const image = this.plates.get(cy * world.chunksX + cx)?.[what];
        if (!image) continue;
        const left = Math.round(view.ox + cx * CHUNK * view.ppt);
        ctx.drawImage(image, left, top, Math.round(view.ox + (cx + 1) * CHUNK * view.ppt) - left, height);
      }
    }
    ctx.globalAlpha = 1;
  }
}

/** The same for the view from high above: one pixel per tile, all of it in one picture of the world. */
export class FarLamps {
  private readonly painter: LampPainter;
  private readonly image = new ImageData(CHUNK, CHUNK);
  private readonly pixels = new Uint32Array(this.image.data.buffer);
  private readonly canvases = { pools: document.createElement('canvas'), shine: document.createElement('canvas') };
  /** Version of the lamps by chunk, and the chunk that is looked at next. */
  private seen = new Uint32Array(0);
  private next = 0;
  private bright = 0;

  constructor(foliage: Foliage) {
    this.painter = new LampPainter(1, foliage);
  }

  begin(world: World | null): void {
    this.seen = new Uint32Array(world ? world.chunksX * world.chunksY : 0);
    this.next = this.bright = 0;
    for (const canvas of [this.canvases.pools, this.canvases.shine]) {
      canvas.width = world?.w ?? 1;
      canvas.height = world?.h ?? 1;
    }
  }

  update(world: World, lamps: Lamps, line: number, deadline: number): void {
    const { seen, painter } = this;
    for (let n = 0; n < seen.length; n++) {
      const key = this.next;
      this.next = (key + 1) % seen.length;
      if (seen[key] === lamps.versions[key]) continue;
      seen[key] = lamps.versions[key];
      const cx = key % world.chunksX;
      const cy = (key / world.chunksX) | 0;
      painter.paint(world, lamps, cx, cy, line);
      this.upload('pools', painter.pools, LAMPS.bands * 2, true, cx, cy);
      this.upload('shine', painter.shine, LAMPS.haloBands * 2, false, cx, cy);
      this.bright++;
      if (performance.now() >= deadline) return;
    }
  }

  private upload(what: LampPicture, buffer: LightBuffer, bands: number, falling: boolean, cx: number, cy: number): void {
    buffer.write(this.pixels, bands, falling);
    this.canvases[what].getContext('2d')?.putImageData(this.image, cx * CHUNK, cy * CHUNK);
  }

  draw(ctx: CanvasRenderingContext2D, view: FrameView, what: LampPicture, alpha: number): void {
    const w = view.x1 - view.x0;
    const h = view.y1 - view.y0;
    if (this.bright === 0 || w <= 0 || h <= 0) return;
    ctx.globalAlpha = alpha;
    const left = Math.round(view.ox + view.x0 * view.ppt);
    const top = Math.round(view.oy + view.y0 * view.ppt);
    ctx.drawImage(this.canvases[what], view.x0, view.y0, w, h, left, top, Math.round(view.ox + view.x1 * view.ppt) - left, Math.round(view.oy + view.y1 * view.ppt) - top);
    ctx.globalAlpha = 1;
  }
}
