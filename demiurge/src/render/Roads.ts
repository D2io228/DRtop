import { CHUNK, DITCH, ROAD, WATER } from '../engine/config';
import { hash01, hash2 } from '../engine/Rng';
import { DX, DY, type World } from '../world/World';
import { lightAt } from './ChunkWindow';
import { BAYER_4 } from './dither';
import { codesOf, type Code } from './Codes';

const EARTH = codesOf('soil');
const TURF = codesOf('grassland');
const DUST = codesOf('linen');
const COBBLE = codesOf('peaks');
const JOINT = codesOf('rock');
const PLANK = codesOf('plank');
const BEAM = codesOf('timber');
const WET = codesOf('shallow');
const MURK = codesOf('swampLeaf');

/** The level of a dike: it runs from tile to tile as a road does. Below this height nobody sees it. */
const BANK = 4;
const LOW = 20;
/** Above it come the ditches, by what is in them (DITCH). */
const FULL = BANK + DITCH.full;
const DUG = BANK + DITCH.dug;
/** Half the width by level, in tiles; paths wander a little from the middle of their tiles. */
const HALF = [0, 0.3, 0.44, 0.5, 0.56, 0.24, 0.27, 0.25];
const SWAY = [0, 0.34, 0.16, 0.06, 0.12, 0.1, 0.1, 0.1];
/** Bricks of the pavement in native pixels. */
const BRICK = { w: 4, h: 3 };

/** One stretch between two neighboring road tiles, in tiles relative to the painted one. */
interface Reach {
  ax: number; ay: number; ra: number;
  bx: number; by: number; rb: number;
  level: number; other: number;
}
const reaches: Reach[] = Array.from({ length: 12 }, () => ({ ax: 0, ay: 0, ra: 0, bx: 0, by: 0, rb: 0, level: 0, other: 0 }));
let count = 0;
/** What the last pixel hit: share from edge (0) to middle (1), level, the way along the road, and how far it lies on the side of the light, -1..1. */
const hit = { depth: 0, level: 0, along: 0, across: 0, lit: 0 };

type LevelAt = (world: World, x: number, y: number) => number;
const bankAt: LevelAt = (world, x, y) => (world.inside(x, y) && world.bank[y * world.w + x] > LOW ? BANK : 0);
const ditchAt: LevelAt = (world, x, y) => (world.inside(x, y) && world.ditch[y * world.w + x] !== DITCH.none ? BANK + world.ditch[y * world.w + x] : 0);
const roadAt: LevelAt = (world: World, x, y) => (world.inside(x, y) && !world.isDeep(y * world.w + x) ? world.road[y * world.w + x] : 0);

/** What is painted right now: roads, dikes or ditches. */
let levelAt = roadAt;

/** Paints everything people have trodden over a finished chunk; every tile looks at its eight neighbors. */
export function paintRoads(world: World, codes: Uint16Array, side: number, np: number, cx: number, cy: number): void {
  levelAt = roadAt;
  paint(world, codes, side, np, cx, cy);
}

/** Dikes lie on top of it: banks of earth with a side in the light and one in the shade. */
export function paintDikes(world: World, codes: Uint16Array, side: number, np: number, cx: number, cy: number): void {
  levelAt = bankAt;
  paint(world, codes, side, np, cx, cy);
}

/** Ditches lie below the roads: a way leads over them on a few planks. */
export function paintDitches(world: World, codes: Uint16Array, side: number, np: number, cx: number, cy: number): void {
  levelAt = ditchAt;
  paint(world, codes, side, np, cx, cy);
}

function paint(world: World, codes: Uint16Array, side: number, np: number, cx: number, cy: number): void {
  const { w } = world;
  const x1 = Math.min(w, (cx + 1) * CHUNK);
  const y1 = Math.min(world.h, (cy + 1) * CHUNK);
  for (let y = cy * CHUNK; y < y1; y++) {
    for (let x = cx * CHUNK; x < x1; x++) {
      const i = y * w + x;
      if (world.isDeep(i) || world.crop[i] !== 0 || (levelAt === ditchAt && world.water[i] !== WATER.none)) continue;
      gather(world, x, y);
      if (count > 0) paintTile(world, codes, side, np, x, y, i, ((y - cy * CHUNK) * side + (x - cx * CHUNK)) * np);
    }
  }
}

function add(x: number, y: number, level: number, dx: number, dy: number, other: number, ox: number, oy: number): void {
  const r = reaches[count++];
  r.ax = ox + 0.5 + sway(x + ox, y + oy, level, 311);
  r.ay = oy + 0.5 + sway(x + ox, y + oy, level, 313);
  r.bx = ox + dx + 0.5 + sway(x + ox + dx, y + oy + dy, other, 311);
  r.by = oy + dy + 0.5 + sway(x + ox + dx, y + oy + dy, other, 313);
  r.ra = HALF[level];
  r.rb = HALF[other];
  r.level = level;
  r.other = other;
}

