import { BOAT, SHIP_DEFS, BOAT_HARM, BOAT_LOOK, FISHING, GOOD, NP_NEAR, SAILING, secondsToTicks, THINK_EVERY } from '../engine/config';
import { bannerOf } from '../civ/Kingdoms';
import type { Sim } from '../engine/Sim';
import { stageOf } from '../folk/Guise';
import { AFLOAT, ORDER } from '../sea/Fleet';
import { mate } from '../sea/Crews';
import { FURLED, SINKING, SMALL } from './art/boats';
import { hullOf } from './art/boats/hulls';
import { RIGS, STROKES } from './art/boats/rigs';
import { SEATS, standAt } from './art/boats/seats';
import { NET_SIZES } from './art/boats/waters';
import { WORK } from './art/people';
import { FRAME } from './art/poses';
import { HEADINGS, SLANT } from './art/shipwright';
import { drawFlameAt } from './FireLayer';
import type { Fx } from './Fx';
import { ramp } from './Palette';
import { drawWhirls } from './Whirls';
import type { FrameView } from './Renderer';
import { LOOK, sprites } from './Sprites';
import { Wakes } from './Wakes';

const TURN = Math.PI * 2;
const SINKS = secondsToTicks(SAILING.sinks);
const HAUL = secondsToTicks(FISHING.haul);
/** Boats reach this many tiles beyond their middle; masts higher. */
const REACH = 4;
/** Rows of a body that disappear behind the side of the boat. */
const SITS = 4;
/** A sail in the sun. */
const SAIL = ramp('wool').hex[4];
const ROPE = ramp('bone').hex[2];

/** What a boat does with its sail right now. */
const RIG = { furled: 0, set: 1, rowed: 2 } as const;

/** All boats in view: hull, crew and sail between everything that stands, their wakes and nets below it, gulls above. */
export class Flotilla {
  /** Boats in view in the last frame. */
  drawn = 0;
  /** How dark it is, 0..1: lanterns burn and gulls sleep. */
  night = 0;
  readonly wakes = new Wakes();
  private readonly slots = new Int16Array(SAILING.most);
  private readonly px = new Float32Array(SAILING.most);
  private readonly py = new Float32Array(SAILING.most);
  private readonly dir = new Float32Array(SAILING.most);
  /** Heading shown, and how the yard is braced; both follow a little late, so that nothing flickers. */
  private readonly heading = new Int8Array(SAILING.most).fill(-1);
  private readonly brace = new Uint8Array(SAILING.most);
  private readonly order: number[] = [];
  private next = 0;
  private cried = 0;

  constructor(private readonly fx: Fx) {}

  begin(): void {
    this.wakes.begin();
    this.heading.fill(-1);
    this.drawn = this.cried = 0;
  }

  /** Finds the boats in view, places them between two ticks and lets them leave foam behind. */
  collect(sim: Sim, view: FrameView): void {
    const { fleet } = sim.boats;
    const { slots, px, py, dir, order, wakes } = this;
    wakes.clock += this.fx.dt;
    sprites().boathouse.spare = BOAT_LOOK.bake;
    let n = 0;
    order.length = 0;
    for (let b = 0; b < fleet.count; b++) {
      if (fleet.alive[b] === 0) {
        this.heading[b] = -1;
        continue;
      }
      const x = fleet.prevX[b] + (fleet.x[b] - fleet.prevX[b]) * view.alpha;
      const y = fleet.prevY[b] + (fleet.y[b] - fleet.prevY[b]) * view.alpha;
      const turn = Math.atan2(Math.sin(fleet.dir[b] - fleet.prevDir[b]), Math.cos(fleet.dir[b] - fleet.prevDir[b]));
      const to = fleet.prevDir[b] + turn * view.alpha;
      const { long, wide } = SHIP_DEFS[fleet.model[b]];
      if (fleet.state[b] > AFLOAT.slip) {
        const force = fleet.speed[b] > BOAT_LOOK.from ? Math.min(1, 0.45 + fleet.speed[b] * 0.28) : 0;
        wakes.trail(b, x - Math.cos(to) * long * 0.42, y - Math.sin(to) * long * 0.42 * SLANT, to, wide * 0.42, force);
      }
      if (x < view.x0 - REACH || x > view.x1 + REACH || y < view.y0 - REACH || y > view.y1 + REACH + 2) continue;
      slots[n] = b;
      px[n] = x;
      py[n] = y;
      dir[n] = to;
      this.face(b, to);
      order.push(n++);
    }
    order.sort((a, c) => py[a] - py[c]);
    this.drawn = n;
    this.next = 0;
  }

