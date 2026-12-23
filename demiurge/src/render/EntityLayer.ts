import { CHUNK, NP_NEAR, STAGE, SWAY, TREE_DRAW } from '../engine/config';
import { hash2 } from '../engine/Rng';
import type { Sim } from '../engine/Sim';
import type { World } from '../world/World';
import { POSE } from './art/Easel';
import { drawFlames } from './FireLayer';
import type { FallingTree, Fx } from './Fx';
import { ramp } from './Palette';
import { Herds } from './Herds';
import type { FrameView, RenderLayer } from './Renderer';
import { sprites } from './Sprites';
import { Structures } from './Structures';
import type { Terrain } from './Terrain';
import { slotOf, spotX, spotY, variantAt } from './TreeSpot';
import { TreeStrips } from './TreeStrips';

/** Trees reach this many tiles above and beside their foot. */
const REACH_UP = 3;
/** Buildings are taller. */
const REACH_ROOF = 8;
const REACH_SIDE = 2;
/** Charred trunks glow while their ash is fresher than this. */
const GLOWING_ASH = 225;
const EMBER = ramp('ember').hex[2];
const LAVA = ramp('lava').hex[2];

/** Trees, buildings, animals and people, row by row from north to south: what is in front covers what is behind. */
export class EntityLayer implements RenderLayer {
  readonly id = 'entities';
  /** Trees drawn one by one in the last frame. */
  trees = 0;
  readonly herds = new Herds();
  readonly structures: Structures;
  private sim: Sim | null = null;
  private readonly strips = new TreeStrips();
  private crowded = false;

  constructor(
    private readonly terrain: Terrain,
    private readonly fx: Fx,
  ) {
    this.herds.newborn = fx.newborn;
    this.structures = new Structures(fx);
  }

  begin(sim: Sim | null): void {
    this.sim = sim;
    this.herds.halo = this.herds.held = -1;
    this.structures.halo = 0;
    this.strips.begin();
  }

  draw(ctx: CanvasRenderingContext2D, view: FrameView): void {
    const { sim, herds, structures } = this;
    if (!sim) return;
    const { world } = sim;
    const alpha = this.terrain.nearAlpha(view.zoom);
    herds.collect(sim, view);
    if (alpha < 1) {
      ctx.globalAlpha = 1 - alpha;
      herds.drawMarkers(ctx, sim, view, this.terrain.midAlpha(view.zoom));
    }
    if (alpha === 0) {
      ctx.globalAlpha = 1;
      return;
    }
    ctx.globalAlpha = alpha;
    herds.drawGround(ctx, sim, view);
    structures.collect(sim, view);
    const tiles = (view.x1 - view.x0) * (view.y1 - view.y0);
    // Two limits, so that the mode does not flicker at the border.
    this.crowded = tiles > (this.crowded ? TREE_DRAW.singleTiles : TREE_DRAW.singleTiles * 1.15);
    if (this.crowded) this.strips.update(world, view);
    this.trees = 0;
    const burning = sim.fire.tiles.length > 0;
    const y1 = Math.min(world.h, view.y1 + REACH_UP);
    for (let y = view.y0; y < y1; y++) {
      herds.drawRow(ctx, sim, view, y * 2);
      if (this.crowded) this.drawStrips(ctx, world, view, y);
      else this.drawTrees(ctx, world, view, y, view.x0 - REACH_SIDE, view.x1 + REACH_SIDE, true);
      structures.drawRow(ctx, sim, view, y);
      herds.drawRow(ctx, sim, view, y * 2 + 1);
      if (burning) this.drawFire(ctx, world, view, y);
      for (const tree of this.fx.falling) if (Math.floor(tree.y) === y) this.drawFalling(ctx, view, tree);
    }
    // Only roofs reach up into the view from here.
    for (let y = y1; y < view.y1 + REACH_ROOF; y++) structures.drawRow(ctx, sim, view, y);
    herds.drawHeld(ctx, sim, view);
    ctx.globalAlpha = 1;
  }

  private drawStrips(ctx: CanvasRenderingContext2D, world: World, view: FrameView, y: number): void {
    const cx1 = Math.min(world.chunksX - 1, Math.floor((view.x1 + REACH_SIDE) / CHUNK));
    for (let cx = Math.max(0, Math.floor((view.x0 - REACH_SIDE) / CHUNK)); cx <= cx1; cx++) {
      if (!this.strips.drawRow(ctx, world, view, cx, y)) {
        this.drawTrees(ctx, world, view, y, cx * CHUNK, (cx + 1) * CHUNK, false);
      }
    }
  }

  private drawTrees(ctx: CanvasRenderingContext2D, world: World, view: FrameView, y: number, from: number, to: number, sway: boolean): void {
    const { treeStage, treeSpecies, w, ash } = world;
    const { gusts } = this.fx;
    const store = sprites();
    const { atlas } = store;
    const end = Math.min(w, to);
    for (let x = Math.max(0, from); x < end; x++) {
      const i = y * w + x;
      if (treeStage[i] === STAGE.none) continue;
      const stage = treeStage[i];
      const pose = sway && stage <= STAGE.old ? gusts.pose(x, y) : POSE.rest;
      const id = store.tree(treeSpecies[i], slotOf(world, i), variantAt(x, y), pose);
      atlas.draw(ctx, view, id, x + spotX(x, y) / NP_NEAR, y + spotY(x, y) / NP_NEAR);
      this.trees++;
      if (stage === STAGE.charred && ash[i] >= GLOWING_ASH) this.drawEmbers(ctx, view, x, y);
    }
  }

  private drawFire(ctx: CanvasRenderingContext2D, world: World, view: FrameView, y: number): void {
    const { fire, building, w } = world;
    for (let x = view.x0, i = y * w + x; x < view.x1; x++, i++) if (fire[i] !== 0 && building[i] === 0) drawFlames(ctx, view, world, i, x, y);
  }

  /** Two sparks that come and go on a burnt trunk. */
  private drawEmbers(ctx: CanvasRenderingContext2D, view: FrameView, x: number, y: number): void {
    const p = Math.max(1, Math.round(view.ppt / NP_NEAR));
    const beat = Math.floor(view.time * 3);
    for (let k = 0; k < 2; k++) {
      const roll = hash2(x * 2 + k, y, 467 + beat);
      if ((roll & 3) === 0) continue;
      ctx.fillStyle = (roll & 4) === 0 ? EMBER : LAVA;
      const px = x + (spotX(x, y) + ((roll >> 4) & 1)) / NP_NEAR;
      const py = y + (spotY(x, y) - 1 - ((roll >> 6) & 7)) / NP_NEAR;
      ctx.fillRect(Math.round(view.ox + px * view.ppt), Math.round(view.oy + py * view.ppt), p, p);
    }
  }

  private drawFalling(ctx: CanvasRenderingContext2D, view: FrameView, tree: FallingTree): void {
    const x = Math.floor(tree.x);
    const y = Math.floor(tree.y);
    const pose = (tree.side < 0 ? POSE.fallWest : POSE.fallEast) + (tree.ageMs >= SWAY.fallMs ? 1 : 0);
    const id = sprites().tree(tree.species, tree.slot, variantAt(x, y), pose);
    sprites().atlas.draw(ctx, view, id, x + spotX(x, y) / NP_NEAR, y + spotY(x, y) / NP_NEAR);
  }
}
