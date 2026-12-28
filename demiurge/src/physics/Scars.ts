import { BIOME, BIOMES, CROP, SCAR, SLIDE_LOOK, SLOPES, SNOWPACK, TICKS_PER_SECOND, TICKS_PER_YEAR, WATER } from '../engine/config';
import { wipeTraces } from '../civ/Traffic';
import { hash01 } from '../engine/Rng';
import type { Sim } from '../engine/Sim';
import { clearTree, isTall } from '../sim/Trees';
import type { World } from '../world/World';

/** Steps of the depth of snow (as a shift) that are seen at once. */
const SEEN = 6;
/** What a slide has left of a tile, in `world.slid`: bare ground it broke or tore out, what it laid down, and a heap of snow. */
export const SLID = { none: 0, scar: 1, fan: 2, snow: 3 } as const;

/** Rock stays rock: only soil is laid bare. */
const STONY = Uint8Array.from(BIOMES, ({ material }) => (material === 'rock' || material === 'snow' ? 1 : 0));
const RESTING = 700;
const SINKS = Math.ceil(SLIDE_LOOK.sinks * TICKS_PER_SECOND);
/** A cover thicker than this buries what grows there. */
const COVERS = 0.0012;

/** The marks slides leave: bare earth that grows over in patches, heaps of snow that melt, and tracks in the snow that snow covers again. */
export class Scars {
  /** Height units of snow that lies on a tile because an avalanche has brought it there. Empty as long as there has been none. */
  heaps = new Float32Array(0);
  /** Clods that have just come to rest: they sink into the ground. A ring; `laid` counts them all. */
  readonly restX = new Float32Array(RESTING);
  readonly restY = new Float32Array(RESTING);
  readonly restLook = new Uint8Array(RESTING);
  readonly restKind = new Uint8Array(RESTING);
  readonly restAt = new Int32Array(RESTING);
  laid = 0;
  /** Tiles with bare ground, with snow heaps, and with tracks in the snow, unordered. */
  private readonly ground: number[] = [];
  private readonly snow: number[] = [];
  private readonly tracks: number[] = [];
  /** By tile: tick of the slide that marked it, number of its record, and what a god or a volcano had painted there before. */
  private born = new Int32Array(0);
  private record = new Uint16Array(0);
  private former = new Uint8Array(0);
  private beat = 0;

  init(world: World): void {
    this.heaps = new Float32Array(0);
    this.born = new Int32Array(0);
    this.ground.length = this.snow.length = this.tracks.length = 0;
    this.laid = this.beat = 0;
    world.slid.fill(0);
    world.swept.fill(0);
  }

  private make({ size }: World): void {
    if (this.born.length > 0) return;
    this.heaps = new Float32Array(size);
    this.born = new Int32Array(size);
    this.record = new Uint16Array(size);
    this.former = new Uint8Array(size);
  }

  /** Number of the slide that has marked a tile, 0 = none. */
  recordOf(world: World, i: number): number {
    return world.slid[i] === SLID.none || this.record.length === 0 ? 0 : this.record[i];
  }

  /** Years since a tile was marked. */
  ageOf(i: number, tick: number): number {
    return this.born.length === 0 ? 0 : (tick - this.born[i]) / TICKS_PER_YEAR;
  }

  /** Earth is torn out here, or laid down: nothing of what grew there is left. */
  bare(s: Sim, i: number, id: number, fan: boolean): void {
    const { world, land } = s;
    this.make(world);
    if (world.isDeep(i)) return;
    if (world.slid[i] === SLID.none || world.slid[i] === SLID.snow) {
      this.ground.push(i);
      this.former[i] = world.biomeOverride[i];
    }
    world.slid[i] = fan ? SLID.fan : SLID.scar;
    this.born[i] = s.tick;
    this.record[i] = id & 0xffff;
    if (world.water[i] === WATER.none && this.former[i] !== BIOME.basalt) land.paint(i, STONY[world.biome[i]] === 1 ? BIOME.mountains : BIOME.soil);
    world.grass[i] = world.ash[i] = 0;
    if (world.crop[i] > CROP.none) world.crop[i] = CROP.tilled;
    if (world.road[i] !== 0 || world.traffic[i] !== 0) wipeTraces(s, i);
    if (!isTall(world, i)) clearTree(world, i);
  }

  /** Takes snow off a tile, at most `most` of a pack of depth 1. Returns how much came along. */
  sweep(world: World, i: number, most: number, cover = 1): number {
    this.make(world);
    const fresh = Math.min(most, world.drift[i] / 255);
    world.drift[i] -= Math.round(fresh * 255);
    const season = cover > 0.2 ? Math.min(most - fresh, (1 - world.swept[i] / 255) * SNOWPACK.season) : 0;
    if (season > 0.02) {
      if (world.swept[i] === 0) this.tracks.push(i);
      world.swept[i] = Math.min(240, world.swept[i] + Math.ceil((season / SNOWPACK.season) * 240));
    }
    if (fresh + season > 0.02) this.show(world, i, fresh + season > 0.2);
    return fresh + season;
  }

  /** The picture follows at once when much has changed, and else a little later. */
  private show(world: World, i: number, much: boolean): void {
    if (much) world.touch(i);
    else world.touchGrass(i);
  }