  /** What is not drawn yet comes a few frames later. */
  private lay(ctx: CanvasRenderingContext2D, view: FrameView, id: number, x: number, y: number): void {
    if (id >= 0) sprites().atlas.draw(ctx, view, id, x, y);
  }

  /** The picture changes only when the boat has clearly turned. */
  private face(b: number, dir: number): void {
    const at = (((dir / TURN) * HEADINGS) % HEADINGS + HEADINGS) % HEADINGS;
    const now = this.heading[b];
    const off = Math.abs(((at - now + HEADINGS * 1.5) % HEADINGS) - HEADINGS / 2);
    if (now < 0 || off > 0.62) this.heading[b] = Math.round(at) % HEADINGS;
  }

  /** Waves lift a boat by whole pixels. */
  private bob(view: FrameView, b: number): number {
    if (view.reduceMotion) return 0;
    const { clock } = this.wakes;
    return Math.round((Math.sin((clock * BOAT_LOOK.wave + b * 0.37) * TURN) * 0.8 + Math.sin(clock * 1.3 + b) * 0.35) * BOAT_LOOK.bob) / NP_NEAR;
  }

  private rigOf(sim: Sim, b: number, dir: number): number {
    const { fleet } = sim.boats;
    const state = fleet.state[b];
    if (state !== AFLOAT.sail) return state === AFLOAT.work && fleet.trip[b] !== ORDER.fish && fleet.trip[b] !== ORDER.trade ? RIG.set : RIG.furled;
    const { wind } = sim;
    // Against the wind they take the sail down and row.
    const ahead = (Math.cos(dir) * wind.x + Math.sin(dir) * wind.y) * wind.strength;
    if (fleet.speed[b] < 0.25) return RIG.furled;
    return ahead < -0.3 && RIGS[fleet.model[b]].oars > 0 ? RIG.rowed : RIG.set;
  }

  /** Which picture of the sail: braced to the side the wind blows to, full or fluttering. */
  private sailOf(sim: Sim, view: FrameView, b: number, dir: number, rig: number): number {
    const { clock } = this.wakes;
    const beat = view.reduceMotion ? 0 : Math.floor(clock * BOAT_LOOK.flap + b * 0.7);
    if (rig !== RIG.set) return FURLED + ((beat >> 1) & 1);
    const { wind } = sim;
    const side = -Math.sin(dir) * wind.x + Math.cos(dir) * wind.y;
    const now = this.brace[b];
    if (Math.abs(side) > 0.5) this.brace[b] = side > 0 ? 1 : 2;
    else if (now !== 0 && Math.abs(side) < 0.32) this.brace[b] = 0;
    const calm = wind.strength < 0.35;
    const ripple = view.reduceMotion ? 0 : calm ? 1 + ((beat >> 1) & 1) : beat % 7 < 5 ? 0 : 1 + (beat % 7) - 5;
    return this.brace[b] * 3 + ripple;
  }

  /** Below everything: foam, reflections, shadows and nets. */
  drawWater(ctx: CanvasRenderingContext2D, sim: Sim, view: FrameView): void {
    drawWhirls(ctx, sim, view, ctx.globalAlpha);
    this.wakes.draw(ctx, view);
    const { fleet } = sim.boats;
    const { boathouse } = sprites();
    const { slots, px, py, dir, drawn, heading } = this;
    const sway = view.reduceMotion ? 0 : 1 / NP_NEAR;
    for (let n = 0; n < drawn; n++) {
      const b = slots[n];
      const state = fleet.state[b];
      if (state === AFLOAT.slip || state === AFLOAT.sink || !this.swims(sim, px[n], py[n])) continue;
      const [model, race] = [fleet.model[b], fleet.race[b]];
      const rig = this.rigOf(sim, b, dir[n]);
      const beat = Math.floor(this.wakes.clock * 1.6 + b);
      this.lay(ctx, view, boathouse.mirror(model, race, fleet.color[b], heading[b], rig === RIG.set), px[n] + (beat & 1) * sway, py[n]);
      const runs = fleet.speed[b] > BOAT_LOOK.from * 1.6;
      this.lay(ctx, view, boathouse.foam(model, race, heading[b], (runs ? 0 : 2) + (view.reduceMotion ? 0 : Math.floor(this.wakes.clock * (runs ? 6 : 1.2) + b) & 1)), px[n], py[n]);
      if (state === AFLOAT.work && fleet.trip[b] === ORDER.fish) this.drawNet(ctx, view, sim, b, px[n], py[n], dir[n]);
    }
  }

