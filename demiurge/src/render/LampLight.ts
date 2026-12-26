import { LAMPS, NP_MID, NP_NEAR } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { type DayClock, WATCH } from './DayClock';
import { LampFlames } from './LampFlames';
import { Lamps } from './Lamps';
import { FarLamps, LampTier, type LampPicture } from './LampTier';
import type { FrameView } from './Renderer';
import type { Terrain } from './Terrain';

/** The lamps of the world at the three resolutions of the ground. They fade into each other as it does. */
export class LampLight {
  readonly lamps = new Lamps();
  readonly near: LampTier;
  readonly mid: LampTier;
  private readonly far: FarLamps;
  private readonly flames = new LampFlames(this.lamps);
  /** Hour at which all lamps were last looked at: a jump of the clock lights them at once. */
  private watch = -1;
  private kept = false;

  constructor(
    private readonly terrain: Terrain,
    private readonly clock: DayClock,
  ) {
    const { foliage } = terrain;
    this.near = new LampTier(NP_NEAR, foliage);
    this.mid = new LampTier(NP_MID, foliage);
    this.far = new FarLamps(foliage);
  }

  begin(sim: Sim | null): void {
    this.lamps.begin(sim?.world ?? null);
    this.near.begin();
    this.mid.begin();
    this.far.begin(sim?.world ?? null);
    this.watch = -1;
  }

  update(sim: Sim, view: FrameView): void {
    const { lamps, terrain } = this;
    const { watch } = this.clock;
    const { world } = sim;
    const step = (watch - this.watch + 4) % 4;
    const day = watch >= WATCH.day;
    const jumped = !day && (this.watch < 0 || (step > JUMP && step < 4 - JUMP));
    this.watch = watch;
    const start = performance.now();
    lamps.update(sim, watch, jumped);
    if (day) {
      // What was painted this night is not the light of the next one.
      if (this.kept) {
        this.near.begin();
        this.mid.begin();
      }
      this.kept = false;
    } else this.kept = true;
    const deadline = start + LAMPS.budgetMs;
    const urgent = start + LAMPS.holesMs;
    const { line } = terrain.look;
    const { nearAlpha, midAlpha } = terrain;
    if (midAlpha < 1 || day) this.far.update(world, lamps, line, jumped ? urgent : deadline);
    if (day) return;
    if (nearAlpha > 0) this.near.update(world, lamps, view, line, deadline, urgent);
    if (nearAlpha < 1 && midAlpha > 0) this.mid.update(world, lamps, view, line, deadline, urgent);
  }

  /** `strength` 0..1. What falls on the ground is laid over the darkness, what shines is added to the picture. */
  draw(ctx: CanvasRenderingContext2D, sim: Sim, view: FrameView, what: LampPicture, strength: number): void {
    if (this.clock.watch >= WATCH.day) return;
    const { nearAlpha, midAlpha } = this.terrain;
    const { world } = sim;
    if (midAlpha < 1) this.far.draw(ctx, view, what, strength * (1 - midAlpha) * (nearAlpha === 1 ? 0 : 1));
    if (nearAlpha < 1 && midAlpha > 0) this.mid.draw(ctx, world, view, what, strength * midAlpha * (1 - nearAlpha));
    if (nearAlpha > 0) this.near.draw(ctx, world, view, what, strength * nearAlpha);
  }

  drawFlames(ctx: CanvasRenderingContext2D, sim: Sim, view: FrameView, strength: number): void {
    const { nearAlpha } = this.terrain;
    if (nearAlpha > 0 && this.clock.watch < WATCH.day) this.flames.draw(ctx, sim.world, view, strength * nearAlpha);
  }
}

/** Parts of a day that the clock never moves on by itself between two frames. */
const JUMP = 0.2;