  /** Snow comes to lie on a tile, `high` in height units. */
  heap(s: Sim, i: number, high: number, id: number): void {
    const { world } = s;
    this.make(world);
    if (world.isDeep(i)) return;
    if (this.heaps[i] === 0) {
      this.snow.push(i);
      this.born[i] = s.tick;
      // What already lay there is a part of the heap from now on.
      this.heaps[i] = (world.drift[i] / 255) * SNOWPACK.high;
    }
    this.heaps[i] += high;
    if (world.slid[i] === SLID.none) world.slid[i] = SLID.snow;
    if (world.slid[i] === SLID.snow) this.record[i] = id & 0xffff;
    const before = world.drift[i];
    world.drift[i] = depthOf(this.heaps[i]);
    if (world.fire[i] !== 0) s.fire.extinguish(s, i);
    if (high > COVERS && !isTall(world, i)) clearTree(world, i);
    s.weather.lie(i % world.w, (i / world.w) | 0);
    this.show(world, i, before >> SEEN !== world.drift[i] >> SEEN);
  }

  /** A clod lies still: from now on it only sinks in. */
  rest(x: number, y: number, look: number, kind: number, tick: number): void {
    const k = this.laid++ % RESTING;
    this.restX[k] = x;
    this.restY[k] = y;
    this.restLook[k] = look;
    this.restKind[k] = kind;
    this.restAt[k] = tick;
  }

  /** Clods that are still sinking, as a range of places in the ring. */
  sinking(tick: number): [from: number, to: number] {
    let from = this.laid;
    const least = Math.max(0, this.laid - RESTING);
    while (from > least && tick - this.restAt[(from - 1) % RESTING] <= SINKS) from--;
    return [from, this.laid];
  }

  /** Every `SLOPES.every` ticks: a share of the lists is looked at. */
  heal(s: Sim): void {
    this.beat++;
    const runs = TICKS_PER_YEAR / SLOPES.every;
    if (this.snow.length > 0) this.melt(s, Math.ceil((this.snow.length * 4 * SCAR.looks) / runs));
    if (this.tracks.length > 0) this.refill(s, Math.ceil((this.tracks.length * 6 * SCAR.looks) / runs));
    if (this.ground.length > 0) this.grow(s, Math.ceil((this.ground.length * SCAR.looks) / runs));
  }

  /** The weather takes from the top of a heap, or adds to it; what lies below comes up. */
  private melt({ world }: Sim, n: number): void {
    const { snow, heaps } = this;
    for (; n > 0 && snow.length > 0; n--) {
      const k = (this.beat * 31 + n * 7919) % snow.length;
      const i = snow[k];
      heaps[i] -= ((depthOf(heaps[i]) - world.drift[i]) / 255) * SNOWPACK.high;
      if (heaps[i] > SNOWPACK.high * 0.04 && !world.isDeep(i)) {
        world.drift[i] = depthOf(heaps[i]);
        continue;
      }
      heaps[i] = 0;
      if (world.slid[i] === SLID.snow) world.slid[i] = SLID.none;
      snow[k] = snow[snow.length - 1];
      snow.length--;
      world.touchGrass(i);
    }
  }

  /** New snow covers the track, and in summer nobody can tell where it was. */
  private refill({ world, seasons }: Sim, n: number): void {
    const { tracks } = this;
    for (; n > 0 && tracks.length > 0; n--) {
      const k = (this.beat * 31 + n * 7919) % tracks.length;
      const i = tracks[k];
      const cold = seasons.line > world.temperature[i];
      const before = world.swept[i];
      world.swept[i] = cold ? Math.max(0, before - Math.ceil(255 * SNOWPACK.returns)) : 0;
      if (cold && before >> 5 !== world.swept[i] >> 5) world.touchGrass(i);
      if (world.swept[i] > 0) continue;
      tracks[k] = tracks[tracks.length - 1];
      tracks.length--;
    }
  }

  /** Grass and bushes take the bare earth back, in patches that grow from its edges. */
  private grow(s: Sim, n: number): void {
    const { world, land } = s;
    const { ground } = this;
    for (; n > 0 && ground.length > 0; n--) {
      const k = (this.beat * 31 + n * 7919) % ground.length;
      const i = ground[k];
      const fan = world.slid[i] === SLID.fan;
      const [from, to] = fan ? SCAR.fan : SCAR.years;
      const x = i % world.w;
      const y = (i / world.w) | 0;
      const patch = 0.6 * hash01(x >> 1, y >> 1, 1321) + 0.4 * hash01(x, y, 1327);
      if (!world.isDeep(i)) {
        if (this.ageOf(i, s.tick) < from + (to - from) * patch) continue;
        if (world.biomeOverride[i] === BIOME.soil || world.biomeOverride[i] === BIOME.mountains) land.paint(i, this.former[i]);
        if (fan) world.fertility[i] = Math.min(1, world.fertility[i] + SCAR.soil);
        world.touchGrass(i);
      }
      world.slid[i] = this.heaps[i] > 0 ? SLID.snow : SLID.none;
      ground[k] = ground[ground.length - 1];
      ground.length--;
    }
  }

  /** Volume of all snow that lies in heaps, in height units. */
  get snowVolume(): number {
    let sum = 0;
    for (const i of this.snow) sum += this.heaps[i];
    return sum;
  }
}

const depthOf = (high: number): number => Math.min(255, Math.round((high / SNOWPACK.high) * 255));
