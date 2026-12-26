import { BUILDING, CHUNK, LAMPS } from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { Building } from '../world/Building';
import type { World } from '../world/World';
import { WATCH } from './DayClock';
import { hasTorch, levelAt } from './lampRules';
import type { Picture } from './Masonry';
import { bannerOf } from './MindMap';
import { sprites } from './Sprites';

/** Lamps of one building that can be told apart: two bits each. */
const MOST = 16;
/** Tiles that a picture rises above its footprint, and frames between two counts of who lives where. */
const RISE = 5;
const COUNT_EVERY = 40;
/** Milliseconds per frame for looking at buildings; the first look at a new kind of building draws it. */
const LOOK_MS = 0.8;

/** Level 0..3 of one lamp in the code of its building. */
export const levelIn = (code: number, n: number): number => (code >>> (n * 2)) & 3;

/** All lamps of the world: who has lit which, and where the picture has to change because of it. */
export class Lamps {
  /** By building: levels of its lamps, its lights, and where it stands. */
  codes = new Uint32Array(0);
  pictures: Array<Picture | null> = [];
  /** By building: 0 = the light of its race, else 1 + the banner of a faith. */
  tones = new Uint16Array(0);
  /** By building: the tile of its corner, apart from the buildings because painters go through all of them. */
  xs = new Int16Array(0);
  ys = new Int16Array(0);
  /** By building: lamps that nothing stands in front of, one bit each. Known once it was painted near by. */
  open = new Uint16Array(0);
  /** Goes up with every change of the light in or around a chunk; 0 = there never was any. */
  versions = new Uint32Array(0);
  /** By building: what stood there when it was last looked at. */
  private known: Array<Building | null> = [];
  private homes = new Uint8Array(0);
  private world: World | null = null;
  private next = 1;
  private untilCount = 0;

  begin(world: World | null): void {
    this.world = world;
    this.codes = new Uint32Array(0);
    this.pictures = [];
    this.known = [];
    this.versions = new Uint32Array(world ? world.chunksX * world.chunksY : 0);
    this.next = 1;
    this.untilCount = 0;
  }

  /** Looks at some of the buildings, or at all of them. */
  update(s: Sim, watch: number, all: boolean): void {
    const { world } = s;
    if (world !== this.world) this.begin(world);
    const { length } = world.buildings;
    if (length <= 1) return;
    this.reserve(length);
    if (--this.untilCount < 0 || all) this.countHomes(s);
    const deadline = performance.now() + LOOK_MS;
    const { atlas } = sprites();
    let left = all ? length : Math.ceil(length / LAMPS.turns);
    for (; left > 0; left--) {
      if (this.next >= length) this.next = 1;
      const drawn = atlas.count;
      this.look(s, this.next++, watch);
      if (!all && atlas.count !== drawn && performance.now() > deadline) return;
    }
  }

  /** Everything within reach of a building has to be painted again. */
  private mark(b: Building): void {
    const { world, versions } = this;
    if (!world) return;
    const { reach } = LAMPS;
    const cx1 = Math.min(world.chunksX - 1, Math.floor((b.x + b.w + reach) / CHUNK));
    const cy1 = Math.min(world.chunksY - 1, Math.floor((b.y + b.h + reach) / CHUNK));
    for (let cy = Math.max(0, Math.floor((b.y - RISE - reach) / CHUNK)); cy <= cy1; cy++) {
      for (let cx = Math.max(0, Math.floor((b.x - reach) / CHUNK)); cx <= cx1; cx++) versions[cy * world.chunksX + cx]++;
    }
  }

  private look(s: Sim, k: number, watch: number): void {
    const b = s.world.buildings[k];
    const picture = b ? sprites().masonry.picture(b) : null;
    const code = b && picture ? codeOf(s, b, picture, watch, this.homes[k]) : 0;
    const tone = b?.type === BUILDING.temple ? toneOf(s, b) : 0;
    const former = this.known[k] ?? null;
    this.known[k] = b;
    if (former && former !== b && this.codes[k] !== 0) this.mark(former);
    else if (code === this.codes[k] && tone === this.tones[k] && (code === 0 || picture === this.pictures[k])) return;
    this.codes[k] = code;
    this.tones[k] = tone;
    this.pictures[k] = picture;
    if (!b) return;
    this.xs[k] = b.x;
    this.ys[k] = b.y;
    this.mark(b);
  }

  /** People who live in each house: empty ones stay dark. */
  private countHomes(s: Sim): void {
    this.untilCount = COUNT_EVERY;
    const { homes } = this;
    const { home } = s.animals.pool;
    homes.fill(0);
    for (const { members } of s.cities.list) for (const i of members) if (homes[home[i]] < 255) homes[home[i]]++;
  }

  private reserve(length: number): void {
    if (this.codes.length >= length) return;
    const size = Math.max(256, length * 2);
    const { codes, tones, open, xs, ys } = this;
    this.codes = new Uint32Array(size);
    this.tones = new Uint16Array(size);
    this.open = new Uint16Array(size);
    this.xs = new Int16Array(size);
    this.ys = new Int16Array(size);
    this.homes = new Uint8Array(size);
    this.codes.set(codes);
    this.xs.set(xs.subarray(0, codes.length));
    this.ys.set(ys.subarray(0, codes.length));
    this.tones.set(tones.subarray(0, codes.length));
    this.open.set(open.subarray(0, codes.length));
    this.untilCount = 0;
  }
}

/** Which lamps of a building burn now. */
export function codeOf(s: Sim, b: Building, { lights }: Picture, watch: number, residents: number): number {
  if (watch >= WATCH.day || lights.length === 0) return 0;
  const city = s.cities.get(b.city);
  if (!city || city.members.length === 0 || (b.type === BUILDING.house && residents === 0)) return 0;
  // Whoever expects an attack wants to see what comes.
  if (b.type === BUILDING.wall && !hasTorch(b.x, b.y) && !s.sieges.of(b.city)) return 0;
  let code = 0;
  for (let n = 0; n < lights.length && n < MOST; n++) {
    const { kind } = lights[n];
    if (kind === 'forge' && b.people === 0) continue;
    code |= levelAt(kind, watch, b.x, b.y, n) << (n * 2);
  }
  return code >>> 0;
}

/** Temples shine in the color of what is believed there. */
function toneOf(s: Sim, b: Building): number {
  const faith = s.cities.get(b.city)?.faith ?? 0;
  return faith === 0 ? 0 : bannerOf(faith) + 1;
}
