import { CHUNK, TIERS } from '../engine/config';
import type { World } from '../world/World';
import { ChunkBaker } from './ChunkBaker';
import { isTimeless } from './Codes';
import type { FrameView } from './Renderer';
import { type SeasonLook, Tint } from './Tint';

interface Chunk {
  readonly key: number;
  readonly canvas: HTMLCanvasElement;
  readonly codes: Uint16Array;
  /** Version of the season's look it was colored with; Infinity = open sea, the same all year. */
  look: number;
  /** The previous image while the new one fades in. */
  old: HTMLCanvasElement | null;
  foam: [HTMLCanvasElement | null, HTMLCanvasElement | null];
  ground: number;
  grass: number;
  trees: number;
  /** Time (ms) the current image appeared; negative = shown at once. */
  bornMs: number;
  usedFrame: number;
}

interface Job {
  key: number;
  /** There is no picture of it at all yet. */
  hole: boolean;
  ground: number;
  grass: number;
  trees: number;
  work: Generator<void>;
}

/** Draws trees into a freshly baked chunk. */
export type ChunkFinisher = (world: World, codes: Uint16Array, side: number, cx: number, cy: number) => void;

/** Chunk canvases of one resolution: baked nearest first, kept in an LRU cache, faded in. */
export class ChunkTier {
  /** Chunks baked since the counter was last read. */
  baked = 0;
  private readonly baker: ChunkBaker;
  private readonly tint: Tint;
  private readonly image: ImageData;
  private readonly pixels: Uint32Array;
  private readonly chunks = new Map<number, Chunk>();
  private readonly spare: HTMLCanvasElement[] = [];
  private readonly spareCodes: Uint16Array[] = [];
  private job: Job | null = null;
  private frame = 0;
  private visible = 0;

  constructor(
    np: number,
    private readonly look: SeasonLook,
    /** Trees are part of the image (mid tier), so it also ages with them. */
    private readonly finish: ChunkFinisher | null = null,
  ) {
    this.baker = new ChunkBaker(np);
    this.tint = new Tint(np);
    this.image = new ImageData(this.baker.side, this.baker.side);
    this.pixels = new Uint32Array(this.image.data.buffer);
  }

  get size(): number {
    return this.chunks.size;
  }

  begin(): void {
    for (const chunk of this.chunks.values()) this.release(chunk);
    this.chunks.clear();
    this.job = null;
  }

  /** Works on missing chunks in the rectangle of tiles until the deadline, and on outdated ones until `calm`. */
  bake(world: World, x0: number, y0: number, x1: number, y1: number, nowMs: number, deadline: number, calm = deadline): boolean {
    this.frame++;
    let hole = false;
    do {
      this.job ??= this.choose(world, x0, y0, x1, y1, nowMs);
      const { job } = this;
      if (!job) return true;
      ({ hole } = job);
      if (job.work.next().done) {
        this.job = null;
        this.store(world, job, nowMs);
      }
    } while (performance.now() < (hole ? deadline : calm));
    return false;
  }

