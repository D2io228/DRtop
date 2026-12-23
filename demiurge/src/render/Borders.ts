import { BORDERS, INK } from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { MapModes } from './MapModes';
import { smoothLoop, traceLoops, type BorderPiece } from './Outline';
import { kingdomRamp } from './Palette';
import type { FrameView, RenderLayer } from './Renderer';
import { Snapshot } from './Snapshot';

const TINTS = BORDERS.tint.map((a) => Math.round(a * 255) << 24);
/** Tiles around a piece that its line may cover. */
const MARGIN = 1;

/**
 * The land of the kingdoms: a soft tint along the inside of every border, and a smooth dashed line.
 * Both are worked out anew, a slice per frame, whenever a survey has moved a border.
 */
export class Borders implements RenderLayer {
  readonly id = 'borders';
  private sim: Sim | null = null;
  private seen = -1;
  private work: Generator<void> | null = null;
  private pieces: BorderPiece[] = [];
  private readonly tint = document.createElement('canvas');
  private readonly ctx = this.tint.getContext('2d') as CanvasRenderingContext2D;
  private realm = new Uint16Array(0);
  private depth = new Uint8Array(0);
  private walked = new Uint8Array(0);
  /** Counts the surveys whose result is on screen. */
  private drawing = 0;
  private readonly picture = new Snapshot(BORDERS.margin, (ctx, view) => {
    if (this.modes.mode === 'terrain') this.drawTint(ctx, view);
    this.drawLines(ctx, view);
  });

  constructor(private readonly modes: MapModes) {}

  begin(sim: Sim | null): void {
    this.sim = sim;
    this.seen = -1;
    this.work = null;
    this.pieces = [];
    if (!sim) return;
    const { w, h, size } = sim.world;
    this.tint.width = w;
    this.tint.height = h;
    this.realm = new Uint16Array(size);
    this.depth = new Uint8Array(size);
    this.walked = new Uint8Array(size);
  }

  /** On the ground, under everything that stands on it. Thematic maps get their borders on top. */
  draw(ctx: CanvasRenderingContext2D, view: FrameView): void {
    this.update();
    if (this.modes.mode === 'terrain') this.show(ctx, view);
  }

  /** The lines alone, over a thematic map. */
  drawOver(ctx: CanvasRenderingContext2D, view: FrameView): void {
    if (this.modes.mode !== 'terrain') this.show(ctx, view);
  }

  private show(ctx: CanvasRenderingContext2D, view: FrameView): void {
    if (!this.sim || this.pieces.length === 0) return;
    const { w, h } = this.sim.world;
    this.picture.draw(ctx, view, w, h, this.drawing * 2 + (this.modes.mode === 'terrain' ? 1 : 0));
  }

  private update(): void {
    const { sim } = this;
    if (!sim) return;
    if (!this.work) {
      if (this.seen === sim.territory.version) return;
      this.seen = sim.territory.version;
      this.work = this.survey(sim);
    }
    const until = performance.now() + BORDERS.budgetMs;
    while (performance.now() < until) {
      if (!this.work.next().done) continue;
      this.work = null;
      return;
    }
  }

  private *survey(sim: Sim): Generator<void> {
    const { w, h, size, owner } = sim.world;
    const { realm, depth, walked } = this;
    const realms = new Uint16Array(sim.cities.size);
    for (const c of sim.cities.list) realms[c.id] = c.realm;
    for (let i = 0; i < size; i++) realm[i] = realms[owner[i]] ?? 0;
    walked.fill(0);
    yield;
    const at = (x: number, y: number): number => (x < 0 || y < 0 || x >= w || y >= h ? 0 : realm[y * w + x]);
    const pieces: BorderPiece[] = [];
    for (let y = 0; y < h; y++) {
      traceLoops(w, h, at, (id, loop) => smoothLoop(id, loop, pieces), walked, y);
      if ((y & 7) === 7) yield;
    }
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) depth[y * w + x] = edgeDepth(at, x, y);
      if ((y & 7) === 7) yield;
    }
    const image = this.ctx.createImageData(w, h);
    const pixels = new Uint32Array(image.data.buffer);
    for (let i = 0; i < size; i++) {
      const id = realm[i];
      if (id === 0) continue;
      const pixel = kingdomRamp(sim.kingdoms.colorOf(id)).pixels[2] & 0xffffff;
      // Fully transparent land keeps its color, so that the smooth edge has no dark fringe.
      pixels[i] = (pixel | (depth[i] === 0 ? 0 : TINTS[depth[i] - 1])) >>> 0;
    }
    yield;
    this.ctx.putImageData(image, 0, 0);
    this.pieces = pieces;
    this.drawing++;
  }

  private drawTint(ctx: CanvasRenderingContext2D, view: FrameView): void {
    const w = view.x1 - view.x0;
    const h = view.y1 - view.y0;
    if (this.pieces.length === 0 || w <= 0 || h <= 0) return;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.tint, view.x0, view.y0, w, h, view.ox + view.x0 * view.ppt, view.oy + view.y0 * view.ppt, w * view.ppt, h * view.ppt);
    ctx.imageSmoothingEnabled = false;
  }

  private drawLines(ctx: CanvasRenderingContext2D, view: FrameView): void {
    const { sim, pieces } = this;
    if (!sim || pieces.length === 0) return;
    const { ppt, scale } = view;
    const px = scale / ppt;
    const width = Math.max(BORDERS.width * px, BORDERS.near);
    const dash = (width / BORDERS.width) * BORDERS.dash;
    const gap = (width / BORDERS.width) * BORDERS.gap;
    ctx.save();
    ctx.transform(ppt, 0, 0, ppt, view.ox, view.oy);
    ctx.lineCap = 'round';
    for (let pass = 0; pass < 2; pass++) {
      ctx.setLineDash([dash, gap]);
      ctx.globalAlpha = pass === 0 ? 0.7 : 1;
      ctx.strokeStyle = INK;
      ctx.lineWidth = pass === 0 ? width + BORDERS.rim * px : width;
      for (const piece of pieces) {
        if (piece.x1 < view.x0 - MARGIN || piece.x0 > view.x1 + MARGIN || piece.y1 < view.y0 - MARGIN || piece.y0 > view.y1 + MARGIN) continue;
        if (pass === 1) ctx.strokeStyle = kingdomRamp(sim.kingdoms.colorOf(piece.realm)).hex[3];
        ctx.lineDashOffset = piece.offset % (dash + gap);
        ctx.stroke(piece.path);
      }
    }
    ctx.restore();
  }
}

/** 1..3 = tiles from the border on the inside, 0 = farther away or nobody's land. */
function edgeDepth(at: (x: number, y: number) => number, x: number, y: number): number {
  const id = at(x, y);
  if (id === 0) return 0;
  for (let r = 1; r <= TINTS.length; r++) {
    if (at(x - r, y) !== id || at(x + r, y) !== id || at(x, y - r) !== id || at(x, y + r) !== id) return r;
    const d = r - 1;
    if (d > 0 && (at(x - d, y - d) !== id || at(x + d, y - d) !== id || at(x - d, y + d) !== id || at(x + d, y + d) !== id)) return r;
  }
  return 0;
}

/** Borders drawn again over the thematic maps. */
export class BorderOverlay implements RenderLayer {
  readonly id = 'borderOverlay';
  constructor(private readonly borders: Borders) {}

  draw(ctx: CanvasRenderingContext2D, view: FrameView): void {
    this.borders.drawOver(ctx, view);
  }
}
