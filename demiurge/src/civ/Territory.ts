import { BIOME, TERRITORY, WATER } from '../engine/config';
import { hash01 } from '../engine/Rng';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { Heap } from '../world/Heap';
import { DX, DY, type World } from '../world/World';
import type { City } from './City';
import type { Kingdom } from './Kingdoms';
import { meet } from './Knowledge';

const STEP = [1, Math.SQRT2, 1, Math.SQRT2, 1, Math.SQRT2, 1, Math.SQRT2];
const SLICE = 0x7fff;
const HIGH: ReadonlySet<number> = new Set([BIOME.mountains, BIOME.peaks]);

/** Tiles the influence of a settlement reaches over open land. */
export const influenceOf = (c: City): number => TERRITORY.base + TERRITORY.perHead * Math.sqrt(c.members.length) + TERRITORY.perRank * c.rank;

/**
 * Who owns the land. Once per season influence flows out of all cities at the same time, slower over
 * rivers and mountains, until it is used up or meets another; every tile belongs to the strongest.
 */
export class Territory implements System {
  readonly id = 'territory';
  readonly every = 1;
  /** Goes up when a border has moved. */
  version = 0;
  private survey: Generator<void> | null = null;
  private stale = false;
  private left = new Float32Array(0);
  private claim = new Int16Array(0);
  private stamp = new Uint32Array(0);
  private open = new Heap(0);
  /** Tiles of common border by pair of kingdoms, from the last survey. */
  private borders = new Map<number, number>();
  private round = 0;

  init(s: Sim): void {
    const { size } = s.world;
    this.left = new Float32Array(size);
    this.claim = new Int16Array(size);
    this.stamp = new Uint32Array(size);
    this.open = new Heap(size);
    this.round = 0;
    this.survey = null;
    this.stale = false;
    this.borders.clear();
    this.version++;
  }

  /** Length of the border two kingdoms share. */
  border(a: number, b: number): number {
    return this.borders.get(pairOf(a, b)) ?? 0;
  }

  /** A settlement has come or gone: do not wait for the next season. */
  refresh(): void {
    this.stale = true;
  }

  /** Land has changed hands without a border having moved. */
  touched(): void {
    this.version++;
    this.stale = true;
  }

  tick(s: Sim): void {
    if (!this.survey && (this.stale || s.tick % TERRITORY.every === 0) && (s.cities.list.length > 0 || this.stale)) {
      this.stale = false;
      this.survey = this.run(s);
    }
    if (this.survey?.next().done) this.survey = null;
  }

  private *run(s: Sim): Generator<void> {
    const { world } = s;
    const { w, owner } = world;
    const { left, claim, stamp, open } = this;
    const round = ++this.round;
    open.clear();
    for (const c of s.cities.list) {
      const at = world.at(c.x, c.y);
      left[at] = -influenceOf(c);
      claim[at] = c.id;
      stamp[at] = round;
      open.push(left[at], at);
    }
    let budget: number = TERRITORY.perTick;
    while (open.size > 0) {
      if (--budget <= 0) {
        budget = TERRITORY.perTick;
        yield;
      }
      const i = open.pop();
      const spent = left[i];
      if (open.key > spent + 1e-4) continue;
      const x = i % w;
      const y = (i / w) | 0;
      const city = claim[i];
      for (let d = 0; d < 8; d++) {
        const nx = x + DX[d];
        const ny = y + DY[d];
        if (!world.inside(nx, ny)) continue;
        const j = ny * w + nx;
        const next = spent + STEP[d] * toll(world, j, nx, ny) * (owner[j] === city ? TERRITORY.held : 1);
        if (next >= 0 || (stamp[j] === round && left[j] <= next) || open.size >= world.size - 8) continue;
        stamp[j] = round;
        left[j] = next;
        claim[j] = city;
        open.push(next, j);
      }
    }
    yield;
    let moved = false;
    const borders = new Map<number, number>();
    for (const k of s.kingdoms.list) k.tiles = 0;
    for (const c of s.cities.list) c.tiles = 0;
    for (let i = 0; i < world.size; i++) {
      const now = stamp[i] === round ? claim[i] : 0;
      if (owner[i] !== now) {
        owner[i] = now;
        moved = true;
      }
      // Neighbors get to know each other.
      if (now !== 0 && i >= w) {
        if (owner[i - 1] !== now && owner[i - 1] !== 0) touch(s, borders, now, owner[i - 1]);
        if (owner[i - w] !== now && owner[i - w] !== 0) touch(s, borders, now, owner[i - w]);
      }
      if (now !== 0 && world.landmass[i] > 0) {
        const c = s.cities.get(now);
        const k = c && s.kingdoms.get(c.realm);
        if (c) c.tiles++;
        if (k) k.tiles++;
      }
      if ((i & SLICE) === SLICE) yield;
    }
    this.borders = borders;
    if (moved) this.version++;
  }
}

const realmOf = (s: Sim, city: number): Kingdom | null => s.kingdoms.get(s.cities.get(city)?.realm ?? 0);

const pairOf = (a: number, b: number): number => (a < b ? a * 65536 + b : b * 65536 + a);

/** Two cities lie next to each other here. */
function touch(s: Sim, borders: Map<number, number>, one: number, other: number): void {
  const [a, b] = [realmOf(s, one), realmOf(s, other)];
  if (!a || !b || a === b) return;
  meet(a, b);
  const pair = pairOf(a.id, b.id);
  borders.set(pair, (borders.get(pair) ?? 0) + 1);
}

function toll(world: World, i: number, x: number, y: number): number {
  const ragged = 1 + hash01(x >> 1, y >> 1, 1097) * TERRITORY.rough;
  const water = world.water[i];
  if (water === WATER.river) return TERRITORY.river * ragged;
  if (water !== WATER.none) return TERRITORY.water;
  return HIGH.has(world.biome[i]) ? TERRITORY.mountain * ragged : ragged;
}
