import { NP_MID, NP_NEAR, SEASON_LOOK, TIERS, TURNING } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { snowlineAt } from '../sim/Seasons';
import type { World } from '../world/World';
import { ChunkTier } from './ChunkTier';
import { FarTerrain } from './FarTerrain';
import { Foliage } from './Foliage';
import { paintMidTrees } from './MidTrees';
import type { FrameView, RenderLayer } from './Renderer';
import { TierBlend } from './TierBlend';
import { SeasonLook } from './Tint';

const { mid, near, fade } = TIERS;

/** The ground in three tiers. A finer tier fades in over the coarser one and never leaves holes. */
export class Terrain implements RenderLayer {
  readonly id = 'terrain';
  /** What the time of the year makes of all colors. */
  readonly look = new SeasonLook();
  /** And of every single tree and roof. */
  readonly foliage = new Foliage();
  readonly far = new FarTerrain(this.look);
  readonly mid = new ChunkTier(NP_MID, this.look, paintMidTrees);
  readonly near = new ChunkTier(NP_NEAR, this.look);
  /** Trees and creatures fade in and out with the ground. */
  private readonly nearBlend = new TierBlend(near);
  private readonly midBlend = new TierBlend(mid);
  bakeMs = 0;
  /** The player has just changed the land: the minimap shows it at once. */
  hurry = false;
  private sim: Sim | null = null;
  private world: World | null = null;
  private nowMs = 0;

  begin(sim: Sim | null): void {
    this.sim = sim;
    this.look.begin(sim?.tick ?? 0, sim?.seasons.line ?? snowlineAt(0));
    this.foliage.begin(this.look);
    // A prebaked world is already in place.
    if (sim && sim.world === this.world) return;
    this.open(sim?.world ?? null);
  }

  open(world: World | null): void {
    this.world = world;
    this.near.begin();
    this.mid.begin();
    this.nearBlend.reset();
    this.midBlend.reset();
    if (world) this.far.begin(world);
  }

  /** Bakes the far map and the near chunks around a view ahead of time, in slices. */
  prebake(world: World, x0: number, y0: number, x1: number, y1: number, budgetMs: number): boolean {
    const deadline = performance.now() + budgetMs;
    if (this.world !== world) this.open(world);
    if (!this.far.update(world, deadline)) return false;
    return this.near.bake(world, x0, y0, x1, y1, -TIERS.crossfadeMs, deadline);
  }

  draw(ctx: CanvasRenderingContext2D, view: FrameView): void {
    const { world } = this;
    if (!world) return;
    this.nowMs = view.time * 1000;
    this.nearBlend.update(view.zoom, view.dtMs);
    this.midBlend.update(view.zoom, view.dtMs);
    const start = performance.now();
    const deadline = start + TIERS.bakeBudgetMs;
    const calm = this.hurry ? deadline : start + TIERS.calmBudgetMs;
    const { nearAlpha, midAlpha } = this;
    if (nearAlpha > 0 && view.zoom >= near - fade) this.near.bake(world, view.x0, view.y0, view.x1, view.y1, this.nowMs, deadline, calm);
    if (nearAlpha < 1 && midAlpha > 0 && view.zoom >= mid - fade) this.mid.bake(world, view.x0, view.y0, view.x1, view.y1, this.nowMs, deadline, calm);
    // Under a finer tier only the minimap shows the far map: one chunk per frame keeps it fresh.
    this.far.update(world, this.hurry || view.zoom < mid + fade ? calm : start);
    this.recolor(world, view);
    this.foliage.update(this.look, view.dtMs, (view.x1 - view.x0) * (view.y1 - view.y0) <= TURNING.softTiles);
    this.bakeMs = performance.now() - start;

    const nearHides = nearAlpha === 1 && this.near.covers(world, view, this.nowMs);
    if (!nearHides) {
      if (midAlpha < 1 || !this.mid.covers(world, view, this.nowMs)) this.drawFar(ctx, view);
      if (midAlpha > 0) this.mid.draw(ctx, world, view, midAlpha, this.nowMs);
    }
    if (nearAlpha > 0) this.near.draw(ctx, world, view, nearAlpha, this.nowMs);
  }

  /** What is on screen follows the season first; the far map, when only the minimap shows it, takes its time and holds up nothing. */
  private recolor(world: World, view: FrameView): void {
    const { nearAlpha, midAlpha } = this;
    const start = performance.now();
    const calm = start + SEASON_LOOK.budgetMs;
    const urgent = start + SEASON_LOOK.urgentMs;
    const near = nearAlpha === 0 || this.near.recolor(world, view, calm, urgent);
    const mid = nearAlpha === 1 || midAlpha === 0 || this.mid.recolor(world, view, calm, urgent);
    const far = this.far.recolor(world, midAlpha < 1 ? calm : performance.now() + SEASON_LOOK.mapMs);
    if (this.sim) this.look.update(this.sim.tick, this.sim.seasons.line, view.dtMs, near && mid && (midAlpha === 1 || far));
  }

  /** How far the near tier has faded in; trees and creatures fade with it. */
  get nearAlpha(): number {
    return this.nearBlend.share;
  }

  /** The same for the middle tier. */
  get midAlpha(): number {
    return this.midBlend.share;
  }

  /** Chunk tier whose foam is on screen, or null when the coast is too far away for it. */
  foamTier(zoom: number): ChunkTier | null {
    return zoom >= near ? this.near : zoom >= mid ? this.mid : null;
  }

  private drawFar(ctx: CanvasRenderingContext2D, view: FrameView): void {
    const w = view.x1 - view.x0;
    const h = view.y1 - view.y0;
    if (w <= 0 || h <= 0) return;
    const left = Math.round(view.ox + view.x0 * view.ppt);
    const top = Math.round(view.oy + view.y0 * view.ppt);
    const right = Math.round(view.ox + view.x1 * view.ppt);
    const bottom = Math.round(view.oy + view.y1 * view.ppt);
    ctx.drawImage(this.far.canvas, view.x0, view.y0, w, h, left, top, right - left, bottom - top);
  }
}
