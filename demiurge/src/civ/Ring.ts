import { BUILDING, WALLS } from '../engine/config';
import { hash01 } from '../engine/Rng';
import type { Sim } from '../engine/Sim';
import { passable } from '../sim/Ground';
import type { Building } from '../world/Building';
import type { World } from '../world/World';
import type { City } from './City';
import { invites } from './Traffic';

/** The line of a city wall: which tiles it takes, what stands on each, and what lies inside. */
export interface Ring {
  /** North-west tile and side of the square it was drawn in. */
  readonly x0: number;
  readonly y0: number;
  readonly side: number;
  /** 1 for tiles behind the wall, 2 for those it takes, with a lane on both sides of every gate. */
  readonly inside: Uint8Array;
  /** Tiles in the order in which they are built, and the kind of piece on each. */
  readonly tiles: number[];
  readonly types: number[];
}

/** Buildings that stand where their work is, and not where the wall wants them. */
const ROVERS: ReadonlySet<number> = new Set([BUILDING.farm, BUILDING.lumber, BUILDING.quarry, BUILDING.mine, BUILDING.dock]);
/** Attempts to take in what stands in the way of the line. */
const ROUNDS = 6;
const NOTCH = 6;

export const isRover = (b: Building): boolean => ROVERS.has(b.type);

export function within(ring: Ring, x: number, y: number): boolean {
  const cx = Math.floor(x) - ring.x0;
  const cy = Math.floor(y) - ring.y0;
  return cx >= 0 && cy >= 0 && cx < ring.side && cy < ring.side && ring.inside[cy * ring.side + cx] > 0;
}

/** Is a tile kept free for the wall, or for the way through a gate? */
export function reserved(ring: Ring, x: number, y: number): boolean {
  const cx = x - ring.x0;
  const cy = y - ring.y0;
  return cx >= 0 && cy >= 0 && cx < ring.side && cy < ring.side && ring.inside[cy * ring.side + cx] === 2;
}

/** Marks all cells whose distance from a rectangle is at most `reach`. */
function stamp(cells: Uint8Array, side: number, x0: number, y0: number, x1: number, y1: number, reach: number, value: number): void {
  const r = Math.ceil(reach);
  for (let y = Math.max(0, y0 - r); y <= Math.min(side - 1, y1 + r); y++) {
    for (let x = Math.max(0, x0 - r); x <= Math.min(side - 1, x1 + r); x++) {
      const dx = Math.max(x0 - x, 0, x - x1);
      const dy = Math.max(y0 - y, 0, y - y1);
      if (dx * dx + dy * dy <= reach * reach + 0.5) cells[y * side + x] = value;
    }
  }
}

/** Fills everything that is connected with `from` through cells of the same value. */
function flood(cells: Uint8Array, side: number, from: number, value: number): Uint8Array {
  const seen = new Uint8Array(cells.length);
  if (cells[from] !== value) return seen;
  const open = [from];
  seen[from] = 1;
  for (let i = open.pop(); i !== undefined; i = open.pop()) {
    const x = i % side;
    for (const j of [x > 0 ? i - 1 : -1, x < side - 1 ? i + 1 : -1, i - side, i + side]) {
      if (j < 0 || j >= cells.length || seen[j] === 1 || cells[j] !== value) continue;
      seen[j] = 1;
      open.push(j);
    }
  }
  return seen;
}

/** Fills notches a few tiles wide, so that the wall does not follow every single house. */
function even(cells: Uint8Array, side: number): void {
  for (let pass = 0; pass < 4; pass++) {
    const [step, next] = pass % 2 === 0 ? [1, side] : [side, 1];
    for (let row = 0; row < side; row++) {
      let last = -Infinity;
      for (let n = 0; n < side; n++) {
        if (cells[row * next + n * step] === 0) continue;
        if (n - last <= NOTCH) for (let k = last + 1; k < n; k++) cells[row * next + k * step] = 1;
        last = n;
      }
    }
  }
}

