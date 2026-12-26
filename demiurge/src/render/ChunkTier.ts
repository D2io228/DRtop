import { CHUNK, TIERS } from '../engine/config';
import type { World } from '../world/World';
import { ChunkBaker } from './ChunkBaker';
import type { FrameView } from './Renderer';

interface Chunk {
  readonly key: number;
  canvas: HTMLCanvasElement;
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
export type ChunkFinisher = (world: World, pixels: Uint32Array, side: number, cx: number, cy: number) => void;

/** Chunk canvases of one resolution: baked nearest first, kept in an LRU cache, faded in. */
export class ChunkTier {
  /** Chunks baked since the counter was last read. */
  baked = 0;
  private readonly baker: ChunkBaker;
  private readonly image: ImageData;
  private readonly chunks = new Map<number, Chunk>();
  private readonly spare: HTMLCanvasElement[] = [];
  private job: Job | null = null;
  private frame = 0;
  private visible = 0;

  constructor(
    np: number,
    /** Trees are part of the image (mid tier), so it also ages with them. */
    private readonly finish: ChunkFinisher | null = null,
  ) {
    this.baker = new ChunkBaker(np);
    this.image = new ImageData(this.baker.side, this.baker.side);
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
    this.finish?.(world, baker.pixels, baker.side, job.key % world.chunksX, (job.key / world.chunksX) | 0);
    const canvas = this.upload(baker.pixels);
    const foam: Chunk['foam'] = baker.hasFoam ? [this.upload(baker.foam[0]), this.upload(baker.foam[1])] : [null, null];
    const former = this.chunks.get(job.key);
    this.baked++;
    if (former) {
      if (former.old) this.spare.push(former.old);
      for (const f of former.foam) if (f) this.spare.push(f);
    }
    // Re-inserting keeps the map ordered from least to most recently used.
    this.chunks.delete(job.key);
    this.chunks.set(job.key, {
      key: job.key, canvas, old: former?.canvas ?? null, foam, ground: job.ground, grass: job.grass, trees: job.trees,
      bornMs: nowMs, usedFrame: this.frame,
    });
    this.evict();
  }

  private upload(pixels: Uint32Array): HTMLCanvasElement {
    let canvas = this.spare.pop();
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.width = canvas.height = this.baker.side;
    }
    new Uint32Array(this.image.data.buffer).set(pixels);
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
