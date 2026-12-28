import { CROWD_DRAW, NP_NEAR, STAGE, SWAY } from '../engine/config';
import { hash2 } from '../engine/Rng';
import type { Sim } from '../engine/Sim';
import { LIE } from '../physics/Loose';
import type { World } from '../world/World';
import { POSE } from './art/Easel';
import { drawFields } from './Battlefields';
import { Board } from './Board';
import { drawGrounded, drawLairs } from './DragonLayer';
import { drawEngines } from './Engines';
import { drawFlames } from './FireLayer';
import { Flotilla } from './Flotilla';
import { mainOf, middleOf, middleShareOf, overOf, shareOf, underOf } from './Foliage';
import type { FallingTree, Fx } from './Fx';
import type { LightSource } from './Glow';
import { Herds } from './Herds';
import { PackTrain } from './PackTrain';
import type { FrameView, RenderLayer } from './Renderer';
import { SPARK, sprites } from './Sprites';
import { Strays } from './Strays';
import { Structures } from './Structures';
import type { Terrain } from './Terrain';
import { slotOf, spotX, spotY, variantAt } from './TreeSpot';

/** Trees reach this many tiles above and beside their foot. */
const REACH_UP = 3;
/** Buildings are taller. */
const REACH_ROOF = 8;
const REACH_SIDE = 2;
/** Charred trunks glow while their ash is fresher than this. */
const GLOWING_ASH = 225;

/** Trees, buildings, animals and people, row by row from north to south: what is in front covers what is behind. */
export class EntityLayer implements RenderLayer, LightSource {
  readonly id = 'entities';
  /** Trees drawn one by one in the last frame. */
  trees = 0;
  readonly herds = new Herds();
  readonly structures: Structures;
  readonly flotilla: Flotilla;
  readonly packs: PackTrain;
  readonly strays: Strays;
  /** Is there a loose body in the hand? */
  bears = false;
  private sim: Sim | null = null;
  private readonly board = new Board();
  private crowded = false;

  constructor(
    private readonly terrain: Terrain,
    private readonly fx: Fx,
  ) {
    this.herds.newborn = fx.newborn;
    this.structures = new Structures(fx, terrain.foliage);
    this.flotilla = new Flotilla(fx);
    this.packs = new PackTrain(fx);
    this.strays = new Strays(terrain.foliage);
  }

  begin(sim: Sim | null): void {
    this.sim = sim;
    this.herds.halo = this.herds.held = -1;
    this.structures.halo = 0;
    this.flotilla.begin();
    this.packs.begin();
    this.strays.begin();
    this.bears = false;
  }

  draw(ctx: CanvasRenderingContext2D, view: FrameView): void {
    const { sim, herds, flotilla, packs, strays } = this;
    sprites().grove.warm();
    if (!sim) return;
    const alpha = this.terrain.nearAlpha;
    herds.collect(sim, view);
    flotilla.collect(sim, view);
    packs.collect(sim, view);
    strays.collect(sim, view);
    if (alpha < 1) {
      ctx.globalAlpha = 1 - alpha;
      if (strays.drawn > 0) strays.drawMarks(ctx, sim, view, this.terrain.midAlpha);
      flotilla.drawMarks(ctx, sim, view, this.terrain.midAlpha);
      if (packs.drawn > 0) packs.drawMarks(ctx, view, this.terrain.midAlpha);
      herds.drawMarkers(ctx, sim, view, this.terrain.midAlpha);
    }
    if (alpha === 0) {
      ctx.globalAlpha = 1;
      return;
    }
    const tiles = (view.x1 - view.x0) * (view.y1 - view.y0);
    const singles = this.fx.decoration < 1 ? CROWD_DRAW.slowTiles : CROWD_DRAW.singleTiles;
    // Two limits, so that the mode does not flicker at the border.
    this.crowded = tiles > (this.crowded ? singles : singles * 1.15);
    const { atlas } = sprites();
    if (this.crowded) {
      this.board.open(view);
      atlas.board = this.board;
      ctx.globalAlpha = 1;
      try {
        this.drawAll(ctx, sim, view);
      } finally {
        atlas.board = null;
      }
      ctx.globalAlpha = alpha;
      this.board.show(ctx, view);
    } else {
      ctx.globalAlpha = alpha;
      this.drawAll(ctx, sim, view);
    }
    ctx.globalAlpha = 1;
  }

  shine(ctx: CanvasRenderingContext2D, view: FrameView): void {
    const { nearAlpha } = this.terrain;
    if (!this.sim || nearAlpha <= 0) return;
    this.structures.drawLights(ctx, view, nearAlpha);
    this.flotilla.drawLights(ctx, this.sim, view, nearAlpha);
    this.packs.drawLights(ctx, view, nearAlpha);
  }