/** The ground a wall around these buildings would enclose: grown by the margin, its corners rounded, without holes. */
function enclose(core: ReadonlySet<Building>, x0: number, y0: number, side: number): Uint8Array {
  const { margin, round } = WALLS;
  const wide = new Uint8Array(side * side);
  for (const b of core) stamp(wide, side, b.x - x0, b.y - y0, b.x + b.w - 1 - x0, b.y + b.h - 1 - y0, margin + round, 1);
  const cells = wide.slice();
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const i = y * side + x;
      if (wide[i] === 1) continue;
      const edge = (x > 0 && wide[i - 1] === 1) || (x < side - 1 && wide[i + 1] === 1) || (y > 0 && wide[i - side] === 1) || (y < side - 1 && wide[i + side] === 1);
      if (edge) stamp(cells, side, x, y, x, y, round, 0);
    }
  }
  even(cells, side);
  const middle = ((side * side) / 2) | 0;
  const mine = flood(cells, side, middle, 1);
  const outside = flood(mine, side, 0, 0);
  for (let i = 0; i < mine.length; i++) mine[i] = 1 - outside[i];
  return mine;
}

/** Cells of the line: inside, but touching the outside. They hang together edge to edge. */
function rim(inside: Uint8Array, side: number): number[] {
  const line: number[] = [];
  for (let y = 1; y < side - 1; y++) {
    for (let x = 1; x < side - 1; x++) {
      const i = y * side + x;
      if (inside[i] === 0) continue;
      const open = inside[i - 1] + inside[i + 1] + inside[i - side] + inside[i + side] + inside[i - side - 1] + inside[i - side + 1] + inside[i + side - 1] + inside[i + side + 1] < 8;
      if (open) line.push(i);
    }
  }
  return line;
}

/** Works out where the wall of a city should run. Null when there is no room for one. */
export function drawRing(s: Sim, c: City): Ring | null {
  const { world } = s;
  const reach = WALLS.most;
  const side = reach * 2 + 1;
  const x0 = Math.floor(c.x) - reach;
  const y0 = Math.floor(c.y) - reach;
  const core = new Set<Building>();
  const near = (b: Building): boolean => Math.hypot(b.x + b.w / 2 - c.x, b.y + b.h / 2 - c.y) < reach - WALLS.margin - WALLS.round - 3;
  for (const b of c.buildings) if (!isRover(b) && near(b)) core.add(b);
  if (core.size === 0) return null;
  let inside = enclose(core, x0, y0, side);
  let line = rim(inside, side);
  for (let n = 0; n < ROUNDS; n++) {
    const taken = new Set(line);
    let more = false;
    for (const b of c.buildings) {
      if (core.has(b) || !near(b)) continue;
      let hit = false;
      // The step in front of the door counts as part of the house.
      for (let y = b.y - 1; y <= b.y + b.h + 1 && !hit; y++) for (let x = b.x - 1; x <= b.x + b.w; x++) hit ||= taken.has((y - y0) * side + x - x0);
      if (!hit) continue;
      core.add(b);
      more = true;
    }
    if (!more) break;
    inside = enclose(core, x0, y0, side);
    line = rim(inside, side);
  }
  const tiles: number[] = [];
  for (const k of line) {
    const i = world.at((k % side) + x0, ((k / side) | 0) + y0);
    if (i >= 0) tiles.push(i);
  }
  return furnish(s, c, { x0, y0, side, inside, tiles, types: [] });
}

/** Tiles of a gate in a wall that runs east, or south: there more is needed to see the opening. */
const lengthOf = (step: number): number => (step === 1 ? 2 : 3);

/** Tiles before and behind a gate that stay free. */
const LANE = 2;

function keep(ring: Ring, w: number, i: number): void {
  const cx = (i % w) - ring.x0;
  const cy = ((i / w) | 0) - ring.y0;
  if (cx >= 0 && cy >= 0 && cx < ring.side && cy < ring.side) ring.inside[cy * ring.side + cx] = 2;
}

