import { CREATURE_LOOK, DEAD_WALK, ECOLOGY, FIRST_RACE, HAND, isPerson, JOB, NP_NEAR, SHOW, STEP, THINK_EVERY, TICKS_PER_SECOND, UNDEAD, WATER, yearsToTicks } from '../engine/config';
import { HORSE } from '../transport/Herd';
import type { Sim } from '../engine/Sim';
import { bannerOf } from '../civ/Kingdoms';
import { TRAINING } from '../civ/trades/soldier';
import { metalOn, stageOf } from '../folk/Guise';
import { suffers } from '../plague/Illness';
import { ACTION, FLAG, STATE } from '../sim/Creatures';
import { MATURITY, RUN, SWIMS } from '../sim/Kinds';
import { drawFlameAt } from './FireLayer';
import type { Newborn } from './Fx';
import { WORK } from './art/people';
import { FRAME } from './art/poses';
import { drawMarkers } from './Markers';
import type { FrameView } from './Renderer';
import { LOOK, SPARK, sprites } from './Sprites';
import { iced } from './Tint';

/** Native pixels from the ground to the feet of a rider. */
export const SADDLE = 4;

/** Room above and below the view for tall, flying and swimming animals (tiles). */
const MARGIN = 3;
const FISH = SWIMS.indexOf(1);
const CARCASS_TICKS = yearsToTicks(ECOLOGY.carcassYears);
const GRAVE_TICKS = yearsToTicks(ECOLOGY.graveYears);

/**
 * Draws the animals. Once per frame all visible ones are placed between their last two ticks and
 * sorted into half rows by counting; the entity layer then draws them between the trees.
 */
export class Herds {
  /** Animals in view in the last frame. */
  drawn = 0;
  /** Slots drawn elsewhere: fish in the middle of a leap. */
  readonly hidden: number[] = [];
  /** Slots of the one with a bright outline, and of the one in the hand, drawn above all others. */
  halo = -1;
  held = -1;
  /** Those who have just appeared flash white. */
  newborn: readonly Newborn[] = [];
  /** Slot and interpolated position of everybody in view; `order` lists them by half rows. */
  private slots = new Int32Array(0);
  private px = new Float32Array(0);
  private py = new Float32Array(0);
  private order = new Int32Array(0);
  private heads = new Int32Array(0);
  private firstRow = 0;
  private rows = 0;

  /** Finds and sorts the animals in view. */
  collect(sim: Sim, view: FrameView): void {
    const { pool } = sim.animals;
    const { count, alive, state, x, y, prevX, prevY } = pool;
    if (this.slots.length < count) {
      this.slots = new Int32Array(pool.capacity);
      this.order = new Int32Array(pool.capacity);
      this.px = new Float32Array(pool.capacity);
      this.py = new Float32Array(pool.capacity);
    }
    this.firstRow = (view.y0 - MARGIN) * 2;
    this.rows = (view.y1 - view.y0 + MARGIN * 2) * 2;
    if (this.heads.length < this.rows + 2) this.heads = new Int32Array(this.rows * 2);
    const { slots, px, py, heads, order, firstRow, rows } = this;
    heads.fill(0);
    const x0 = view.x0 - MARGIN;
    const x1 = view.x1 + MARGIN;
    let n = 0;
    for (let i = 0; i < count; i++) {
      if (alive[i] === 0 || state[i] === STATE.indoors) continue;
      const cx = prevX[i] + (x[i] - prevX[i]) * view.alpha;
      if (cx < x0 || cx > x1) continue;
      const cy = prevY[i] + (y[i] - prevY[i]) * view.alpha;
      const row = Math.floor(cy * 2) - firstRow;
      if (row < 0 || row >= rows) continue;
      slots[n] = i;
      px[n] = cx;
      py[n++] = cy;
      heads[row + 1]++;
    }
    for (let k = 1; k <= rows; k++) heads[k] += heads[k - 1];
    for (let k = 0; k < n; k++) order[heads[Math.floor(py[k] * 2) - firstRow]++] = k;
    // Every head now points to the start of the next row; shift them back.
    for (let k = rows; k > 0; k--) heads[k] = heads[k - 1];
    heads[0] = 0;
    this.drawn = n;
  }

