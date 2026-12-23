import { INK, HIGHLIGHT, MINIMAP } from '../engine/config';
import type { World } from '../world/World';
import type { Camera } from './Camera';
import type { FarTerrain } from './FarTerrain';

/** Draws the whole world and the current view into a canvas that belongs to the interface. */
export class Minimap {
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private readonly base = document.createElement('canvas');
  private readonly baseCtx = this.base.getContext('2d') as CanvasRenderingContext2D;
  private version = -1;
  private sinceMs = Infinity;
  /** Last drawn view, to skip frames in which nothing moved. */
  private readonly drawn = new Float64Array(4);

  constructor(private readonly far: FarTerrain) {}

  attach(canvas: HTMLCanvasElement | null): void {
    this.canvas = canvas;
    this.ctx = canvas?.getContext('2d') ?? null;
    this.reset();
  }

  reset(): void {
    this.version = -1;
    this.sinceMs = Infinity;
    this.drawn.fill(NaN);
  }

  draw(world: World | null, camera: Camera, dtMs: number): void {
    const { canvas, ctx, far, base, baseCtx, drawn } = this;
    if (!canvas || !ctx || !world) return;
    const side = Math.round(MINIMAP.size * Math.min(4, (window.devicePixelRatio || 1) * (canvas.currentCSSZoom ?? 1)));
    if (canvas.width !== side) {
      canvas.width = canvas.height = side;
      base.width = base.height = side;
      this.reset();
    }
    this.sinceMs += dtMs;
    let dirty = false;
    if (this.version !== far.version && this.sinceMs >= MINIMAP.refreshMs) {
      this.version = far.version;
      this.sinceMs = 0;
      baseCtx.imageSmoothingEnabled = side < world.w;
      baseCtx.imageSmoothingQuality = 'high';
      baseCtx.drawImage(far.canvas, 0, 0, side, side);
      dirty = true;
    }
    const k = side / world.w;
    const w = camera.tilesWide() * k;
    const h = camera.tilesHigh() * k;
    const x = camera.x * k - w / 2;
    const y = camera.y * k - h / 2;
    if (!dirty && drawn[0] === x && drawn[1] === y && drawn[2] === w && drawn[3] === h) return;
    drawn[0] = x;
    drawn[1] = y;
    drawn[2] = w;
    drawn[3] = h;
    ctx.drawImage(base, 0, 0);
    this.drawFrame(ctx, side, x, y, w, h);
  }

  private drawFrame(ctx: CanvasRenderingContext2D, side: number, x: number, y: number, w: number, h: number): void {
    const line = Math.max(1, Math.round(side / MINIMAP.size));
    const x0 = Math.max(0, Math.round(x));
    const y0 = Math.max(0, Math.round(y));
    const x1 = Math.min(side, Math.round(x + w));
    const y1 = Math.min(side, Math.round(y + h));
    const bw = Math.max(line * 4, x1 - x0);
    const bh = Math.max(line * 4, y1 - y0);
    ctx.lineWidth = line * 3;
    ctx.globalAlpha = 0.6;
    ctx.strokeStyle = INK;
    ctx.strokeRect(x0 + line / 2, y0 + line / 2, bw - line, bh - line);
    ctx.globalAlpha = 1;
    ctx.lineWidth = line;
    ctx.strokeStyle = HIGHLIGHT;
    ctx.strokeRect(x0 + line / 2, y0 + line / 2, bw - line, bh - line);
  }
}