const sway = (x: number, y: number, level: number, salt: number): number => (hash01(x, y, salt) - 0.5) * SWAY[level];

/** Finds the stretches of road that touch a tile. */
function gather(world: World, x: number, y: number): void {
  count = 0;
  const own = levelAt(world, x, y);
  if (own === ROAD.none) {
    // A diagonal way cuts the corners of the tiles beside it.
    for (let d = 1; d < 8; d += 2) {
      const a = levelAt(world, x + DX[d], y);
      const b = levelAt(world, x, y + DY[d]);
      if (a > 0 && b > 0 && levelAt(world, x + DX[d], y + DY[d]) === 0) add(x, y, a, -DX[d], DY[d], b, DX[d], 0);
    }
    return;
  }
  for (let d = 0; d < 8; d++) {
    const n = levelAt(world, x + DX[d], y + DY[d]);
    if (n === 0) continue;
    if ((d & 1) === 1 && (levelAt(world, x + DX[d], y) > 0 || levelAt(world, x, y + DY[d]) > 0)) continue;
    add(x, y, own, DX[d], DY[d], n, 0, 0);
  }
  // A ditch opens into the water beside it.
  if (own > BANK) for (let d = 0; d < 8; d += 2) if (world.inside(x + DX[d], y + DY[d]) && world.water[(y + DY[d]) * world.w + x + DX[d]] !== WATER.none) add(x, y, own, DX[d], DY[d], own, 0, 0);
  if (count === 0) add(x, y, own, 0, 0, own, 0, 0);
}

/** Is this corner of the tile surrounded by road on all sides? Then it is a square, not a crossing. */
const filled = (world: World, x: number, y: number, sx: number, sy: number): boolean =>
  levelAt(world, x + sx, y) > 0 && levelAt(world, x, y + sy) > 0 && levelAt(world, x + sx, y + sy) > 0;

function paintTile(world: World, codes: Uint16Array, side: number, np: number, x: number, y: number, i: number, at: number): void {
  const own = levelAt(world, x, y);
  const river = world.water[i] === WATER.river;
  const light = Math.round(lightAt(world, x, y) * 0.8);
  // Squares end at the water: a bridge is only as wide as the way across.
  const open = own > 0 && !river;
  const nw = open && filled(world, x, y, -1, -1);
  const ne = open && filled(world, x, y, 1, -1);
  const sw = open && filled(world, x, y, -1, 1);
  const se = open && filled(world, x, y, 1, 1);
  for (let py = 0; py < np; py++) {
    const v = (py + 0.5) / np;
    for (let px = 0; px < np; px++) {
      const u = (px + 0.5) / np;
      const wx = x * np + px;
      const wy = y * np + py;
      const roll = hash2(wx, wy, 317);
      probe(u, v);
      const square = v < 0.5 ? (u < 0.5 ? nw : ne) : u < 0.5 ? sw : se;
      if (square) {
        hit.depth = 1;
        hit.level = own;
      }
      // Rough edges: the grass bites into the way here and there.
      const depth = hit.depth - ((roll & 7) / 7) * (hit.level === ROAD.stone ? 0.06 : 0.2);
      if (depth <= 0) continue;
      const code = hit.level > BANK ? ditch(hit.level, depth, wx, wy, light, roll) : hit.level === BANK ? bank(depth, wx, wy, light, roll) : river ? crossing(depth, hit.level, np, light, roll) : ground(hit.level, depth, np, wx, wy, light, roll);
      if (code !== 0) codes[at + py * side + px] = code;
    }
  }
}

/** Finds the stretch that covers a point best. */
function probe(u: number, v: number): void {
  hit.depth = 0;
  for (let k = 0; k < count; k++) {
    const r = reaches[k];
    const dx = r.bx - r.ax;
    const dy = r.by - r.ay;
    const long = dx * dx + dy * dy;
    const t = long === 0 ? 0 : Math.max(0, Math.min(1, ((u - r.ax) * dx + (v - r.ay) * dy) / long));
    const away = Math.hypot(u - r.ax - dx * t, v - r.ay - dy * t);
    const depth = 1 - away / (r.ra + (r.rb - r.ra) * t);
    if (depth <= hit.depth) continue;
    hit.depth = depth;
    hit.level = t < 0.5 ? r.level : r.other;
    hit.along = t * Math.sqrt(long);
    hit.lit = -(u - r.ax - dx * t + v - r.ay - dy * t) * Math.SQRT1_2;
    hit.across = long === 0 ? 0 : ((v - r.ay) * dx - (u - r.ax) * dy) / Math.sqrt(long);
  }
}

