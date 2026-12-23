import { INK, NP_NEAR, OVERLAY, STAGE, TREE, type RampId } from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { Selection } from '../inspect/Selection';
import { outline } from '../powers/Brush';
import type { PowerControl } from '../powers/PowerControl';
import { isPlot, plantable } from '../sim/Planting';
import { POSE } from './art/Easel';
import { FRAME } from './art/poses';
import type { Herds } from './Herds';
import { ramp } from './Palette';
import type { FrameView, RenderLayer } from './Renderer';
import { sprites } from './Sprites';
import { spotX, spotY, variantAt } from './TreeSpot';

const LIGHT = ramp('wool').hex[4];
const REFUSED = ramp('danger').hex[2];
/** Dots of a target ring: drawn and left out in turn. */
const RING_DASH = 6;
const RING_GAP = 4;

/** What the player points at, and what is selected: drawn over the world and its maps. */
export class Overlays implements RenderLayer {
  readonly id = 'overlays';
  private sim: Sim | null = null;
  private readonly at = { x: 0, y: 0 };
  /** The outline is traced once per size and shape. */
  private contour: Array<[number, number]> = [];
  private contourOf = '';

  constructor(
    private readonly powers: PowerControl,
    private readonly selection: Selection,
    private readonly herds: Herds,
  ) {}

  begin(sim: Sim | null): void {
    this.sim = sim;
  }

  draw(ctx: CanvasRenderingContext2D, view: FrameView): void {
    const { sim, selection } = this;
    if (!sim) return;
    if (!selection.empty) this.drawSelection(ctx, sim, view);
    const { preview } = this.powers;
    const color = preview.valid ? preview.tint : 'danger';
    switch (preview.shape) {
      case 'area':
        this.drawTint(ctx, sim, view);
        this.drawGhost(ctx, sim, view);
        this.drawOutline(ctx, view);
        break;
      case 'target':
        this.drawRing(ctx, view, preview.x, preview.y, preview.radius, color);
        break;
      case 'pick':
        brackets(ctx, view, preview.x, preview.y, 1, ramp(color).hex[3], 0);
        break;
      default:
    }
    ctx.globalAlpha = 1;
  }

  /** Tiles that will change take on the color of the power. */
  private drawTint(ctx: CanvasRenderingContext2D, { world }: Sim, view: FrameView): void {
    const { preview, brush } = this.powers;
    const { tiles, count } = brush;
    const { affects, valid } = preview;
    ctx.fillStyle = valid ? ramp(preview.tint).hex[3] : REFUSED;
    ctx.globalAlpha = valid ? OVERLAY.tint : OVERLAY.refused;
    // Tiles come row by row; neighbors in a row are filled as one.
    for (let k = 0; k < count; ) {
      if (valid && affects && !affects(tiles[k])) {
        k++;
        continue;
      }
      let end = k + 1;
      while (end < count && tiles[end] === tiles[end - 1] + 1 && tiles[end] % world.w !== 0 && (!valid || !affects || affects(tiles[end]))) end++;
      const x = tiles[k] % world.w;
      const y = (tiles[k] / world.w) | 0;
      const left = edge(view.ox, x, view.ppt);
      const top = edge(view.oy, y, view.ppt);
      ctx.fillRect(left, top, edge(view.ox, x + end - k, view.ppt) - left, edge(view.oy, y + 1, view.ppt) - top);
      k = end;
    }
    ctx.globalAlpha = 1;
  }

  private drawGhost(ctx: CanvasRenderingContext2D, { world }: Sim, view: FrameView): void {
    const { preview, brush } = this.powers;
    const { ghost } = preview;
    if (!ghost || !preview.valid || view.zoom < NP_NEAR) return;
    const store = sprites();
    ctx.globalAlpha = OVERLAY.ghost;
    if (ghost.kind === 'creature') {
      const breath = Math.floor(view.time * 2) & 1 ? FRAME.breathe : FRAME.idle;
      store.atlas.draw(ctx, view, store.anyone(ghost.species, breath), preview.x, preview.y + 0.3);
    } else {
      for (let k = 0; k < brush.count; k++) {
        const i = brush.tiles[k];
        if (brush.size > 1 && !isPlot(world, i)) continue;
        const species = plantable(world, i);
        if (species === TREE.none) continue;
        const x = i % world.w;
        const y = (i / world.w) | 0;
        const id = store.tree(species, STAGE.sapling, variantAt(x, y), POSE.rest);
        store.atlas.draw(ctx, view, id, x + spotX(x, y) / NP_NEAR, y + spotY(x, y) / NP_NEAR);
      }
    }
    ctx.globalAlpha = 1;
  }

