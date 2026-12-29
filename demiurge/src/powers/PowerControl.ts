import { BRUSH, CLIME, LOOSE, POWER_SLOTS, PRESS, type StrokeSoundId } from '../engine/config';
import type { Game } from '../engine/Game';
import type { Sim } from '../engine/Sim';
import { cursorStyle } from '../render/Cursors';
import type { CursorId } from '../render/art/cursors';
import { Brush, type BrushShape } from './Brush';
import { Hand } from './Hand';
import { powerById, powersOf } from './PowerRegistry';
import { Stroke } from './Stroke';
import { CATEGORIES, type PowerCategory, type PowerCtx, type PowerDef, type Preview, type PreviewCtx, type StrokeSample } from './types';

/** The left button, or a finger. */
const PRIMARY = 1;
/** Buttons that drag the map: with a power in hand, and when the left one is free. */
const PAN = 6;
const PAN_ALL = 7;
/** Seconds a resting hand waits between two pieces of work. */
const REST = 0.05;
/** Milliseconds after which a brush that finds nothing to do falls silent. */
const QUIET_MS = 130;

/**
 * Turns the pointer into strokes: which power is chosen, what it would do under the cursor, and
 * when it does it. Runs once per frame on real time, so powers also work in a paused world.
 */
export class PowerControl {
  power: PowerDef = powerById('inspect');
  category: PowerCategory = 'terrain';
  readonly brush = new Brush();
  readonly preview: Preview = {
    shape: 'none', x: 0, y: 0, radius: 0, realm: 0, from: 0, toX: NaN, toY: NaN, tint: 'gold', valid: true, affects: null, ghost: null, halo: -1, held: -1, bears: false, path: new Float32Array(LOOSE.power.steps * 2), way: 0,
  };
  /** What can be heard of the stroke: the material, where, and how hard the brush works. */
  readonly noise: { sound: StrokeSoundId | null; x: number; level: number } = { sound: null, x: 0, level: 0 };
  /** Milliseconds since a power last did something. */
  idleMs = Infinity;

  private readonly stroke = new Stroke();
  private readonly hand = new Hand();
  private readonly sample: StrokeSample = { x: 0, y: 0, dt: 0, first: true, moved: false };
  private readonly delayed: Array<{ ms: number; run: () => void }> = [];
  private ctx: PreviewCtx | null = null;
  /** A stroke is going on; a finger is down but has not decided yet; this press moves the map. */
  private active = false;
  private pending = false;
  private panning = false;
  private lastX = 0;
  private lastY = 0;
  private restS = 0;
  private cursor: CursorId | null = null;

  constructor(
    private readonly g: Game,
    private readonly canvas: HTMLCanvasElement,
  ) {}

  /** A new world, or none. */
  begin(sim: Sim | null): void {
    this.active = this.pending = this.panning = false;
    this.delayed.length = 0;
    this.idleMs = Infinity;
    this.ctx = sim ? this.context(sim) : null;
    this.clearPreview();
  }

  select(id: string): void {
    if (this.power.id === id) return;
    this.end();
    this.power = powerById(id);
    if (this.ctx) this.ctx.pick = 0;
    this.g.publishSoon();
  }

  selectCategory(category: PowerCategory): void {
    this.category = category;
    this.g.publishSoon();
  }

  stepCategory(step: number): void {
    const at = CATEGORIES.findIndex(({ id }) => id === this.category);
    this.selectCategory(CATEGORIES[(at + step + CATEGORIES.length) % CATEGORIES.length].id);
  }

  selectSlot(slot: number): void {
    const power = powersOf(this.category)[Math.min(slot, POWER_SLOTS.length)];
    if (power) this.select(power.id);
    else this.g.audio.ui('deny');
  }

  setSize(size: number): void {
    this.brush.size = Math.min(BRUSH.max, Math.max(BRUSH.min, Math.round(size)));
    this.g.publishSoon();
  }

  /** One step on the scale of the power in hand: its brush, or its dial. */
  resize(step: number): void {
    const climes = this.power.dial ? this.g.sim?.climes : undefined;
    if (climes) this.setClimate(climes.wish + step);
    else this.setSize(this.brush.size + step);
  }

  /** Degrees by which the player wants the whole world to be warmer than it was made. */
  setClimate(degrees: number): void {
    const { most } = CLIME.slider;
    if (this.g.sim) this.g.sim.climes.wish = Math.min(most, Math.max(-most, Math.round(degrees)));
    this.g.publishSoon();
  }