/** Decides where the gates and towers go, and in which order the pieces are built. */
function furnish(s: Sim, c: City, ring: Ring): Ring | null {
  const { world } = s;
  const { w } = world;
  const line = new Set(ring.tiles);
  for (const i of ring.tiles) keep(ring, w, i);
  const free = (i: number): boolean => !line.has(i) && passable(world, i, false);
  const doors: Array<{ i: number; step: number; worth: number }> = [];
  for (const i of ring.tiles) {
    for (const [step, across] of [[1, w], [w, 1]] as const) {
      const long = lengthOf(step);
      let worth = hash01(i % w, (i / w) | 0, 1201) * 0.4;
      let open = line.has(i - step) && line.has(i + step * long);
      for (let n = 0; n < long && open; n++) {
        const j = i + step * n;
        open = line.has(j) && canStand(s, j);
        open &&= free(j - across) && free(j + across);
        for (let k = -1; k <= 1; k++) if (open && world.building[j + across * k] === 0) worth += (invites(world, j + across * k) * 2) / long;
      }
      if (open) doors.push({ i, step, worth });
    }
  }
  if (doors.length === 0) return null;
  doors.sort((a, b) => b.worth - a.worth || a.i - b.i);
  const { gates, towers } = WALLS;
  const most = Math.max(gates.least, Math.min(gates.most, Math.round(ring.tiles.length / gates.each)));
  const kind = new Map<number, number>();
  const posts: number[] = [];
  const far = (i: number, apart: number): boolean => posts.every((j) => Math.hypot((i % w) - (j % w), ((i / w) | 0) - ((j / w) | 0)) >= apart);
  let first = -1;
  for (const { i, step } of doors) {
    if (posts.length >= most) break;
    if (!far(i, gates.apart)) continue;
    if (first < 0) first = i;
    posts.push(i);
    for (let n = 0; n < lengthOf(step); n++) {
      const j = i + step * n;
      kind.set(j, BUILDING.gate);
      const across = step === 1 ? w : 1;
      for (let k = -LANE; k <= LANE; k++) keep(ring, w, j + across * k);
    }
  }
  // A tower on either side of every gate, but none that would hide it from view; the others at even distances.
  for (const i of [...posts]) {
    const step = kind.get(i + 1) === BUILDING.gate ? 1 : w;
    const end = i + step * lengthOf(step);
    kind.set(i - step, BUILDING.tower);
    if (step === 1) kind.set(end, BUILDING.tower);
    posts.push(i - step, end);
  }
  const turn = (i: number): number => Math.atan2(((i / w) | 0) + 0.5 - c.y, (i % w) + 0.5 - c.x);
  const start = turn(first);
  const order = ring.tiles.map((i) => ({ i, at: (turn(i) - start + Math.PI * 4) % (Math.PI * 2) })).sort((a, b) => a.at - b.at || a.i - b.i);
  ring.tiles.length = 0;
  for (const { i } of order) {
    if (!kind.has(i) && canStand(s, i) && far(i, towers)) {
      kind.set(i, BUILDING.tower);
      posts.push(i);
    }
    ring.tiles.push(i);
    ring.types.push(kind.get(i) ?? BUILDING.wall);
  }
  return ring;
}

/** Free ground, or a piece of the old wall that is there already. */
function canStand(s: Sim, i: number): boolean {
  const b = s.buildings.at(s.world, i);
  return b ? b.type >= BUILDING.wall : s.buildings.fitsWall(s.world, i);
}

/** Fields give way where the wall runs, and where it cuts them off from their farm. */
export function clearFields(world: World, c: City, ring: Ring): void {
  const line = new Set(ring.tiles);
  for (const farm of c.buildings) {
    if (farm.land.length === 0) continue;
    const home = within(ring, farm.x + 1, farm.y + 1);
    for (let k = farm.land.length - 1; k >= 0; k--) {
      const i = farm.land[k];
      if (!line.has(i) && within(ring, i % world.w, (i / world.w) | 0) === home) continue;
      farm.land.splice(k, 1);
      world.field[i] = world.crop[i] = 0;
      world.touchGrass(i);
    }
  }
}
