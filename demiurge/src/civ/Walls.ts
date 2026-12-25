import { BUILDING, GOOD, WALLS } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { STAND, type Building } from '../world/Building';
import { billOf, inWork } from './Bill';
import { store, type City } from './City';
import { clearFields, drawRing, isRover, within } from './Ring';
import { keepOf, wallLook } from './Supply';

/** Pieces of an old wall taken down per decision of the city. */
const STRIP = 4;

/** Why a city has no wall: its people do not know how, or it is too small. */
export type Wallless = 'era' | 'rank' | 'room' | null;

export const walllessOf = (c: City): Wallless => (wallLook(c) < 0 ? 'era' : c.rank < WALLS.rank ? 'rank' : c.ring === null ? 'room' : null);

/** Houses give and take first: a wall only gets what is left over. */
export const spares = (c: City, good: number): boolean => c.stock[good] >= 1 && c.stock[good] >= keepOf(c, good) * WALLS.spare;

/** Pieces that stand, those of them in the look of the age, and all that are planned. */
export function wallState(s: Sim, c: City): { whole: number; done: number; all: number } {
  let whole = 0;
  let done = 0;
  let all = 0;
  if (c.ring) {
    const look = wallLook(c);
    for (const [k, i] of c.ring.tiles.entries()) {
      const b = s.buildings.at(s.world, i);
      if (b ? b.type < BUILDING.wall : !s.buildings.fitsWall(s.world, i)) continue;
      all++;
      if (!b || b.type !== c.ring.types[k] || b.stand !== STAND.whole) continue;
      whole++;
      if (b.look >= look) done++;
    }
  }
  return { whole, done, all };
}

function outgrown(c: City): boolean {
  if (!c.ring) return true;
  let n = 0;
  for (const b of c.buildings) if (!isRover(b) && !within(c.ring, b.x + b.w / 2, b.y + b.h / 2)) n++;
  return n >= WALLS.outgrown;
}

/** A city thinks of its wall: draws the line, builds along it piece by piece, brings it up to date, and draws a larger one when it has grown. */
export function fortify(s: Sim, c: City): void {
  const look = wallLook(c);
  if (look < 0 || (c.rank < WALLS.rank && c.ring === null) || c.famine) return;
  const { world, buildings } = s;
  if (!c.ring && !redraw(s, c)) return;
  const { ring } = c;
  if (!ring) return;
  // While there is war, nobody takes down what already stands.
  const war = s.diplomacy.wars(c.realm) > 0;
  let open = 0;
  let standing = 0;
  for (const b of c.walls) {
    if (inWork(b)) open++;
    else if (b.look >= look) standing++;
  }
  c.unbuilt = Math.max(0, ring.tiles.length - open - standing);
  const most = WALLS.sites + Math.floor(c.adults / WALLS.each);
  let missing = open;
  for (let k = 0; k < ring.tiles.length && open < most; k++) {
    const i = ring.tiles[k];
    let b = buildings.at(world, i);
    if (b && b.type >= BUILDING.wall && b.stand !== STAND.ruin && b.type !== ring.types[k]) {
      if (war && b.stand === STAND.whole) continue;
      salvage(s, c, b);
      b = null;
    }
    if (b) {
      if (b.type < BUILDING.wall || b.stand !== STAND.whole || b.look >= look) continue;
      buildings.renew(s, b, look);
    } else {
      if (!buildings.fitsWall(world, i)) continue;
      const piece = buildings.begin(s, { type: ring.types[k], race: c.race, look, color: c.color, x: i % world.w, y: (i / world.w) | 0, city: c.id });
      c.walls.push(piece);
    }
    open++;
    missing++;
  }
  if (missing > 0 || war) return;
  if (outgrown(c)) redraw(s, c);
  else strip(s, c);
}

/** Draws the line anew. False when there is no place for a wall. */
function redraw(s: Sim, c: City): boolean {
  const ring = drawRing(s, c);
  if (!ring) return false;
  c.ring = ring;
  clearFields(s.world, c, ring);
  return true;
}

/** The new wall is finished: what is left of the old one makes room for houses. */
function strip(s: Sim, c: City): void {
  const { ring, walls } = c;
  if (!ring || walls.length <= ring.tiles.length / 2) return;
  const line = new Set(ring.tiles);
  let n = 0;
  for (let k = walls.length - 1; k >= 0 && n < STRIP; k--) {
    const b = walls[k];
    if (line.has(b.y * s.world.w + b.x)) continue;
    salvage(s, c, b);
    n++;
  }
}

function salvage(s: Sim, c: City, b: Building): void {
  const { wood, stone } = billOf(b);
  if (b.stand === STAND.whole) {
    store(c, GOOD.wood, wood * WALLS.back);
    store(c, GOOD.stone, stone * WALLS.back);
  }
  s.buildings.dismantle(s, b);
}