  setStrength(strength: number): void {
    this.brush.strength = Math.min(BRUSH.maxStrength, Math.max(1, Math.round(strength)));
    this.g.publishSoon();
  }

  setShape(shape: BrushShape): void {
    this.brush.shape = shape;
    this.g.publishSoon();
  }

  /** Once per frame, before time moves. */
  update(dtMs: number): void {
    const { ctx } = this;
    const { gesture } = this.g.input;
    const { camera } = this.g.stage;
    this.idleMs += dtMs;
    if (!ctx || this.g.forward.active) {
      this.end();
      this.noise.sound = null;
      this.clearPreview();
      this.showCursor('pointer');
      return;
    }
    this.runDelayed(dtMs);
    ctx.zoom = camera.zoom;
    ctx.paused = this.g.loop.paused;
    ctx.pace = ctx.paused ? 1 : this.g.loop.speed;
    const x = camera.worldX(gesture.x);
    const y = camera.worldY(gesture.y);

    if (gesture.shared) this.end();
    else if ((gesture.pressed & PRIMARY) !== 0) this.press(ctx, camera.worldX(gesture.pressX), camera.worldY(gesture.pressY));
    if (this.pending) this.decide(ctx, x, y);
    if (this.active) this.work(ctx, x, y, Math.min(0.1, dtMs / 1000));
    if ((gesture.buttons & PRIMARY) === 0) this.lift(ctx, x, y);

    camera.panButtons = this.panning || this.power.id === 'inspect' ? PAN_ALL : PAN;
    this.noise.sound = this.active ? (this.power.sound ?? null) : null;
    this.noise.x = x;
    this.noise.level = this.idleMs < QUIET_MS ? 0.45 + (0.55 * this.brush.size) / BRUSH.max : 0;
    this.look(ctx, x, y);
  }

  /** Stops whatever the hand is doing. */
  end(): void {
    this.pending = this.panning = false;
    if (!this.active || !this.ctx) return;
    this.active = false;
    this.power.end?.(this.ctx);
  }

  private press(ctx: PreviewCtx, x: number, y: number): void {
    const { gesture } = this.g.input;
    this.end();
    // A finger may still become a pinch, a long press or a tap.
    if (gesture.touch || this.power.id === 'inspect') this.pending = true;
    else this.start(ctx, x, y);
  }

  /** What does this finger want? */
  private decide(ctx: PreviewCtx, x: number, y: number): void {
    const { gesture } = this.g.input;
    const { power } = this;
    const moved = gesture.travel > PRESS.slop;
    if (power.id === 'inspect' || power.input === 'click') {
      if (moved) {
        this.pending = false;
        this.panning = true;
      }
    } else if (moved || (power.steady && gesture.heldMs > PRESS.touchHoldMs)) {
      this.pending = false;
      const { camera } = this.g.stage;
      this.start(ctx, camera.worldX(gesture.pressX), camera.worldY(gesture.pressY));
      return;
    }
    if (!this.pending || !gesture.touch || gesture.heldMs < PRESS.longMs || (gesture.buttons & PRIMARY) === 0) return;
    this.pending = false;
    ctx.inspect(x, y);
  }

  /** The button is up: a tap does its work now, a stroke ends. */
  private lift(ctx: PreviewCtx, x: number, y: number): void {
    if (this.pending) {
      this.pending = false;
      this.start(ctx, x, y);
    }
    // The last stretch of a quick stroke, shorter than a step.
    if (this.active && this.power.input === 'paint' && (x !== this.lastX || y !== this.lastY)) {
      this.apply(ctx, x, y, BRUSH.sampleSeconds, false, true);
    }
    this.end();
  }

  private start(ctx: PreviewCtx, x: number, y: number): void {
    const { power, brush, stroke } = this;
    const { world } = ctx.s;
    brush.place(world, x, y);
    stroke.begin(world, x, y);
    const fits = power.canApply?.(ctx, x, y) ?? true;
    if (!fits) ctx.s.effects.sound('blip', x, y, 0.8);
    if (power.input === 'click') {
      if (fits) this.apply(ctx, x, y, BRUSH.sampleSeconds, true, false);
      return;
    }
    this.active = true;
    this.lastX = x;
    this.lastY = y;
    this.restS = 0;
    this.apply(ctx, x, y, BRUSH.sampleSeconds, true, false);
    // On nothing to grab, the hand takes hold of the map itself.
    if (power.input !== 'grab' || !this.hand.empty(ctx.s)) return;
    this.active = false;
    this.panning = true;
  }

