import { BANKS, DAMS, FORCES, SEA, SPATE, TICKS_PER_SECOND, WATER, WATERS } from '../engine/config';
import type { Rect, System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { DX, DY, NO_FLOW, type World } from '../world/World';
import { Banks } from './Banks';
import { Beds, letsIn } from './Beds';
import { Coast } from './Coast';
import { Dams } from './Dams';
import { sourceOf, type WaterSource } from './Origin';
import type { Push } from './Push';
import { Runoff } from './Runoff';
import { Shallow } from './Shallow';
import { Spate } from './Spate';

const SECONDS = WATERS.every / TICKS_PER_SECOND;

/**
 * Water where it does not stand or run on other days: rivers in spate, floods, waves of the sea and of lakes. The
 * everyday state is the zero, so a calm world costs nothing. What the ground cannot take comes down the slopes
 * (`Runoff`), runs on along the beds and over the land (`Shallow`), and seeps away.
 */
export class Waters implements System {
  readonly id = 'waters';
  readonly every = WATERS.every;
  beds!: Beds;
  runoff!: Runoff;
  flow!: Shallow;
  readonly dams = new Dams();
  readonly spate = new Spate();
  readonly banks = new Banks();
  private readonly coast = new Coast();
  /** Depth a little while ago: tells whether it rises or falls. */
  private lately = new Float32Array(0);
  /** `world.flood` when a tile was painted last. */
  private painted = new Uint8Array(0);
  /** Surface of the lakes before the last change of the land, 0 = none. */
  private former = new Float32Array(0);
  private world!: World;
  private runs = 0;
  /** Seconds since the water has moved, and looks at the list so far. */
  private due = 0;
  private seen = 0;
  /** Height units of water that have come in, and that have seeped away, dried up or calmed down. */
  given = 0;
  lost = 0;

  init({ world, kit }: Sim): void {
    this.world = world;
    this.beds = new Beds(world, () => kit.hydrology.riverThreshold());
    this.beds.survey();
    this.beds.finish();
    this.runoff = new Runoff(world, this.beds);
    this.flow = new Shallow(world, this.beds);
    this.lately = new Float32Array(world.size);
    this.painted = new Uint8Array(world.size);
    this.former = new Float32Array(world.size);
    for (let i = 0; i < world.size; i++) this.former[i] = world.isDeep(i) ? world.level[i] : 0;
    this.runs = this.given = this.lost = this.due = this.seen = 0;
    this.dams.clear();
    this.spate.clear();
    this.banks.clear();
    this.coast.survey(world);
  }

  /** Rivers, coasts or heights are not what they were. */
  onRegionEdited(_: Rect): void {
    this.release();
    this.beds.survey();
    this.flow.relearn();
    this.coast.survey(this.world);
  }

  /** A lake whose rim is gone, or lower, does not just vanish: what it held runs out. */
  private release(): void {
    const { world, former, flow } = this;
    const { size, water, height, level } = world;
    for (let i = 0; i < size; i++) {
      const was = former[i];
      const now = water[i] === WATER.lake ? level[i] : water[i] === WATER.ocean ? SEA : 0;
      former[i] = now;
      if (was <= SEA || water[i] === WATER.ocean) continue;
      const over = was - (now === 0 ? height[i] : now);
      if (over < WATERS.outburst) continue;
      flow.add(i, over);
      this.given += over;
    }
  }

  tick(s: Sim): void {
    const { flow, runoff } = this;
    this.runs++;
    if (this.beds.work()) runoff.rehome();
    if (runoff.waiting > 0 && this.runs % WATERS.arrives === 0) this.given += runoff.tick(flow, WATERS.every * WATERS.arrives);
    this.coast.tick(s, flow);
    if (s.tick % DAMS.every < WATERS.every) this.dams.tick(s);
    if (s.tick % BANKS.every < WATERS.every) this.banks.tick(s);
    if (flow.count === 0) return;
    if (this.runs % WATERS.sorts === 0) flow.sort();
    this.due += SECONDS;
    const hurries = s.greatWaves.list.some(({ force }) => force >= WATERS.hurries);
    if (hurries) {
      for (let k = 0; k < WATERS.steps; k++) flow.step(this.due / WATERS.steps);
      this.look(s, this.due, true);
      this.due = 0;
    } else if (this.runs % WATERS.rests === 0) {
      flow.begin(this.due);
      this.due = 0;
    } else if (flow.half > 0) {
      const passed = flow.half;
      flow.finish();
      this.look(s, passed, false);
    }
    this.spate.tick(s, WATERS.every);
  }

  /** A part of the list per run: water seeps away, the picture of the flood follows, and what lies still falls asleep. */
  private look(s: Sim, passed: number, hurries: boolean): void {
    const { flow, world, lately, painted } = this;
    const { depth } = flow;
    const { flood, wet } = world;
    const { looks, dust, still, soaks, dries, calms, ebbs, step, dark, film } = WATERS;
    const seconds = passed * looks;
    // From behind: a tile that leaves is replaced by one that has been looked at already.
    const turn = this.seen++ % looks;
    for (let k = flow.count - 1 - ((flow.count - 1 - turn + looks) % looks); k >= 0; k -= looks) {
      const i = flow.tiles[k];
      let d = depth[i];
      if (flow.isOpen(i)) {
        // Ripples on the wide sea are soon gone, high waves cross it.
        const wide = world.water[i] === WATER.ocean;
        const ebb = wide ? Math.min(Math.abs(d), ebbs * seconds) * Math.sign(d) : 0;
        const calm = d * calms * seconds + ebb;
        d -= calm;
        this.lost += calm;
        if (wide ? Math.abs(d) < film : Math.abs(d) < still && flow.isCalm(i, still)) {
          this.lost += d;
          d = 0;
        }
      } else if (d > 0 && !world.isDeep(i)) {
        const full = world.soak[i] / 255;
        const bed = this.beds.isBed(i);
        const sinks = Math.min(d, seconds * ((d < WATERS.thin ? 4 : 1) * dries + (bed ? 0.1 : 1) * soaks * Math.min(1, letsIn(world, i)) * (1.25 - full)));
        d -= sinks;
        this.lost += sinks;
        if (!bed) world.soak[i] = 255;
        if (d < dust) {
          this.lost += d;
          d = 0;
        }
      }
      depth[i] = d;
      lately[i] += (d - lately[i]) * 0.3;
      const steps = d <= 0 ? 0 : Math.min(255, Math.ceil(d * FORCES.flood));
      const was = flood[i];
      if (steps >= SPATE.soaks && !world.isDeep(i)) {
        wet[i] = 255;
        if (was < SPATE.soaks) this.cover(s, i);
        else if (world.fire[i] !== 0) s.fire.extinguish(s, i);
      }
      if (steps !== was) {
        flood[i] = steps;
        // Water that goes up and down around one height is not painted again and again.
        const shown = painted[i];
        const sight = Math.min(dark, steps);
        if (Math.abs(sight - shown) >= step || (steps === 0 && shown !== 0)) {
          painted[i] = sight;
          if (hurries) world.touch(i);
          else world.touchGrass(i);
        }
      }
      if (d === 0 || (d < WATERS.film && !flow.isOpen(i))) {
        flow.rest(i);
        if (d === 0 && flow.leave(k)) lately[i] = 0;
      }
    }
  }

  /** Water runs over a dry tile. */
  private cover(s: Sim, i: number): void {
    const { world } = this;
    if (world.fire[i] !== 0) {
      s.fire.extinguish(s, i);
      s.effects.burst('steam', (i % world.w) + 0.5, Math.floor(i / world.w) + 0.5);
    }
    world.dry[i] = world.ash[i] = world.scorch[i] = 0;
  }

  /** Depth of the water above what always stands or runs on a tile, in height units. */
  depthAt(i: number): number {
    const d = this.flow.depth[i];
    return d > 0 ? d : 0;
  }

  /** How far the surface of a tile stands above its usual one; below zero where the sea has drawn back. */
  surfaceAt(i: number): number {
    return this.flow.depth[i];
  }

  /** Does the water of a tile rise (1), fall (-1), or stay as it is? */
  trendAt(i: number): number {
    const d = this.flow.depth[i];
    const change = d - this.lately[i];
    return Math.abs(change) < 0.00008 + d * 0.02 ? 0 : change > 0 ? 1 : -1;
  }

  /** How fast the water of a tile moves, in tiles per second: rivers on every day, and whatever has come on top. Returns its speed. */
  currentAt(i: number, out: Push): number {
    const { flow, world, beds } = this;
    const d = flow.depth[i];
    out.x = out.y = 0;
    const river = world.water[i] === WATER.river;
    if (d !== 0) {
      const deep = world.isDeep(i) ? Math.max(0.002, world.level[i] - world.height[i] + d) : Math.max(0.0006, d);
      out.x = flow.flowX(i) / deep;
      out.y = flow.flowY(i) / deep;
    }
    if (river) {
      const usual = beds.usualDepth(i);
      const way = world.flowDir[i];
      if (way !== NO_FLOW) {
        // The little water that comes on top runs along with the river, a lot of it goes its own way.
        const along = usual / (usual + Math.max(0, d));
        const speed = (beds.swift[i] * along * along) / ((way & 1) === 0 ? 1 : Math.SQRT2);
        out.x = out.x * (1 - along) + DX[way] * speed;
        out.y = out.y * (1 - along) + DY[way] * speed;
      }
    }
    return Math.sqrt(out.x * out.x + out.y * out.y);
  }

  /** Adds water to a tile: `volume` is the depth it would have there if it stayed. */
  pour(_s: Sim, i: number, volume: number): void {
    this.given += volume;
    this.flow.add(i, volume);
  }

  /** All water that has come so far (height units × tiles), and the share of it that has neither gone nor is still there. For `forcetest`. */
  books(): { water: number; leak: number } {
    const { flow } = this;
    let there = 0;
    for (let k = 0; k < flow.count; k++) if (!flow.isHeld(flow.tiles[k])) there += flow.depth[flow.tiles[k]];
    const water = this.given + flow.risen;
    return { water, leak: water === 0 ? 0 : (water - this.lost - flow.gone - there) / water };
  }

  /** Water that runs down the slopes to the next bed and arrives there after a while. */
  send(i: number, volume: number, thaw = 0): void {
    this.runoff.send(i, volume, thaw);
  }

  /** Where the high water of a tile comes from. */
  sourceOf(s: Sim, i: number): WaterSource {
    return sourceOf(s, i);
  }

  /** Lifts or lowers the surface of the sea or a lake on one tile. */
  lift(i: number, height: number): void {
    this.given += height;
    this.flow.lift(i, height);
  }

  /** Lifts the surface of the sea or a lake around a place by `height` in the middle: a wave runs out from there. */
  heave(_s: Sim, x: number, y: number, radius: number, height: number): void {
    const { world } = this;
    const x1 = Math.min(world.w - 1, Math.ceil(x + radius));
    const y1 = Math.min(world.h - 1, Math.ceil(y + radius));
    for (let ty = Math.max(0, Math.floor(y - radius)); ty <= y1; ty++) {
      for (let tx = Math.max(0, Math.floor(x - radius)); tx <= x1; tx++) {
        const far = Math.hypot(tx + 0.5 - x, ty + 0.5 - y) / radius;
        const i = ty * world.w + tx;
        if (far >= 1 || !world.isDeep(i)) continue;
        const lift = height * (0.5 + 0.5 * Math.cos(far * Math.PI));
        this.lift(i, lift);
      }
    }
  }
}