  /** Light dashes that walk around the brush, over a dark line: readable on any ground. */
  private drawOutline(ctx: CanvasRenderingContext2D, view: FrameView): void {
    const { size, shape } = this.powers.brush;
    const { preview } = this.powers;
    const key = `${shape}${size}`;
    if (this.contourOf !== key) {
      this.contourOf = key;
      this.contour = outline(size, shape);
    }
    ctx.beginPath();
    for (const [dx, dy] of this.contour) {
      ctx.lineTo(edge(view.ox, preview.x + dx, view.ppt), edge(view.oy, preview.y + dy, view.ppt));
    }
    ctx.closePath();
    const line = Math.max(1, Math.round(view.scale)) * 2;
    ctx.lineJoin = 'miter';
    ctx.strokeStyle = INK;
    ctx.globalAlpha = 0.75;
    ctx.lineWidth = line * 2;
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = preview.valid ? LIGHT : REFUSED;
    ctx.lineWidth = line;
    ctx.setLineDash([OVERLAY.dash * view.scale, OVERLAY.gap * view.scale]);
    ctx.lineDashOffset = view.reduceMotion ? 0 : -view.time * OVERLAY.walk * view.scale;
    ctx.stroke();
    ctx.setLineDash([]);
  }

  /** A turning ring of square dots. */
  private drawRing(ctx: CanvasRenderingContext2D, view: FrameView, x: number, y: number, radius: number, color: RampId): void {
    const dot = Math.max(2, Math.round(2 * view.scale));
    const beat = RING_DASH + RING_GAP;
    const n = Math.max(2, Math.round((radius * view.ppt * Math.PI * 2) / dot / beat)) * beat;
    const turn = view.reduceMotion ? 0 : (view.time * OVERLAY.walk * view.scale) / dot;
    for (let pass = 0; pass < 2; pass++) {
      ctx.fillStyle = pass === 0 ? INK : ramp(color).hex[3];
      ctx.globalAlpha = pass === 0 ? 0.6 : 1;
      const s = pass === 0 ? dot * 2 : dot;
      for (let k = 0; k < n; k++) {
        if (k % beat >= RING_DASH) continue;
        const a = ((k + turn) / n) * Math.PI * 2;
        const px = view.ox + (x + Math.cos(a) * radius) * view.ppt;
        const py = view.oy + (y + Math.sin(a) * radius) * view.ppt;
        ctx.fillRect(Math.round((px - s / 2) / dot) * dot, Math.round((py - s / 2) / dot) * dot, s, s);
      }
    }
    brackets(ctx, view, x, y, 1, ramp(color).hex[3], 0);
  }

  private drawSelection(ctx: CanvasRenderingContext2D, sim: Sim, view: FrameView): void {
    const { selection, at } = this;
    if (!selection.locate(sim, at)) return;
    const slot = selection.slot(sim);
    const breath = view.reduceMotion ? 0 : Math.sin(view.time * 4) * OVERLAY.breathe * view.scale;
    if (selection.building) return brackets(ctx, view, at.x, at.y - 0.3, Math.max(selection.building.w, selection.building.h) + 0.6, GOLD, breath);
    if (slot < 0) return brackets(ctx, view, at.x, at.y, 1, GOLD, breath);
    const { atlas } = sprites();
    const id = this.herds.look(sim, view, slot);
    const { pool } = sim.animals;
    const z = pool.prevZ[slot] + (pool.z[slot] - pool.prevZ[slot]) * view.alpha;
    const side = Math.max(atlas.w[id], atlas.h[id]) / NP_NEAR + 0.3;
    brackets(ctx, view, at.x, at.y + 0.4 - z - atlas.h[id] / NP_NEAR / 2, side, GOLD, breath);
  }
}

const GOLD = ramp('gold').hex[3];

/** Device pixel of a tile border. */
const edge = (origin: number, tile: number, ppt: number): number => Math.round(origin + tile * ppt);

/** Four corners around a square of `side` tiles, with a dark edge. */
function brackets(ctx: CanvasRenderingContext2D, view: FrameView, x: number, y: number, side: number, color: string, grow: number): void {
  const px = Math.max(1, Math.round(view.scale)) * 2;
  const half = Math.max(side * view.ppt, OVERLAY.smallest * view.scale) / 2 + px + grow;
  const cx = view.ox + x * view.ppt;
  const cy = view.oy + y * view.ppt;
  const x0 = Math.round(cx - half);
  const y0 = Math.round(cy - half);
  const x1 = Math.round(cx + half);
  const y1 = Math.round(cy + half);
  const arm = Math.max(px * 2, Math.round(half * 2 * OVERLAY.arm));
  for (let pass = 0; pass < 2; pass++) {
    const o = pass === 0 ? Math.round(px / 2) : 0;
    ctx.fillStyle = pass === 0 ? INK : color;
    ctx.globalAlpha = pass === 0 ? 0.7 : 1;
    for (let k = 0; k < 4; k++) {
      const right = (k & 1) === 1;
      const low = k > 1;
      ctx.fillRect((right ? x1 - arm : x0) - o, (low ? y1 - px : y0) - o, arm + o * 2, px + o * 2);
      ctx.fillRect((right ? x1 - px : x0) - o, (low ? y1 - arm : y0) - o, px + o * 2, arm + o * 2);
    }
  }
  ctx.globalAlpha = 1;
}
