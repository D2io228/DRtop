import { BOAT, BOAT_DEFS, BUILDING, HARBOR, SAILING, TICKS_PER_YEAR } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { passable } from '../sim/Ground';
import { STAND, type Building } from '../world/Building';
import type { World } from '../world/World';
import { facingOf } from './Piers';
import { floats } from './SeaChart';

/** A place where a boat lies, and which way it points (radians). */
export interface Berth {
  readonly x: number;
  readonly y: number;
  readonly dir: number;
}

/** What a dock is to its boats. */
export interface Harbor {
  readonly dock: number;
  /** Which way the pier runs: -1 = north. */
  readonly facing: number;
  /** The cell of open water before it, and its middle. */
  readonly gate: number;
  readonly x: number;
  readonly y: number;
  /** Beside the pier, for small boats, and at anchor before it, for any. */
  readonly berths: readonly Berth[];
  readonly roads: readonly Berth[];
  /** Where new boats are built, and where those stand who build them. */
  readonly slip: Berth;
  readonly bench: { readonly x: number; readonly y: number };
}

/** What the boats of a dock have brought in: this year, last year, and their trips. */
export interface Catch {
  year: number;
  now: number;
  last: number;
  trips: number;
}

/** Tiles between two boats side by side. */
const BESIDE = 1.1;
/** Tiles between two boats at anchor. */
const SPREAD = 4;

/** Nothing but water that carries a boat between two points. */
export function openWater(world: World, x0: number, y0: number, x1: number, y1: number): boolean {
  const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 3);
  for (let k = 0; k <= steps; k++) {
    const t = steps === 0 ? 0 : k / steps;
    if (!floats(world, world.at(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t))) return false;
  }
  return true;
}

/** The docks as harbors: gates to the open water, berths, and the books of the catch. */
export class Harbors {
  /** Docks by number; null = no water a boat could leave it by. */
  private readonly known = new Map<number, Harbor | null>();
  private readonly books = new Map<number, Catch>();
  private version = -1;

  clear(): void {
    this.known.clear();
    this.books.clear();
    this.version = -1;
  }

  /** The harbor of a standing dock, or null: then only rods are of use there. */
  of(s: Sim, dock: number): Harbor | null {
    const { ways } = s.boats;
    if (this.version !== ways.version) {
      this.known.clear();
      this.version = ways.version;
    }
    const b = s.world.buildings[dock];
    if (!b || b.type !== BUILDING.dock || b.stand !== STAND.whole) return null;
    let harbor = this.known.get(dock);
    if (harbor === undefined) this.known.set(dock, (harbor = survey(s, b)));
    return harbor;
  }

  /** A dock was built or fell: its place on the map has changed. */
  forget(dock: number): void {
    this.known.delete(dock);
  }

  log(dock: number, tick: number): Catch {
    let book = this.books.get(dock);
    const year = Math.floor(tick / TICKS_PER_YEAR);
    if (!book) this.books.set(dock, (book = { year, now: 0, last: 0, trips: 0 }));
    if (book.year !== year) {
      book.last = book.year === year - 1 ? book.now : 0;
      book.now = 0;
      book.year = year;
    }
    return book;
  }

  land(dock: number, tick: number, amount: number): void {
    const book = this.log(dock, tick);
    book.now += amount;
    book.trips++;
  }

  /** The place of a boat at its dock. */
  berth(harbor: Harbor, kind: number, berth: number): Berth {
    const list = kind === BOAT.fisher && harbor.berths.length > 0 ? harbor.berths : harbor.roads;
    return list[berth % list.length];
  }

  /** How many boats of a kind find a place there. */
  places(harbor: Harbor, kind: number): number {
    return kind === BOAT.fisher && harbor.berths.length > 0 ? harbor.berths.length : harbor.roads.length;
  }
}