  private work(ctx: PreviewCtx, x: number, y: number, dt: number): void {
    const { power, brush } = this;
    if (power.input !== 'paint') {
      const moved = x !== this.lastX || y !== this.lastY;
      this.lastX = x;
      this.lastY = y;
      this.apply(ctx, x, y, dt, false, moved);
      return;
    }
    const spacing = Math.max(1, brush.size * BRUSH.spacing);
    const distance = Math.hypot(x - this.lastX, y - this.lastY);
    const steps = Math.floor(distance / spacing);
    const stepX = distance > 0 ? ((x - this.lastX) * spacing) / distance : 0;
    const stepY = distance > 0 ? ((y - this.lastY) * spacing) / distance : 0;
    for (let k = 0; k < steps; k++) {
      this.lastX += stepX;
      this.lastY += stepY;
      this.apply(ctx, this.lastX, this.lastY, BRUSH.sampleSeconds, false, true);
    }
    this.restS = steps > 0 ? 0 : this.restS + dt;
    if (this.restS < REST || (!power.steady && distance === 0)) return;
    this.lastX = x;
    this.lastY = y;
    this.apply(ctx, x, y, this.restS, false, distance > 0);
    this.restS = 0;
  }

  private apply(ctx: PreviewCtx, x: number, y: number, dt: number, first: boolean, moved: boolean): void {
    const { sample } = this;
    this.brush.place(ctx.s.world, x, y);
    sample.x = x;
    sample.y = y;
    sample.dt = dt;
    sample.first = first;
    sample.moved = moved;
    this.power.apply(ctx, sample);
    if (first || moved) ctx.s.rescues.felt(ctx.s, this.power.id, x, y, this.brush.size / 2);
    this.idleMs = 0;
  }

  /** What the overlay shows, and the shape of the cursor. */
  private look(ctx: PreviewCtx, x: number, y: number): void {
    const { power, preview } = this;
    const { gesture } = this.g.input;
    this.clearPreview();
    const dragging = gesture.travel > PRESS.slop && (gesture.buttons & this.g.stage.camera.panButtons) !== 0;
    if (dragging) return this.showCursor('closed');
    if (!gesture.inside || (gesture.touch && gesture.buttons === 0)) return this.showCursor(power.cursor);
    this.brush.place(ctx.s.world, x, y);
    ctx.x = preview.x = x;
    ctx.y = preview.y = y;
    if (power.input === 'paint') {
      preview.x = this.brush.x;
      preview.y = this.brush.y;
    }
    preview.valid = power.canApply?.(ctx, x, y) ?? true;
    power.preview(ctx);
    if (power.input === 'grab') this.showCursor(preview.held >= 0 || preview.bears ? 'closed' : power.cursor);
    else this.showCursor(preview.valid ? power.cursor : 'denied');
  }

  private clearPreview(): void {
    const { preview } = this;
    preview.shape = 'none';
    preview.affects = null;
    preview.ghost = null;
    preview.halo = preview.held = -1;
    preview.bears = false;
    preview.way = 0;
    preview.realm = preview.from = 0;
    preview.toX = preview.toY = NaN;
    preview.valid = true;
  }

  private showCursor(id: CursorId): void {
    if (this.cursor === id) return;
    this.cursor = id;
    this.canvas.style.cursor = cursorStyle(id);
  }

  private runDelayed(dtMs: number): void {
    const { delayed } = this;
    for (let k = delayed.length - 1; k >= 0; k--) {
      delayed[k].ms -= dtMs;
      if (delayed[k].ms > 0) continue;
      const [{ run }] = delayed.splice(k, 1);
      run();
    }
  }

  private context(s: Sim): PreviewCtx {
    const base: PowerCtx = {
      s,
      brush: this.brush,
      stroke: this.stroke,
      hand: this.hand,
      zoom: 1,
      paused: false,
      pace: 1,
      pick: 0,
      say: (text, x, y, color = 'foam') => this.g.stage.fx.labels.add(text, x, y, color),
      later: (ms, run) => this.delayed.push({ ms, run }),
      inspect: (x, y) => this.g.selection.pick(s, x, y, this.g.stage.camera.zoom),
    };
    return Object.assign(base, { x: 0, y: 0, out: this.preview });
  }
}