  private swims(sim: Sim, x: number, y: number): boolean {
    const tile = sim.world.at(x, y);
    return tile >= 0 && sim.world.water[tile] !== 0;
  }

  /** It flies out, opens, drifts, and is drawn in again. */
  private drawNet(ctx: CanvasRenderingContext2D, view: FrameView, sim: Sim, b: number, x: number, y: number, dir: number): void {
    const { fleet } = sim.boats;
    const { boathouse } = sprites();
    const t = 1 - Math.max(0, fleet.until[b] - sim.tick - view.alpha) / HAUL;
    const size = t < 0.06 ? 0 : t < 0.14 ? 1 : t < 0.72 ? NET_SIZES - 1 : t < 0.86 ? 1 : 0;
    const away = 1.35 + (t < 0.14 ? t * 6 : t < 0.7 ? 0.84 : Math.max(0, 0.84 - (t - 0.7) * 2.8));
    const [nx, ny] = [x - Math.cos(dir) * away, y - Math.sin(dir) * away * SLANT];
    this.lay(ctx, view, boathouse.net(size, view.reduceMotion ? 0 : Math.floor(this.wakes.clock * 2.2 + b)), nx, ny);
    // The rope from the stern.
    const px = Math.max(1, Math.round(view.ppt / NP_NEAR));
    ctx.fillStyle = ROPE;
    for (let k = 0; k <= 6; k++) {
      const s = 0.95 + ((away - 0.95 - (size * 3) / NP_NEAR) * k) / 6;
      ctx.fillRect(Math.round(view.ox + (x - Math.cos(dir) * s) * view.ppt), Math.round(view.oy + (y - Math.sin(dir) * s * SLANT) * view.ppt), px, px);
    }
  }

  /** The boats whose middle lies in rows up to this one. */
  drawRow(ctx: CanvasRenderingContext2D, sim: Sim, view: FrameView, y: number): void {
    const { order, py, drawn } = this;
    while (this.next < drawn && py[order[this.next]] < y + 1) this.drawOne(ctx, sim, view, order[this.next++]);
  }

  private drawOne(ctx: CanvasRenderingContext2D, sim: Sim, view: FrameView, n: number): void {
    const { fleet } = sim.boats;
    const { boathouse } = sprites();
    const b = this.slots[n];
    const [x, model, race, color, heading, state] = [this.px[n], fleet.model[b], fleet.race[b], fleet.color[b], this.heading[b], fleet.state[b]];
    if (state === AFLOAT.slip) return this.lay(ctx, view, boathouse.slip(model, race, color, heading, fleet.work[b], this.swims(sim, x, this.py[n])), x, this.py[n]);
    if (state === AFLOAT.sink) return this.drawSinking(ctx, sim, view, b, x, this.py[n]);
    const y = this.py[n] + this.bob(view, b);
    const dir = this.dir[n];
    const rig = this.rigOf(sim, b, dir);
    const worn = fleet.health[b] < BOAT_HARM.worn;
    this.lay(ctx, view, boathouse.hull(model, race, color, heading, worn), x, y);
    if (fleet.kind[b] === BOAT.fisher && fleet.good[b] === GOOD.fish && fleet.load[b] > SHIP_DEFS[model].hold * 0.12) this.lay(ctx, view, boathouse.load(race, heading, fleet.load[b] > SHIP_DEFS[model].hold * 0.5 ? 1 : 0), x, y);
    const angle = (heading * TURN) / HEADINGS;
    const south = Math.sin(angle);
    const mast = RIGS[model].at * south;
    if (fleet.crew[b] > 0) this.drawCrew(ctx, sim, view, b, x, y, angle, mast, false);
    // Ashes hang from the yard of a boat that has burnt long enough.
    if (fleet.burning[b] === 0 || fleet.health[b] > BOAT_HARM.retreat) this.lay(ctx, view, boathouse.sail(model, race, color, heading, this.sailOf(sim, view, b, dir, rig)), x, y);
    if (fleet.crew[b] > 0) this.drawCrew(ctx, sim, view, b, x, y, angle, mast, true);
    if (rig === RIG.rowed) this.lay(ctx, view, boathouse.oars(model, race, heading, view.reduceMotion ? 0 : Math.floor(this.wakes.clock * 3 + b * 0.4) % STROKES), x, y);
    if (fleet.burning[b] !== 0) this.drawFire(ctx, view, b, model, x, y, angle);
  }