function survey(s: Sim, b: Building): Harbor | null {
  const { world } = s;
  const { ways } = s.boats;
  const facing = facingOf(world, b);
  const headX = b.x + b.w / 2;
  const headY = facing < 0 ? b.y : b.y + b.h;
  const out = headY + facing * 0.6;
  let gate = -1;
  let least = Infinity;
  for (let dy = -HARBOR.gate; dy <= HARBOR.gate; dy += SAILING.cell) {
    for (let dx = -HARBOR.gate; dx <= HARBOR.gate; dx += SAILING.cell) {
      const cell = ways.cellAt(headX + dx, headY + facing * 2 + dy);
      if (ways.roomAt(cell) === 0 || ways.sizeOf(ways.bodyOf(cell)) < SAILING.least) continue;
      // Rather a little farther out than right at the rocks.
      const far = Math.hypot(ways.xOf(cell) - headX, ways.yOf(cell) - out) + (ways.roomAt(cell) === 1 ? 2.5 : 0);
      if (far >= least || !openWater(world, headX, out, ways.xOf(cell), ways.yOf(cell))) continue;
      least = far;
      gate = cell;
    }
  }
  if (gate < 0) return null;
  const [x, y] = [ways.xOf(gate), ways.yOf(gate)];
  const ahead = (facing * Math.PI) / 2;
  const half = BOAT_DEFS[BOAT.fisher].long * 0.36;
  const berths: Berth[] = [];
  /** Is there water under bow and stern, a way out, and no other boat? */
  const moor = (bx: number, off: number): void => {
    const by = headY + facing * off;
    if (berths.length >= HARBOR.boats || berths.some((o) => Math.abs(o.x - bx) < BESIDE && Math.abs(o.y - by) < half * 2.9)) return;
    if (openWater(world, bx, by - half, bx, by + half) && openWater(world, bx, by, x, y)) berths.push({ x: bx, y: by, dir: ahead });
  };
  // Along both sides of the jetty, and then farther out.
  const [left, right] = [b.x + 0.32, b.x + b.w + 0.3];
  for (const off of [-0.3, 0.3, 1]) moor(right, off);
  moor(left, 1.05);
  for (const off of [2.7, 3.5]) moor(right, off);
  moor(left, 3.7);
  for (const off of [0, 1]) moor(b.x - 0.8, off);
  const roads: Berth[] = [];
  for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [1, 1], [-1, 1], [2, 0], [-2, 0], [0, 2]]) {
    const [rx, ry] = [x + dx * SPREAD, y + dy * facing * SPREAD];
    if (ways.bodyOf(ways.cellAt(rx, ry)) === ways.bodyOf(gate) && ways.clear(x, y, rx, ry)) roads.push({ x: rx, y: ry, dir: ahead });
  }
  const land = slipOf(world, b, facing, ahead);
  // Without a beach they build on the water, from the planks.
  const door = { x: (b.door % world.w) + 0.5, y: ((b.door / world.w) | 0) + 0.5 };
  return { dock: b.id, facing, gate, x, y, berths, roads, slip: land ?? berths[0] ?? roads[0], bench: land ? { x: land.x, y: door.y + 0.3 } : door };
}

/** Can somebody walk along a row from one tile to the other? */
function dryWay(world: World, from: number, to: number): boolean {
  const step = Math.sign(to - from);
  for (let i = from; i !== to; i += step) if (!passable(world, i, false)) return false;
  return true;
}

/** Dry, free ground beside the foot of the pier. */
function slipOf(world: World, b: Building, facing: number, dir: number): Berth | null {
  const doorX = b.door % world.w;
  const row = (b.door / world.w) | 0;
  for (const dx of [2, -2, 3, -3]) {
    const tile = row * world.w + doorX + dx;
    if (!world.inside(doorX + dx, row) || world.building[tile] !== 0 || world.water[tile] !== 0 || !dryWay(world, tile, b.door)) continue;
    // Straight ahead lies the water it will slide into.
    const sea = world.at(doorX + dx + 0.5, row + facing * 1.6 + 0.5);
    if (floats(world, sea)) return { x: doorX + dx + 0.5, y: row + 0.5 + facing * 0.35, dir };
  }
  return null;
}
