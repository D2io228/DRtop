import { poresOf } from '../planet/Crust';
import { drinks } from '../planet/Earth';
import { BIOMES, LETS_IN, ROAD, RUNOFF, STAGE, WATER, WATERS } from '../engine/config';
import { DX, DY, NO_FLOW, type World } from '../world/World';

/** How well the ground of a biome lets water in. */
const OPEN = Float32Array.from(BIOMES, ({ material }) => LETS_IN[material]);

/** How well this tile lets water in, 1 = like good soil. */
export const letsIn = (world: World, i: number): number => (world.road[i] !== ROAD.none ? LETS_IN.road : world.field[i] !== 0 ? LETS_IN.soil : OPEN[world.biome[i]]) * poresOf(world, i) * drinks(world, i);

/**
 * Where water runs when there is some: which valleys are beds, where every tile drains to and how far that is, and how
 * fast the rivers are on every day. Worked out in slices whenever rivers have changed.
 */
export class Beds {
  /** The bed or lake that the rain of a tile ends up in, -1 = straight in the sea or nowhere, and the tiles to it. */
  readonly outlet: Int32Array;
  private readonly way: Uint16Array;
  /** Tiles that drain straight into a bed, and the sum of their ways. */
  readonly area: Float32Array;
  private readonly ways: Float32Array;
  /** Speed of the everyday water in a river, tiles per second. */
  readonly swift: Float32Array;
  /** How far the everyday water of a river stands above its bed because the bed rises again farther down. */
  readonly pool: Float32Array;
  /** Flow that makes a river, and a brook. */
  river = 1;
  private brook = 1;
  private readonly known: Uint8Array;
  private stamp = 0;
  private readonly trail: number[] = [];
  private job: Generator<undefined> | null = null;

  constructor(
    private readonly world: World,
    private readonly threshold: () => number,
  ) {
    const n = world.size;
    this.outlet = new Int32Array(n).fill(-1);
    this.way = new Uint16Array(n);
    this.area = new Float32Array(n);
    this.ways = new Float32Array(n);
    this.swift = new Float32Array(n);
    this.pool = new Float32Array(n);
    this.known = new Uint8Array(n);
  }

  /** Rivers have changed: everything is worked out again. */
  survey(): void {
    this.river = this.threshold();
    this.brook = this.river * RUNOFF.brook;
    this.job = this.run();
  }

  /** One slice of it. True when it has just been finished. */
  work(): boolean {
    if (!this.job?.next().done) return false;
    this.job = null;
    return true;
  }

  finish(): void {
    while (this.job) this.work();
  }

  /** A river, or a valley with a large catchment that carries water after heavy rain. */
  isBed(i: number): boolean {
    const kind = this.world.water[i];
    return kind === WATER.river || (kind === WATER.none && this.world.flow[i] >= this.brook);
  }

  /** Depth of the water that always runs here, in height units. */
  usualDepth(i: number): number {
    if (this.world.water[i] !== WATER.river) return 0;
    const { least, grows, most } = WATERS.bed;
    return Math.min(most, least * Math.pow(Math.max(1, this.world.flow[i] / this.river), grows));
  }

  /** Rivers are as wide as they are strong, on a map where every bed is one tile wide. */
  widthOf(i: number): number {
    if (this.world.water[i] !== WATER.river) return 1;
    return Math.min(WATERS.wide.most, Math.pow(Math.max(1, this.world.flow[i] / this.river), WATERS.wide.grows));
  }

  roughnessOf(i: number): number {
    const { world } = this;
    const { rough } = WATERS;
    const kind = world.water[i];
    if (kind === WATER.river) return rough.river;
    if (kind !== WATER.none) return rough.open;
    if (world.flow[i] >= this.brook) return rough.brook;
    return world.treeStage[i] >= STAGE.mature || world.solid[i] !== 0 ? rough.wild : rough.land;
  }

  /** The bed that brings a tile most of its water, or -1 where it springs up. */
  above(i: number): number {
    const { world } = this;
    const { w, flow, flowDir } = world;
    let best = -1;
    for (let d = 0; d < 8; d++) {
      const x = (i % w) + DX[d];
      const y = ((i / w) | 0) + DY[d];
      if (!world.inside(x, y)) continue;
      const n = y * w + x;
      if (flowDir[n] === ((d + 4) & 7) && this.isBed(n) && (best < 0 || flow[n] > flow[best])) best = n;
    }
    return best;
  }