  /** Those on this side of the mast, or on the other. */
  private drawCrew(ctx: CanvasRenderingContext2D, sim: Sim, view: FrameView, b: number, x: number, y: number, angle: number, mast: number, front: boolean): void {
    const { fleet } = sim.boats;
    const { pool } = sim.animals;
    const { atlas, wardrobe } = sprites();
    const model = fleet.model[b];
    const seats = SEATS[model];
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const fishes = fleet.state[b] === AFLOAT.work && fleet.trip[b] === ORDER.fish;
    const pulls = fishes && fleet.until[b] - sim.tick < HAUL * 0.3;
    for (let seat = 0; seat < Math.min(fleet.crew[b], seats.length); seat++) {
      const [u, v] = seats[seat];
      const deep = u * sin + v * cos;
      if (deep >= mast !== front) continue;
      const i = mate(sim, b, seat);
      if (i < 0) continue;
      const beat = (sim.tick + view.alpha + i * 7) / THINK_EVERY;
      const frame = pulls ? (Math.floor(beat) & 1 ? WORK.strike : WORK.raise) : Math.floor(beat / 1.6) & 1 ? FRAME.breathe : FRAME.idle;
      // With the net out they look astern.
      const left = cos < -0.05 !== fishes ? 1 : 0;
      const id = wardrobe.person(pool.species[i], stageOf(pool, i), pool.flags[i] & 1, pool.variant[i], bannerOf(sim, i), frame, left, LOOK.plain);
      atlas.drawSunk(ctx, view, id, x + (u * cos - v * sin) / NP_NEAR, y + (deep * SLANT - standAt(model, seat)) / NP_NEAR, SITS);
    }
  }

  private drawFire(ctx: CanvasRenderingContext2D, view: FrameView, b: number, model: number, x: number, y: number, angle: number): void {
    const { long, high } = hullOf(model, 0);
    const flames = SHIP_DEFS[model].room + SHIP_DEFS[model].crew[1] < 3 ? 2 : 4;
    for (let k = 0; k < flames; k++) {
      const u = long * (-0.55 + (1.1 * k) / (flames - 1));
      drawFlameAt(ctx, view, x + (u * Math.cos(angle)) / NP_NEAR, y + (u * Math.sin(angle) * SLANT - high + 4) / NP_NEAR, b * 3 + k * 5);
    }
  }

  private drawSinking(ctx: CanvasRenderingContext2D, sim: Sim, view: FrameView, b: number, x: number, y: number): void {
    const { fleet } = sim.boats;
    const { boathouse } = sprites();
    const t = Math.min(1, (sim.tick + view.alpha - fleet.since[b]) / SINKS);
    const frame = Math.min(SINKING - 1, Math.floor(t * SINKING));
    this.lay(ctx, view, boathouse.foam(fleet.model[b], fleet.race[b], this.heading[b], Math.floor(this.wakes.clock * 6) & 1), x, y);
    this.lay(ctx, view, boathouse.sinking(fleet.model[b], fleet.race[b], fleet.color[b], this.heading[b], frame), x, y);
  }

  /** Seen from above: small hulls with their sails, and from very far a bright spot. `near` = share of the hulls, 0..1. */
  drawMarks(ctx: CanvasRenderingContext2D, sim: Sim, view: FrameView, near: number): void {
    const { slots, px, py, dir, order, heading } = this;
    const { fleet } = sim.boats;
    const { atlas, boathouse } = sprites();
    const solid = ctx.globalAlpha;
    if (near < 1) drawWhirls(ctx, sim, view, solid * (1 - near));
    if (near > 0) {
      ctx.globalAlpha = solid * near;
      this.wakes.draw(ctx, view);
      const scale = view.ppt / (NP_NEAR * SMALL);
      for (const n of order) {
        const b = slots[n];
        if (fleet.state[b] === AFLOAT.slip || fleet.state[b] === AFLOAT.sink) continue;
        const id = boathouse.small(fleet.model[b], fleet.race[b], fleet.color[b], heading[b], this.rigOf(sim, b, dir[n]) !== RIG.furled);
        atlas.stamp(ctx, id, Math.round(view.ox + px[n] * view.ppt) / scale, Math.round(view.oy + py[n] * view.ppt) / scale, scale);
      }
    }
    if (near < 1) {
      ctx.globalAlpha = solid * (1 - near);
      ctx.fillStyle = SAIL;
      const size = Math.max(1, Math.round(view.scale * 1.5));
      for (const n of order) if (fleet.state[slots[n]] > AFLOAT.launch) ctx.fillRect(Math.round(view.ox + px[n] * view.ppt), Math.round(view.oy + py[n] * view.ppt), size, size);
    }
    ctx.globalAlpha = solid;
  }

