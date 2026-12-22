import { CHUNK, NP_NEAR, STAGE, TREE_DRAW } from '../engine/config';
import type { World } from '../world/World';
import type { FrameView } from './Renderer';
import { sprites } from './Sprites';
import { slotOf, spotX, spotY, variantAt } from './TreeSpot';

/** Room for crowns beyond the chunk, above and below their row. */
const SIDE = 14;
const ABOVE = 17;
const ROW = 28;
const WIDTH = CHUNK * NP_NEAR + SIDE * 2;

interface Strips {
  readonly canvas: HTMLCanvasElement;
  version: number;
  trees: number;
  usedFrame: number;
}

/**
 * Forests on large screens hold more trees than can be drawn one by one. Here every tile row of
 * a chunk is one picture, so rows still sort correctly with the creatures walking between them.
 */
export class TreeStrips {
  private readonly chunks = new Map<number, Strips>();
  private readonly spare: HTMLCanvasElement[] = [];
  private frame = 0;

  begin(): void {
    for (const { canvas } of this.chunks.values()) this.spare.push(canvas);
    this.chunks.clear();
  }

  /** Refreshes changed strips within the budget; missing ones first. */
  update(world: World, view: FrameView): void {
    this.frame++;
    const deadline = performance.now() + TREE_DRAW.stripBudgetMs;
    for (let pass = 0; pass < 2; pass++) {
      for (let cy = Math.floor(view.y0 / CHUNK); cy * CHUNK < view.y1 + 3 && cy < world.chunksY; cy++) {
        for (let cx = Math.floor(view.x0 / CHUNK); cx * CHUNK < view.x1 && cx < world.chunksX; cx++) {
          const key = cy * world.chunksX + cx;
          const strips = this.chunks.get(key);
          if (strips) strips.usedFrame = this.frame;
          if (strips ? pass === 0 || strips.version === world.treeVersion[key] : pass === 1) continue;
          this.paint(world, key, cx, cy, strips);
          if (performance.now() >= deadline) return;
        }
      }
    }
    if (this.chunks.size > TREE_DRAW.stripCache) this.evict();
  }

  private paint(world: World, key: number, cx: number, cy: number, former: Strips | undefined): void {
    const strips = former ?? { canvas: this.spare.pop() ?? newCanvas(), version: 0, trees: 0, usedFrame: this.frame };
    const ctx = strips.canvas.getContext('2d');
    if (!ctx) return;
    const { atlas } = sprites();
    ctx.clearRect(0, 0, WIDTH, ROW * CHUNK);
    strips.version = world.treeVersion[key];
    strips.trees = 0;
    for (let ty = 0; ty < CHUNK; ty++) {
      const y = cy * CHUNK + ty;
      if (y >= world.h) break;
      for (let tx = 0; tx < CHUNK; tx++) {
        const x = cx * CHUNK + tx;
        const i = y * world.w + x;
        if (x >= world.w || world.treeStage[i] === STAGE.none) continue;
        const id = sprites().tree(world.treeSpecies[i], slotOf(world, i), variantAt(x, y), 0);
        atlas.stamp(ctx, id, SIDE + tx * NP_NEAR + spotX(x, y), ty * ROW + ABOVE + spotY(x, y));
        strips.trees++;
      }
    }
    this.chunks.set(key, strips);
  }

  /** Draws the trees of one tile row inside one chunk; false when they are not ready yet. */
  drawRow(ctx: CanvasRenderingContext2D, world: World, view: FrameView, cx: number, y: number): boolean {
    const strips = this.chunks.get(((y / CHUNK) | 0) * world.chunksX + cx);
    if (!strips) return false;
    if (strips.trees === 0) return true;
    const s = view.ppt / NP_NEAR;
    const left = Math.round(view.ox + (cx * CHUNK * NP_NEAR - SIDE) * s);
    const top = Math.round(view.oy + (y * NP_NEAR - ABOVE) * s);
    const right = Math.round(view.ox + (cx * CHUNK * NP_NEAR - SIDE + WIDTH) * s);
    const bottom = Math.round(view.oy + (y * NP_NEAR - ABOVE + ROW) * s);
    ctx.drawImage(strips.canvas, 0, (y % CHUNK) * ROW, WIDTH, ROW, left, top, right - left, bottom - top);
    return true;
  }

  private evict(): void {
    for (const [key, strips] of this.chunks) {
      if (strips.usedFrame === this.frame) continue;
      this.spare.push(strips.canvas);
      this.chunks.delete(key);
      if (this.chunks.size <= TREE_DRAW.stripCache) return;
    }
  }
}

function newCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = ROW * CHUNK;
  return canvas;
}
