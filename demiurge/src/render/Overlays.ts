import { BOAT_DEFS, DRAGON, INK, NP_NEAR, OVERLAY, STAGE, TREE } from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { Selection } from '../inspect/Selection';
import { outline } from '../powers/Brush';
import type { PowerControl } from '../powers/PowerControl';
import { isPlot, plantable } from '../sim/Planting';
import { POSE } from './art/Easel';
import { FRAME } from './art/poses';
import { type Foliage, mainOf } from './Foliage';
import type { Herds } from './Herds';
import { ramp } from './Palette';
import { drawRealm } from './RealmPreview';
import type { FrameView, RenderLayer } from './Renderer';
import { arrow, brackets, ring, track } from './Rings';
import { sprites } from './Sprites';
import { spotX, spotY, variantAt } from './TreeSpot';

const LIGHT = ramp('wool').hex[4];
const REFUSED = ramp('danger').hex[2];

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
    private readonly foliage: Foliage,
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
        if (Number.isNaN(preview.toX)) ring(ctx, view, preview.x, preview.y, preview.radius, color);
        else {
          arrow(ctx, view, preview.x, preview.y, preview.toX, preview.toY, color);
          ring(ctx, view, preview.toX, preview.toY, preview.radius, color);
        }
        brackets(ctx, view, preview.x, preview.y, 1, ramp(color).hex[3], 0);
        break;
      case 'pick':
        brackets(ctx, view, preview.x, preview.y, Math.max(1, preview.radius), ramp(color).hex[3], 0);
        break;
      case 'realm':
        drawRealm(ctx, sim, view, preview);
        break;
      default:
    }
    if (preview.way > 0) track(ctx, view, preview.path, preview.way, color);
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
        const look = mainOf(this.foliage.tree(world, i, x, y, species, STAGE.sapling));
        const id = store.grove.tree(species, STAGE.sapling, variantAt(x, y), POSE.rest, look);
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

  private drawSelection(ctx: CanvasRenderingContext2D, sim: Sim, view: FrameView): void {
    const { selection, at } = this;
    if (selection.shines || !selection.locate(sim, at)) return;
    const slot = selection.slot(sim);
    const breath = view.reduceMotion ? 0 : Math.sin(view.time * 4) * OVERLAY.breathe * view.scale;
    if (selection.building) return brackets(ctx, view, at.x, at.y - 0.3, Math.max(selection.building.w, selection.building.h) + 0.6, GOLD, breath);
    if (selection.dragon) return brackets(ctx, view, at.x, at.y, DRAGON.body * 3, GOLD, breath);
    const boat = selection.boat(sim);
    if (boat >= 0) return brackets(ctx, view, at.x, at.y, BOAT_DEFS[sim.boats.fleet.kind[boat]].long + 0.5, GOLD, breath);
    const thing = selection.thing(sim);
    if (thing >= 0) return brackets(ctx, view, at.x, at.y, sim.things.pool.radius[thing] * 2 + 0.5, GOLD, breath);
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