  /** Fish are under the surface and shadows on the ground: both below everything that stands. */
  drawGround(ctx: CanvasRenderingContext2D, sim: Sim, view: FrameView): void {
    const { pool } = sim.animals;
    const { slots, px, py, drawn, hidden } = this;
    const { atlas } = sprites();
    const solid = ctx.globalAlpha;
    for (let k = 0; k < drawn; k++) {
      const i = slots[k];
      const kind = pool.species[i];
      if (SWIMS[kind] === 1) {
        if (pool.state[i] === STATE.airborne || hidden.includes(i)) continue;
        const at = sim.world.at(px[k], py[k]);
        if (at >= 0 && iced(sim.world, at)) continue;
        ctx.globalAlpha = solid * CREATURE_LOOK.fishAlpha;
        atlas.draw(ctx, view, this.look(sim, view, i), px[k], py[k] + 0.2);
        ctx.globalAlpha = solid;
        continue;
      }
      const size = CREATURE_LOOK.shadow[kind];
      const z = pool.prevZ[i] + (pool.z[i] - pool.prevZ[i]) * view.alpha;
      if (size < 0 || pool.state[i] === STATE.swim) continue;
      const young = pool.age[i] < MATURITY[kind] ? 1 : 0;
      if (z > 0.05) ctx.globalAlpha = solid * Math.max(0.25, 1 - z / CREATURE_LOOK.shadowFade);
      if (pool.hero[i] !== 0) atlas.draw(ctx, view, sprites().glory, px[k], py[k]);
      atlas.draw(ctx, view, sprites().shadow(Math.max(0, size - young - (z > 2 ? 1 : 0))), px[k], py[k]);
      ctx.globalAlpha = solid;
    }
  }

  /** Seen from above: every creature in view as a small marker. */
  drawMarkers(ctx: CanvasRenderingContext2D, sim: Sim, view: FrameView, outline: number): void {
    drawMarkers(ctx, sim, view, { slots: this.slots, px: this.px, py: this.py, count: this.drawn }, outline);
  }

  /** Everybody whose feet are in this half row (tile row × 2, plus 1 for the southern half). */
  drawRow(ctx: CanvasRenderingContext2D, sim: Sim, view: FrameView, half: number): void {
    const row = half - this.firstRow;
    if (row < 0 || row >= this.rows) return;
    const { heads, order, slots } = this;
    for (let n = heads[row]; n < heads[row + 1]; n++) {
      const k = order[n];
      const i = slots[k];
      if (i === this.held || (SWIMS[sim.animals.pool.species[i]] === 1 && sim.animals.pool.state[i] !== STATE.airborne)) continue;
      this.drawOne(ctx, sim, view, i, this.px[k], this.py[k]);
    }
  }

  private isNew(i: number): boolean {
    for (const { slot } of this.newborn) if (slot === i) return true;
    return false;
  }

  /** What the Divine Hand carries is in front of everything. */
  drawHeld(ctx: CanvasRenderingContext2D, sim: Sim, view: FrameView): void {
    const { held } = this;
    const { pool } = sim.animals;
    if (held < 0 || pool.alive[held] === 0) return;
    sprites().atlas.draw(ctx, view, this.look(sim, view, held), pool.x[held], pool.y[held] - pool.z[held] + 0.3);
  }

  /** Pale copies behind something that flies fast. */
  private drawStreaks(ctx: CanvasRenderingContext2D, sim: Sim, view: FrameView, i: number, x: number, y: number, id: number): void {
    const { vx, vy, vz } = sim.animals.pool;
    if (vx[i] * vx[i] + vy[i] * vy[i] < HAND.streak * HAND.streak) return;
    const solid = ctx.globalAlpha;
    for (let k = SHOW.streaks; k > 0; k--) {
      const back = k * SHOW.streakGap;
      ctx.globalAlpha = solid * (0.34 - k * 0.08);
      sprites().atlas.draw(ctx, view, id, x - vx[i] * back, y - (vy[i] - vz[i]) * back);
    }
    ctx.globalAlpha = solid;
  }