  private drawAll(ctx: CanvasRenderingContext2D, sim: Sim, view: FrameView): void {
    const { herds, structures, flotilla, packs, strays } = this;
    const { world } = sim;
    const dragons = sim.dragons.list.length > 0;
    const boats = flotilla.drawn > 0;
    const trains = packs.drawn > 0;
    const loose = strays.drawn > 0;
    flotilla.drawWater(ctx, sim, view);
    if (loose) strays.drawWater(ctx, sim, view);
    if (sim.battles.fields.length > 0) drawFields(ctx, sim, view);
    if (dragons) drawLairs(ctx, sim, view, 0);
    herds.drawGround(ctx, sim, view);
    structures.collect(sim, view);
    this.trees = 0;
    const burning = sim.fire.tiles.length > 0;
    const sieges = sim.sieges.list.length > 0;
    const y1 = Math.min(world.h, view.y1 + REACH_UP);
    if (loose) for (let half = view.y0 * 2 - 2; half < view.y0 * 2; half++) strays.drawRow(ctx, sim, view, half);
    for (let y = view.y0; y < y1; y++) {
      if (loose) strays.drawRow(ctx, sim, view, y * 2);
      herds.drawRow(ctx, sim, view, y * 2);
      if (trains) packs.drawRow(ctx, sim, view, y * 2);
      this.drawTrees(ctx, world, view, y);
      structures.drawRow(ctx, sim, view, y);
      if (sieges) drawEngines(ctx, sim, view, y);
      if (boats) flotilla.drawRow(ctx, sim, view, y);
      if (dragons) drawGrounded(ctx, sim, view, y);
      if (loose) strays.drawRow(ctx, sim, view, y * 2 + 1);
      herds.drawRow(ctx, sim, view, y * 2 + 1);
      if (trains) packs.drawRow(ctx, sim, view, y * 2 + 1);
      if (burning) this.drawFire(ctx, world, view, y);
      for (const tree of this.fx.falling) if (Math.floor(tree.y) === y) this.drawFalling(ctx, world, view, tree);
    }
    // Only roofs reach up into the view from here.
    for (let y = y1; y < view.y1 + REACH_ROOF; y++) structures.drawRow(ctx, sim, view, y);
    if (boats) {
      flotilla.drawRow(ctx, sim, view, Infinity);
      flotilla.drawAir(ctx, sim, view);
    }
    herds.drawHeld(ctx, sim, view);
    if (this.bears) this.drawBorne(ctx, sim, view);
  }

  private drawBorne(ctx: CanvasRenderingContext2D, sim: Sim, view: FrameView): void {
    const { pool } = sim.things;
    for (let k = 0; k < pool.stirring; k++) if (pool.state[pool.awake[k]] === LIE.held) this.strays.drawHeld(ctx, sim, view, pool.awake[k]);
  }

  private drawTrees(ctx: CanvasRenderingContext2D, world: World, view: FrameView, y: number): void {
    const { treeStage, treeSpecies, w, ash } = world;
    const { gusts } = this.fx;
    const { foliage } = this.terrain;
    const { atlas, grove } = sprites();
    const alpha = ctx.globalAlpha;
    const end = Math.min(w, view.x1 + REACH_SIDE);
    for (let x = Math.max(0, view.x0 - REACH_SIDE); x < end; x++) {
      const i = y * w + x;
      if (treeStage[i] === STAGE.none) continue;
      const stage = treeStage[i];
      const pose = stage <= STAGE.old ? gusts.pose(x, y) : POSE.rest;
      const slot = slotOf(world, i);
      const variant = variantAt(x, y);
      const px = x + spotX(x, y) / NP_NEAR;
      const py = y + spotY(x, y) / NP_NEAR;
      const seen = foliage.tree(world, i, x, y);
      atlas.draw(ctx, view, grove.tree(treeSpecies[i], slot, variant, pose, underOf(seen)), px, py);
      const middle = middleShareOf(seen);
      if (middle > 0) {
        ctx.globalAlpha = alpha * middle;
        atlas.drawAbove(ctx, view, grove.tree(treeSpecies[i], slot, variant, pose, middleOf(seen)), px, py);
        ctx.globalAlpha = alpha;
      }
      const share = shareOf(seen);
      if (share > 0) {
        ctx.globalAlpha = alpha * share;
        atlas.drawAbove(ctx, view, grove.tree(treeSpecies[i], slot, variant, pose, overOf(seen)), px, py);
        ctx.globalAlpha = alpha;
      }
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
    const store = sprites();
    const beat = Math.floor(view.time * 3);
    for (let k = 0; k < 2; k++) {
      const roll = hash2(x * 2 + k, y, 467 + beat);
      if ((roll & 3) === 0) continue;
      const px = x + (spotX(x, y) + ((roll >> 4) & 1)) / NP_NEAR;
      const py = y + (spotY(x, y) - 1 - ((roll >> 6) & 7)) / NP_NEAR;
      store.atlas.draw(ctx, view, store.spark((roll & 4) === 0 ? SPARK.ember : SPARK.lava), px, py);
    }
  }

  private drawFalling(ctx: CanvasRenderingContext2D, world: World, view: FrameView, tree: FallingTree): void {
    const x = Math.floor(tree.x);
    const y = Math.floor(tree.y);
    // On its way down it keeps the look it had when it fell.
    if (tree.look < 0) tree.look = mainOf(this.terrain.foliage.tree(world, y * world.w + x, x, y, tree.species, tree.slot));
    const pose = (tree.side < 0 ? POSE.fallWest : POSE.fallEast) + (tree.ageMs >= SWAY.fallMs ? 1 : 0);
    const { atlas, grove } = sprites();
    atlas.draw(ctx, view, grove.tree(tree.species, tree.slot, variantAt(x, y), pose, tree.look), x + spotX(x, y) / NP_NEAR, y + spotY(x, y) / NP_NEAR);
  }
}