  private *run(): Generator<undefined> {
    const { world, area, ways } = this;
    const { size } = world;
    this.stamp = (this.stamp % 250) + 2;
    for (let i = 0; i < size; i++) {
      area[i] = ways[i] = 0;
      if (i % (RUNOFF.slice * 8) === 0) yield;
    }
    for (let i = 0; i < size; i++) {
      this.follow(i);
      if (i % RUNOFF.slice === 0) yield;
    }
    this.stamp++;
    for (let i = 0; i < size; i++) {
      this.brim(i);
      if (i % (RUNOFF.slice * 2) === 0) yield;
    }
    for (let i = 0; i < size; i++) {
      this.swift[i] = world.water[i] === WATER.river ? this.speedOf(i) : 0;
      if (i % (RUNOFF.slice * 4) === 0) yield;
    }
  }

  /** Down the valley to the next bed. Every tile on the way learns the answer, so none is walked over twice. */
  private follow(start: number): void {
    const { world, outlet, way, known, stamp, trail, area, ways } = this;
    const { w, flowDir, water } = world;
    if (known[start] === stamp) return;
    trail.length = 0;
    let i = start;
    let end = -1;
    let far = 0;
    for (;;) {
      if (known[i] === stamp) {
        end = outlet[i];
        far = way[i];
        break;
      }
      known[i] = stamp;
      const d = flowDir[i];
      if (water[i] === WATER.ocean) {
        outlet[i] = -1;
        way[i] = 0;
        break;
      }
      if (water[i] === WATER.lake || this.isBed(i)) {
        outlet[i] = end = i;
        way[i] = 0;
        area[i]++;
        break;
      }
      trail.push(i);
      if (d === NO_FLOW) break;
      i += DY[d] * w + DX[d];
    }
    for (let k = trail.length - 1; k >= 0; k--) {
      const j = trail[k];
      outlet[j] = end;
      way[j] = ++far;
      if (end < 0) continue;
      area[end]++;
      ways[end] += far;
    }
  }

  /** Rivers never run uphill: where a bed does, the water below stands as high as the next sill. */
  private brim(start: number): void {
    const { world, pool, known, stamp, trail } = this;
    const { w, flowDir, water, height, level } = world;
    if (known[start] === stamp) return;
    trail.length = 0;
    let i = start;
    let top = 0;
    while (known[i] !== stamp && water[i] === WATER.river && flowDir[i] !== NO_FLOW) {
      known[i] = stamp;
      trail.push(i);
      i += DY[flowDir[i]] * w + DX[flowDir[i]];
    }
    if (water[i] === WATER.river) top = known[i] === stamp ? height[i] + pool[i] : height[i];
    else top = level[i];
    known[i] = stamp;
    for (let k = trail.length - 1; k >= 0; k--) {
      const j = trail[k];
      top = Math.max(top, height[j]);
      pool[j] = top - height[j];
    }
  }

  /** Share of what waits in the ground above a bed that arrives there per tick. */
  paceOf(bed: number): number {
    const [least, perTile] = RUNOFF.delay;
    return 1 / (least + (perTile * this.ways[bed]) / Math.max(1, this.area[bed]));
  }

  /** Speed of a river of this depth: by the slope of its bed over a few tiles, up- and downstream. */
  private speedOf(i: number): number {
    const { world } = this;
    const { w, height, level, flowDir, water } = world;
    let at = i;
    let far = 0;
    for (let k = 0; k < 3; k++) {
      const d = flowDir[at];
      if (d === NO_FLOW) break;
      at += DY[d] * w + DX[d];
      far += (d & 1) === 0 ? 1 : Math.SQRT2;
      if (water[at] !== WATER.river) break;
    }
    if (far === 0) return 0;
    const low = water[at] === WATER.river ? height[at] : level[at];
    const slope = Math.max(WATERS.slope[0], Math.min(WATERS.slope[1], (height[i] - low) / far));
    const free = speedAt(this.usualDepth(i), slope);
    return free / (1 + free / WATERS.steady);
  }
}

/** Manning: how fast water of this depth runs down a river bed. */
export const speedAt = (depth: number, slope: number): number => (Math.pow(depth, 2 / 3) * Math.sqrt(slope)) / WATERS.rough.river;
