import { DRAGON, yearsToTicks } from '../engine/config';
import { hash01 } from '../engine/Rng';
import type { Sim } from '../engine/Sim';
import { isAlive, isFlying, MOOD, mouthX, mouthY, mouthZ, type Dragon } from '../dragon/Dragon';
import { hoardSize } from '../dragon/Lair';
import { BEATS, HEADINGS, type Pose } from './art/dragon';
import { RELICS } from './art/hoard';
import { dragonArt } from './DragonArt';
import type { Fx } from './Fx';
import type { LightSource } from './Glow';
import type { FrameView, RenderLayer } from './Renderer';
import type { Terrain } from './Terrain';

/** Tiles that a dragon reaches in every direction. */
const REACH = 8;
/** Years after which only bones are left. */
const ROTS = yearsToTicks(0.8);
const FEET = 0.9;

const headingOf = (dir: number): number => ((Math.round((dir / (Math.PI * 2)) * HEADINGS) % HEADINGS) + HEADINGS) % HEADINGS;
const seen = (view: FrameView, x: number, y: number, z: number): boolean => x > view.x0 - REACH && x < view.x1 + REACH && y > view.y0 - REACH && y - z < view.y1 + REACH;

/** What it looks like now. `heading` 0 for pictures that have only one direction. */
function poseOf(d: Dragon, now: number): { pose: Pose; heading: number } {
  if (d.mood === MOOD.dead) return { pose: { kind: now - d.moodAt > ROTS ? 'bones' : 'dead' }, heading: headingOf(d.dir) };
  if (d.mood === MOOD.fall) return { pose: { kind: 'dead' }, heading: headingOf(d.dir) };
  if (isFlying(d)) return { pose: { kind: 'fly', beat: Math.floor((d.beat % 1) * BEATS) }, heading: headingOf(d.dir) };
  if (d.mood === MOOD.rest) return { pose: { kind: 'sleep', beat: Math.floor((d.beat % 1) * 2) }, heading: 0 };
  return { pose: { kind: 'stand', beat: Math.floor((d.beat % 1) * 4), gape: now - d.breathes < 8 || now - d.hurtAt < 6 || (d.mood === MOOD.feast && Math.floor(d.beat * 2) % 2 === 0) }, heading: headingOf(d.dir) };
}

/** Lairs and their gold, on the ground below everybody. */
export function drawLairs(ctx: CanvasRenderingContext2D, sim: Sim, view: FrameView, size: number): void {
  for (const d of sim.dragons.list) {
    const { lairX: x, lairY: y } = d;
    if (!d.settled || !seen(view, x, y, 0)) continue;
    const gold = hoardSize(d.hoard);
    if (gold > 0) dragonArt.put(ctx, view, dragonArt.hoard(gold, size), size, x, y);
    if (size > 1) continue;
    // More bones for every hundred meals, in the same places every time.
    const n = Math.min(12, 3 + Math.floor((d.beasts + d.people) / 6));
    for (let k = 0; k < n; k++) {
      const a = hash01(k, d.id, 1361) * Math.PI * 2;
      const r = DRAGON.lair.radius * (0.5 + 0.35 * hash01(k, d.id, 1367));
      dragonArt.put(ctx, view, dragonArt.relic(k % RELICS, size), size, x + Math.cos(a) * r, y + Math.sin(a) * r * 0.9);
    }
  }
}

/** Those on the ground whose feet stand in one row of tiles. */
export function drawGrounded(ctx: CanvasRenderingContext2D, sim: Sim, view: FrameView, row: number): void {
  for (const d of sim.dragons.list) if (!isFlying(d) && Math.floor(d.y + (d.mood >= MOOD.dead ? -1 : FEET)) === row && seen(view, d.x, d.y, d.z)) body(ctx, sim, view, d, 0);
}