  private drawOne(ctx: CanvasRenderingContext2D, sim: Sim, view: FrameView, i: number, x: number, y: number): void {
    const { pool } = sim.animals;
    const { atlas } = sprites();
    const state = pool.state[i];
    const id = this.look(sim, view, i);
    const z = pool.prevZ[i] + (pool.z[i] - pool.prevZ[i]) * view.alpha;
    if (state === STATE.dead) {
      const left = (pool.until[i] - sim.tick) / (pool.species[i] < FIRST_RACE ? CARCASS_TICKS : GRAVE_TICKS);
      const solid = ctx.globalAlpha;
      ctx.globalAlpha = solid * Math.min(1, Math.max(0.15, left / CREATURE_LOOK.carcassFade));
      atlas.draw(ctx, view, id, x, y - z);
      ctx.globalAlpha = solid;
      return;
    }
    if (z > 0) {
      this.drawStreaks(ctx, sim, view, i, x, y - z + 0.3, id);
      atlas.draw(ctx, view, id, x, y - z + 0.3);
      return;
    }
    const tile = sim.world.at(x, y);
    const water = tile < 0 || iced(sim.world, tile) ? WATER.none : sim.world.water[tile];
    if (state === STATE.swim) atlas.drawSunk(ctx, view, id, x, y, Math.round(atlas.h[id] * CREATURE_LOOK.swimDepth));
    else if (water !== WATER.none) atlas.drawSunk(ctx, view, id, x, y, CREATURE_LOOK.wadeDepth);
    else if (pool.species[i] === UNDEAD && state === STATE.sleep) atlas.drawSunk(ctx, view, id, x, y, Math.round(atlas.h[id] * Math.max(0, (pool.until[i] - sim.tick - view.alpha) / DEAD_WALK.climb)));
    else if (!isPerson(pool.species[i]) || state === STATE.sleep) {
      // The horse stands beside its rider until the morning.
      if (pool.mount[i] !== 0) atlas.draw(ctx, view, sprites().creature(HORSE, 0, pool.mount[i] - 1, FRAME.idle, 0, LOOK.plain), x + 1.1, y);
      atlas.draw(ctx, view, id, x, y);
    }
    else this.drawPerson(ctx, sim, view, i, x, y, id);
    if (pool.mad[i] > sim.tick) this.drawHaze(ctx, view, i, x, y - atlas.h[id] / NP_NEAR);
    if (state === STATE.dizzy) this.drawStars(ctx, view, i, x, y - atlas.h[id] / NP_NEAR);
    if ((pool.flags[i] & FLAG.burning) !== 0) drawFlameAt(ctx, view, x, y, i);
  }

  /** A body with what it holds and carries. */
  private drawPerson(ctx: CanvasRenderingContext2D, sim: Sim, view: FrameView, i: number, x: number, y: number, id: number): void {
    const { pool } = sim.animals;
    const { atlas, gear } = sprites();
    const frame = this.frame(sim, view, i);
    const age = stageOf(pool, i);
    const metal = metalOn(sim, i);
    // Envoys carry the colors of their kingdom.
    const leads = pool.errand[i] !== 0 || pool.post[i] === 1 || pool.raid[i] !== 0 && sim.raids.get(pool.raid[i])?.leader === pool.handle(i);
    // Riders sit behind the neck of their horse; its body hides their legs.
    const rides = pool.mount[i] !== 0;
    if (rides) y -= SADDLE / NP_NEAR;
    gear.draw(ctx, view, pool, i, age, frame, metal, x, y, true, leads);
    atlas.draw(ctx, view, id, x, y);
    gear.draw(ctx, view, pool, i, age, frame, metal, x, y, false, leads);
    if (!rides) return;
    const left = (pool.flags[i] & FLAG.left) !== 0 ? 1 : 0;
    const step = frame >= FRAME.walk && frame < FRAME.eat ? frame : FRAME.idle;
    atlas.draw(ctx, view, sprites().creature(HORSE, 0, pool.mount[i] - 1, step, left, i === this.halo ? LOOK.halo : LOOK.plain), x, y + SADDLE / NP_NEAR);
  }

  /** The picture of a creature at this moment. */
  look(sim: Sim, view: FrameView, i: number): number {
    const { pool } = sim.animals;
    const kind = pool.species[i];
    const young = pool.age[i] < MATURITY[kind] ? 1 : 0;
    const left = (pool.flags[i] & FLAG.left) !== 0 ? 1 : 0;
    const hit = pool.hurtAt[i] > 0 && sim.tick - pool.hurtAt[i] < CREATURE_LOOK.flash;
    const look = hit || (this.newborn.length > 0 && this.isNew(i)) ? LOOK.flash : i === this.halo ? LOOK.halo : LOOK.plain;
    const frame = this.frame(sim, view, i);
    if (kind < FIRST_RACE) return sprites().creature(kind, young, pool.variant[i], frame, left, look);
    if (kind === UNDEAD) return sprites().wardrobe.risen(pool.variant[i], pool.flags[i] & FLAG.female, frame, left, look);
    return sprites().wardrobe.person(kind, stageOf(pool, i), pool.flags[i] & FLAG.female, pool.variant[i], bannerOf(sim, i), frame, left, look, suffers(pool, i, sim.tick) ? 1 : 0);
  }

