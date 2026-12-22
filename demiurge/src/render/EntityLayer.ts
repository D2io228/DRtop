import { CHUNK, NP_NEAR, STAGE, TREE_DRAW } from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { World } from '../world/World';
import type { FrameView, RenderLayer } from './Renderer';
import { sprites } from './Sprites';
import type { Terrain } from './Terrain';
import { slotOf, spotX, spotY, variantAt } from './TreeSpot';
import { TreeStrips } from './TreeStrips';

/** Trees reach this many tiles above and beside their foot. */
const REACH_UP = 3;
const REACH_SIDE = 2;

/** Trees, row by row from north to south, so that everything in front covers what is behind. */
export class EntityLayer implements RenderLayer {
  readonly id = 'entities';
  /** Trees drawn one by one in the last frame. */
  trees = 0;
  private sim: Sim | null = null;
  private readonly strips = new TreeStrips();
  private crowded = false;

  constructor(private readonly terrain: Terrain) {}

  begin(sim: Sim | null): void {
    this.sim = sim;
    this.strips.begin();
  }

  draw(ctx: CanvasRenderingContext2D, view: FrameView): void {
    const world = this.sim?.world;
    const alpha = this.terrain.nearAlpha(view.zoom);
    if (!world || alpha === 0) return;
    ctx.globalAlpha = alpha;
    const tiles = (view.x1 - view.x0) * (view.y1 - view.y0);
    // Two limits, so that the mode does not flicker at the border.
    this.crowded = tiles > (this.crowded ? TREE_DRAW.singleTiles : TREE_DRAW.singleTiles * 1.15);
    if (this.crowded) this.strips.update(world, view);
    this.trees = 0;
    const y1 = Math.min(world.h, view.y1 + REACH_UP);
    for (let y = view.y0; y < y1; y++) {
      if (this.crowded) this.drawStrips(ctx, world, view, y);
      else this.drawTrees(ctx, world, view, y, view.x0 - REACH_SIDE, view.x1 + REACH_SIDE);
    }
    ctx.globalAlpha = 1;
  }

  private drawStrips(ctx: CanvasRenderingContext2D, world: World, view: FrameView, y: number): void {
    const cx1 = Math.min(world.chunksX - 1, Math.floor((view.x1 + REACH_SIDE) / CHUNK));
    for (let cx = Math.max(0, Math.floor((view.x0 - REACH_SIDE) / CHUNK)); cx <= cx1; cx++) {
      if (!this.strips.drawRow(ctx, world, view, cx, y)) {
        this.drawTrees(ctx, world, view, y, cx * CHUNK, (cx + 1) * CHUNK);
      }
    }
  }

  private drawTrees(ctx: CanvasRenderingContext2D, world: World, view: FrameView, y: number, from: number, to: number): void {
    const { treeStage, treeSpecies, w } = world;
    const store = sprites();
    const { atlas } = store;
    const end = Math.min(w, to);
    for (let x = Math.max(0, from); x < end; x++) {
      const i = y * w + x;
      if (treeStage[i] === STAGE.none) continue;
      const id = store.tree(treeSpecies[i], slotOf(world, i), variantAt(x, y), 0);
      atlas.draw(ctx, view, id, x + spotX(x, y) / NP_NEAR, y + spotY(x, y) / NP_NEAR);
      this.trees++;
    }
  }
}