const clamp = (step: number): number => (step < 0 ? 0 : step > 4 ? 4 : step);

function ground(level: number, depth: number, np: number, wx: number, wy: number, light: number, roll: number): Code {
  const threshold = (BAYER_4[((wy & 3) << 2) | (wx & 3)] + 0.5) / 16;
  // Clods and dust lie in small patches, not in a pattern.
  const patch = hash2(wx >> 1, wy >> 1, 337) & 7;
  if (level === ROAD.path) {
    // Thin edges let the grass show through.
    if (depth < 0.3 && threshold > depth * 3) return 0;
    return EARTH[clamp(2 + (depth > 0.5 && patch < 4 ? 1 : 0) - (roll % 11 === 0 ? 1 : 0) + light)];
  }
  if (level === ROAD.road) {
    if (depth < 0.14) return EARTH[clamp(1 + light)];
    // Two ruts run along every road.
    if (np > 4 && Math.abs(depth - 0.52) < 0.13) return DUST[clamp((roll & 3) === 0 ? 0 : 1 + light)];
    if (roll % 29 === 0) return COBBLE[clamp(2 + light)];
    return DUST[clamp(2 + (patch < 3 ? 1 : 0) - (roll % 13 === 0 ? 1 : 0) + light)];
  }
  if (depth < 0.12) return JOINT[clamp(1 + light)];
  const row = Math.floor(wy / BRICK.h);
  const shifted = wx + (row & 1) * 2;
  const stone = hash2(Math.floor(shifted / BRICK.w), row, 331);
  if (wy % BRICK.h === BRICK.h - 1 || shifted % BRICK.w === BRICK.w - 1) return JOINT[clamp((roll & 7) === 0 ? 2 : 1 + light)];
  const lit = wy % BRICK.h === 0 ? 1 : 0;
  return COBBLE[clamp(1 + (stone % 3 === 0 ? 1 : 0) + lit + light)];
}

/** Grass holds the top of a dike together; its foot throws a shadow away from the light. */
function bank(depth: number, wx: number, wy: number, light: number, roll: number): Code {
  const slope = hit.lit > 0.1 ? 1 : hit.lit < -0.1 ? -1 : 0;
  if (slope === 0 && depth > 0.6) return (hash2(wx >> 1, wy >> 1, 347) & 7) < 5 ? TURF[clamp(3 + light)] : EARTH[clamp(3 + light)];
  if (depth < 0.16) return EARTH[slope > 0 ? 2 : 0];
  return EARTH[clamp(2 + slope + (depth > 0.5 && slope > 0 ? 1 : 0) - (roll % 9 === 0 ? 1 : 0) + light)];
}

/** Earth thrown up on both sides, and between them water, or only mud. */
function ditch(level: number, depth: number, wx: number, wy: number, light: number, roll: number): Code {
  if (depth < 0.34) return EARTH[clamp((hit.lit > 0 ? 3 : 1) + light)];
  if (level === DUG) return EARTH[roll % 5 === 0 ? 1 : 0];
  if (depth < 0.5 && hit.lit > 0) return EARTH[0];
  const ripple = (hash2(wx >> 1, wy >> 1, 353) & 7) < 2 ? 1 : 0;
  return level === FULL ? WET[clamp(2 + ripple)] : MURK[clamp(ripple)];
}

/** Over a river: stepping stones, then a bridge of planks, then one of stone. */
function crossing(depth: number, level: number, np: number, light: number, roll: number): Code {
  const along = Math.floor(hit.along * np + 64);
  if (level === ROAD.path) {
    if (along % 4 >= 3 || depth < 0.25) return 0;
    return JOINT[clamp(along % 4 === 0 ? 1 : 3 + light)];
  }
  const rail = depth < 0.3;
  if (level === ROAD.road) {
    if (rail) return BEAM[clamp(hit.across > 0 ? 1 : 3)];
    return along % 3 === 0 ? BEAM[1] : PLANK[clamp(2 + ((roll & 3) === 0 ? 1 : 0) + light)];
  }
  if (rail) return JOINT[clamp(hit.across > 0 ? 0 : 3)];
  return along % 4 === 0 ? JOINT[1] : COBBLE[clamp(2 + ((roll & 3) === 0 ? 1 : 0) + light)];
}

/** One color for a whole tile, seen from high above; 0 where the way is too narrow to be seen. */
export function roadCode(world: World, i: number, light: number): Code {
  if (world.bank[i] > LOW * 4) return EARTH[clamp(3 + light)];
  const level = world.road[i];
  if (level === ROAD.none || (level === ROAD.path && world.water[i] === WATER.river)) return 0;
  if (level === ROAD.path) return EARTH[clamp(3 + light)];
  return level === ROAD.road ? DUST[clamp(2 + light)] : COBBLE[clamp(2 + light)];
}