  private frame(sim: Sim, view: FrameView, i: number): number {
    const { pool } = sim.animals;
    // Seconds of world time: a paused world holds its breath. Everybody has an own rhythm.
    const time = (sim.tick + view.alpha) / TICKS_PER_SECOND + i * 0.37;
    switch (pool.state[i]) {
      case STATE.sleep:
      case STATE.hibernate:
        return FRAME.sleep;
      case STATE.dead:
        return FRAME.fallen;
      case STATE.eat:
      case STATE.dine:
        return FRAME.eat + (Math.floor(time / CREATURE_LOOK.chewSeconds) & 1);
      case STATE.airborne: {
        const turn = Math.floor(time * CREATURE_LOOK.tumblesPerSecond * 4) & 3;
        return turn === 0 ? FRAME.idle : FRAME.tipped + turn - 1;
      }
      case STATE.fight:
        if (pool.vx[i] !== 0 || pool.vy[i] !== 0) break;
        if (isPerson(pool.species[i]) && sprites().gear.aims(pool, i)) return WORK.aim;
        return time % CREATURE_LOOK.blow < CREATURE_LOOK.blow * 0.55 ? WORK.raise : WORK.strike;
      case STATE.work: {
        const busy = pool.step[i] === STEP.labor || pool.action[i] === ACTION.quench;
        if (!busy || pool.vx[i] !== 0 || pool.vy[i] !== 0) break;
        // Guards at their post stand still, and so do those who only listen.
        if (pool.job[i] === JOB.ruler || (pool.job[i] === JOB.soldier && pool.raid[i] === 0 && pool.spot[i] !== TRAINING)) break;
        if (sprites().gear.aims(pool, i)) return WORK.aim;
        // The tool comes down in the moment when the work gets done.
        const since = (sim.tick + i) % THINK_EVERY;
        return since < CREATURE_LOOK.strokeTicks ? WORK.strike : WORK.raise;
      }
      case STATE.held:
        return FRAME.run + (Math.floor(time * 9) & 1) * 2;
      default:
    }
    const { steps, runCadence, runFrom, breath } = CREATURE_LOOK;
    const speed = Math.sqrt(pool.vx[i] * pool.vx[i] + pool.vy[i] * pool.vy[i]);
    if (speed > RUN[pool.species[i]] * runFrom) return FRAME.run + (Math.floor(pool.animPhase[i] * steps * runCadence) & (steps - 1));
    if (speed > 0.12 || pool.species[i] === FISH) return FRAME.walk + (Math.floor(pool.animPhase[i] * steps) & (steps - 1));
    return Math.floor((time / breath) * 2) & 1 ? FRAME.breathe : FRAME.idle;
  }

  /** A spiral that turns over the head of somebody who has lost their mind. */
  private drawHaze(ctx: CanvasRenderingContext2D, view: FrameView, i: number, x: number, y: number): void {
    const store = sprites();
    for (let k = 0; k < 7; k++) {
      const a = k * 1.15 - view.time * 5 + i;
      const r = 0.07 + k * 0.075;
      store.atlas.draw(ctx, view, store.spark(k > 3 ? SPARK.bigHaze : SPARK.haze), x + Math.cos(a) * r, y - 0.2 + Math.sin(a) * r * 0.55);
    }
  }

  /** Three stars circling above a dazed head. */
  private drawStars(ctx: CanvasRenderingContext2D, view: FrameView, i: number, x: number, y: number): void {
    const store = sprites();
    for (let k = 0; k < 3; k++) {
      const a = view.time * 6 + i + (k * Math.PI * 2) / 3;
      const id = store.spark(Math.sin(a) > 0 ? SPARK.bigStar : SPARK.star);
      store.atlas.draw(ctx, view, id, x + Math.cos(a) * 0.4, y + Math.sin(a) * 0.14);
    }
  }
}