  private choose(world: World, x0: number, y0: number, x1: number, y1: number, nowMs: number): Job | null {
    const cx0 = Math.max(0, Math.floor(x0 / CHUNK));
    const cy0 = Math.max(0, Math.floor(y0 / CHUNK));
    const cx1 = Math.min(world.chunksX - 1, Math.floor((x1 - 0.01) / CHUNK));
    const cy1 = Math.min(world.chunksY - 1, Math.floor((y1 - 0.01) / CHUNK));
    this.visible = Math.max(0, (cx1 - cx0 + 1) * (cy1 - cy0 + 1));
    const midX = (x0 + x1) / 2 / CHUNK - 0.5;
    const midY = (y0 + y1) / 2 / CHUNK - 0.5;
    let best = -1;
    let bestCost = Infinity;
    for (let cy = cy0; cy <= cy1; cy++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        const key = cy * world.chunksX + cx;
        const chunk = this.chunks.get(key);
        if (chunk && this.isFresh(world, chunk, nowMs)) continue;
        // Holes first, then outdated ones; the nearest of each.
        const cost = (cx - midX) ** 2 + (cy - midY) ** 2 + (chunk ? 10000 : 0);
        if (cost >= bestCost) continue;
        bestCost = cost;
        best = key;
      }
    }
    if (best < 0) return null;
    const work = this.baker.bake(world, best % world.chunksX, (best / world.chunksX) | 0);
    return { key: best, hole: !this.chunks.has(best), ground: world.groundVersion[best], grass: world.grassVersion[best], trees: world.treeVersion[best], work };
  }

  private isFresh(world: World, chunk: Chunk, nowMs: number): boolean {
    if (chunk.ground !== world.groundVersion[chunk.key]) return false;
    const age = nowMs - chunk.bornMs;
    if (age > TIERS.grassDelayMs && chunk.grass !== world.grassVersion[chunk.key]) return false;
    return !this.finish || chunk.trees === world.treeVersion[chunk.key] || age < TIERS.treeDelayMs;
  }

  private store(world: World, job: Job, nowMs: number): void {
    const { baker } = this;
    const cx = job.key % world.chunksX;
    const cy = (job.key / world.chunksX) | 0;
    this.finish?.(world, baker.codes, baker.side, cx, cy);
    const former = this.chunks.get(job.key);
    const codes = former?.codes ?? this.spareCodes.pop() ?? new Uint16Array(baker.codes.length);
    codes.set(baker.codes);
    this.tint.paint(world, codes, this.pixels, cx, cy, this.look.line);
    const canvas = this.upload();
    const foam: Chunk['foam'] = baker.hasFoam ? [this.upload(baker.foam[0]), this.upload(baker.foam[1])] : [null, null];
    this.baked++;
    if (former) {
      if (former.old) this.spare.push(former.old);
      for (const f of former.foam) if (f) this.spare.push(f);
    }
    // Re-inserting keeps the map ordered from least to most recently used.
    this.chunks.delete(job.key);
    this.chunks.set(job.key, {
      key: job.key, canvas, codes, look: codes.every(isTimeless) ? Infinity : this.look.version, old: former?.canvas ?? null, foam, ground: job.ground, grass: job.grass, trees: job.trees,
      bornMs: nowMs, usedFrame: this.frame,
    });
    this.evict();
  }

  /** Colors visible chunks anew when the season has moved on. True when all of them show its latest look. */
  recolor(world: World, view: FrameView, deadline: number, urgent: number): boolean {
    let settled = true;
    for (let cy = Math.floor(view.y0 / CHUNK); cy * CHUNK < view.y1; cy++) {
      for (let cx = Math.floor(view.x0 / CHUNK); cx * CHUNK < view.x1; cx++) {
        const chunk = this.chunks.get(cy * world.chunksX + cx);
        if (!chunk || chunk.look >= this.look.version) continue;
        // What has just come into view may be many weeks behind its neighbors.
        if (performance.now() >= (chunk.look < this.look.version - 1 ? urgent : deadline)) {
          settled = false;
          continue;
        }
        this.tint.paint(world, chunk.codes, this.pixels, cx, cy, this.look.line);
        chunk.canvas.getContext('2d')?.putImageData(this.image, 0, 0);
        chunk.look = this.look.version;
      }
    }
    return settled;
  }

  /** Puts pixels on a canvas of their own; without an argument those that were tinted last. */
  private upload(pixels?: Uint32Array): HTMLCanvasElement {
    let canvas = this.spare.pop();
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.width = canvas.height = this.baker.side;
    }
    if (pixels) this.pixels.set(pixels);
    canvas.getContext('2d')?.putImageData(this.image, 0, 0);
    return canvas;
  }

  private evict(): void {
    const capacity = Math.max(TIERS.cache, Math.ceil(this.visible * TIERS.cacheFactor));
    while (this.chunks.size > capacity) {
      let oldest: Chunk | null = null;
      for (const chunk of this.chunks.values()) if (!oldest || chunk.usedFrame < oldest.usedFrame) oldest = chunk;
      if (!oldest) return;
      this.release(oldest);
      this.chunks.delete(oldest.key);
    }
  }

  private release(chunk: Chunk): void {
    this.spare.push(chunk.canvas);
    this.spareCodes.push(chunk.codes);
    if (chunk.old) this.spare.push(chunk.old);
    for (const f of chunk.foam) if (f) this.spare.push(f);
  }

  /** True when the tier hides everything below it. */
  covers(world: World, view: FrameView, nowMs: number): boolean {
    for (let cy = Math.floor(view.y0 / CHUNK); cy * CHUNK < view.y1; cy++) {
      for (let cx = Math.floor(view.x0 / CHUNK); cx * CHUNK < view.x1; cx++) {
        const chunk = this.chunks.get(cy * world.chunksX + cx);
        if (!chunk || (!chunk.old && nowMs - chunk.bornMs < TIERS.crossfadeMs)) return false;
      }
    }
    return true;
  }

  draw(ctx: CanvasRenderingContext2D, world: World, view: FrameView, alpha: number, nowMs: number): void {
    for (let cy = Math.floor(view.y0 / CHUNK); cy * CHUNK < view.y1; cy++) {
      // Neighbors share the rounded edge, so no seam can open at any zoom.
      const top = Math.round(view.oy + cy * CHUNK * view.ppt);
      const height = Math.round(view.oy + (cy + 1) * CHUNK * view.ppt) - top;
      for (let cx = Math.floor(view.x0 / CHUNK); cx * CHUNK < view.x1; cx++) {
        const chunk = this.chunks.get(cy * world.chunksX + cx);
        if (!chunk) continue;
        chunk.usedFrame = this.frame;
        const left = Math.round(view.ox + cx * CHUNK * view.ppt);
        const width = Math.round(view.ox + (cx + 1) * CHUNK * view.ppt) - left;
        const fade = view.reduceMotion ? 1 : Math.min(1, (nowMs - chunk.bornMs) / TIERS.crossfadeMs);
        if (chunk.old) {
          if (fade < 1) {
            ctx.globalAlpha = alpha;
            ctx.drawImage(chunk.old, left, top, width, height);
          } else {
            this.spare.push(chunk.old);
            chunk.old = null;
          }
        }
        ctx.globalAlpha = alpha * fade;
        ctx.drawImage(chunk.canvas, left, top, width, height);
      }
    }
    ctx.globalAlpha = 1;
  }

  drawFoam(ctx: CanvasRenderingContext2D, world: World, view: FrameView, set: 0 | 1, alpha: number): void {
    ctx.globalAlpha = alpha;
    for (let cy = Math.floor(view.y0 / CHUNK); cy * CHUNK < view.y1; cy++) {
      const top = Math.round(view.oy + cy * CHUNK * view.ppt);
      const height = Math.round(view.oy + (cy + 1) * CHUNK * view.ppt) - top;
      for (let cx = Math.floor(view.x0 / CHUNK); cx * CHUNK < view.x1; cx++) {
        const image = this.chunks.get(cy * world.chunksX + cx)?.foam[set];
        if (!image) continue;
        const left = Math.round(view.ox + cx * CHUNK * view.ppt);
        ctx.drawImage(image, left, top, Math.round(view.ox + (cx + 1) * CHUNK * view.ppt) - left, height);
      }
    }
    ctx.globalAlpha = 1;
  }
}