function body(ctx: CanvasRenderingContext2D, sim: Sim, view: FrameView, d: Dragon, size: number): void {
  const { alpha } = view;
  const x = d.prevX + (d.x - d.prevX) * alpha;
  const y = d.prevY + (d.y - d.prevY) * alpha;
  const z = d.prevZ + (d.z - d.prevZ) * alpha;
  const { pose, heading } = poseOf(d, sim.tick);
  dragonArt.put(ctx, view, dragonArt.dragon(d.hide, pose, heading, size), size, x, y - z);
}

/** Dragons in the air, their shadows, and the light of their breath. */
export class DragonLayer implements RenderLayer, LightSource {
  readonly id = 'dragons';
  private sim: Sim | null = null;

  constructor(
    private readonly fx: Fx,
    private readonly terrain: Terrain,
  ) {}

  begin(sim: Sim | null): void {
    this.sim = sim;
  }

  draw(ctx: CanvasRenderingContext2D, view: FrameView): void {
    const { sim } = this;
    if (!sim || sim.dragons.list.length === 0) return;
    const near = this.terrain.nearAlpha;
    if (near < 1) {
      // From above there is no crowd that could stand before or behind them.
      const size = Math.max(1, dragonArt.sizeFor(view));
      ctx.globalAlpha = 1 - near;
      drawLairs(ctx, sim, view, size);
      for (const d of sim.dragons.list) if (!isFlying(d) && seen(view, d.x, d.y, d.z)) body(ctx, sim, view, d, size);
      this.flying(ctx, sim, view, size, 1 - near);
    }
    if (near > 0) this.flying(ctx, sim, view, 0, near);
    ctx.globalAlpha = 1;
  }

  private flying(ctx: CanvasRenderingContext2D, sim: Sim, view: FrameView, size: number, solid: number): void {
    for (const d of sim.dragons.list) {
      if (!isFlying(d) || !seen(view, d.x, d.y, d.z)) continue;
      const x = d.prevX + (d.x - d.prevX) * view.alpha;
      const y = d.prevY + (d.y - d.prevY) * view.alpha;
      const { pose, heading } = poseOf(d, sim.tick);
      // The higher it flies, the paler its shadow, and the farther it falls from it.
      ctx.globalAlpha = solid * Math.max(0.12, 0.4 - d.z * 0.02);
      dragonArt.put(ctx, view, dragonArt.shadow(pose, heading, size), size, x + d.z * 0.12, y + d.z * 0.06);
    }
    ctx.globalAlpha = solid;
    for (const d of sim.dragons.list) if (isFlying(d) && seen(view, d.x, d.y, d.z)) body(ctx, sim, view, d, size);
  }

  /** The mouth glows before the fire comes, and the flame lights the ground. */
  shine(ctx: CanvasRenderingContext2D, view: FrameView): void {
    const { sim } = this;
    if (!sim || sim.dragons.list.length === 0) return;
    const { glow } = this.fx;
    glow.open(ctx);
    for (const d of sim.dragons.list) {
      // Gold gleams in the dark.
      if (glow.falls && d.settled && hoardSize(d.hoard) > 0) glow.draw(ctx, view, 'gold', d.lairX, d.lairY, 2.2, 0.16);
      if (!isAlive(d) || sim.tick - d.breathes > 3 || !seen(view, d.x, d.y, d.z)) continue;
      const [x, y, z] = [mouthX(d), mouthY(d), mouthZ(d)];
      const beat = 0.85 + 0.15 * Math.sin(view.time * 41);
      glow.draw(ctx, view, 'ember', x, y - z, 1.6, 0.85 * beat);
      const half = DRAGON.breath.long * 0.55;
      glow.draw(ctx, view, 'ember', x + Math.cos(d.dir) * half, y + Math.sin(d.dir) * half, 5, 0.42 * beat);
      glow.draw(ctx, view, 'lava', x + Math.cos(d.dir) * half * 1.4, y + Math.sin(d.dir) * half * 1.4, 7, 0.22 * beat);
    }
    glow.close(ctx);
  }
}