  /** By night every crew hangs a lantern at the mast. */
  drawLights(ctx: CanvasRenderingContext2D, sim: Sim, view: FrameView, alpha: number): void {
    if (this.drawn === 0 || this.night <= 0) return;
    const { fleet } = sim.boats;
    const { glow } = this.fx;
    glow.open(ctx);
    for (let n = 0; n < this.drawn; n++) {
      const b = this.slots[n];
      if (fleet.crew[b] === 0 || fleet.state[b] < AFLOAT.boarding || fleet.state[b] === AFLOAT.sink) continue;
      const flicker = 0.88 + 0.12 * Math.sin(view.time * 6 + b * 2.3);
      glow.draw(ctx, view, 'glow', this.px[n], this.py[n] - 0.9, BOAT_LOOK.lantern, BOAT_LOOK.shine * flicker * this.night * alpha);
    }
    glow.close(ctx);
  }

  /** Gulls circle over boats that have fish, dive for what falls from the net, and cry. */
  drawAir(ctx: CanvasRenderingContext2D, sim: Sim, view: FrameView): void {
    if (this.night > 0.5) return;
    const { fleet } = sim.boats;
    const { atlas, boathouse } = sprites();
    const { clock } = this.wakes;
    const cry = Math.floor(clock / BOAT_LOOK.cry);
    let caller = -1;
    const solid = ctx.globalAlpha;
    for (let n = 0; n < this.drawn; n++) {
      const b = this.slots[n];
      if (fleet.kind[b] !== BOAT.fisher || fleet.state[b] === AFLOAT.sink) continue;
      const works = fleet.state[b] === AFLOAT.work;
      if (!works && fleet.load[b] < 4) continue;
      if (caller < 0 || ((cry + b) & 3) === 0) caller = n;
      const flock = works ? BOAT_LOOK.gulls : BOAT_LOOK.gulls - 1;
      const pulls = works ? Math.max(0, 1 - (fleet.until[b] - sim.tick) / (HAUL * 0.3)) : 0;
      for (let k = 0; k < flock; k++) {
        const a = clock * (0.9 + k * 0.17) * (k & 1 ? -1 : 1) + b * 1.9 + k * 2.4;
        const r = BOAT_LOOK.circle * (0.75 + 0.25 * Math.sin(clock * 0.7 + k * 2 + b));
        const back = works ? 1.9 : 1;
        const gx = this.px[n] - Math.cos(this.dir[n]) * back + Math.cos(a) * r;
        const gy = this.py[n] - Math.sin(this.dir[n]) * back + Math.sin(a) * r * 0.6;
        const dive = k === 0 ? Math.sin(Math.min(1, pulls) * Math.PI) : 0;
        const z = (2.4 + k * 0.5 + Math.sin(clock * 1.1 + k + b) * 0.35) * (1 - dive * 0.88);
        ctx.globalAlpha = solid * 0.4;
        atlas.draw(ctx, view, sprites().shadow(0), gx, gy);
        ctx.globalAlpha = solid;
        const glides = dive === 0 && Math.sin(clock * 0.9 + k * 1.7 + b) > -0.1;
        const west = -Math.sin(a) * (k & 1 ? -1 : 1) < 0 ? 1 : 0;
        this.lay(ctx, view, boathouse.gull(glides ? 3 : Math.floor(clock * 7 + k * 1.3) & 3, west), gx, gy - z);
      }
    }
    if (cry !== this.cried) {
      this.cried = cry;
      if (caller >= 0) this.fx.onSound('gull', this.px[caller], this.py[caller], 0.5, 0.92 + ((cry * 7) % 5) * 0.04);
    }
  }
}
