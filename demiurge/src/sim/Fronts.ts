import { CYCLONE, WEATHER } from '../engine/config';
import { hash01 } from '../engine/Rng';

/** What a front was born as. Where the air is cold, all of them bring snow. */
export type FrontKind = 'rain' | 'storm' | 'snow' | 'tempest';

/** What makes a great storm of a body of clouds: they wind around an eye. */
export interface Swirl {
  /** Tiles from the middle of the eye to the strongest wind. */
  readonly radius: number;
  /** 1 = it turns clockwise on the map, -1 = the other way; and how far it has turned, in radians. */
  readonly spin: number;
  turn: number;
}

/** A body of clouds on its way over the map: a bent band, thick in the middle, uneven like all weather. */
export interface Front {
  readonly id: number;
  readonly kind: FrontKind;
  /** Its middle, in tiles, at the last run of the weather. */
  x: number;
  y: number;
  /** The way it goes, as a unit vector. */
  cos: number;
  sin: number;
  /** Half its length across that way, and half its depth along it. */
  readonly length: number;
  readonly depth: number;
  /** How far its arms trail behind the middle, in tiles. */
  readonly bow: number;
  /** Place in the noise that its showers come from. */
  seed: number;
  /** Ticks since it was born, and until it is grown. */
  age: number;
  readonly growing: number;
  /** 0..1: how far it has grown, or has not yet faded. */
  grown: number;
  /** 0..1: water it still carries. */
  water: number;
  /** Share of its rain that reaches the ground: little below a dry thunderstorm. */
  readonly yields: number;
  /** Degrees by which it cools the air below. */
  readonly chill: number;
  /** Share of the pace of the air at which it goes, and how much harder than usual it falls. 1 = like any other. */
  readonly pace: number;
  readonly dense: number;
  /** Tiles per tick at which it moves right now. */
  vx: number;
  vy: number;
  readonly swirl?: Swirl;
  /** It dissolves. */
  leaving: boolean;
  /** Degrees that the air behind it differs from the air before it: a warm front or a cold one. */
  readonly mass: number;
  /** 0..1: electric charge that has gathered in it, and whether it has been settled if it carries hail. */
  charge: number;
  hailed: boolean;
  /** Something about it has been told already. */
  told: boolean;
}

const SIDE = 64;
const MASK = SIDE - 1;
const GRAIN = Float32Array.from({ length: SIDE * SIDE }, (_, i) => hash01(i & MASK, i >> 6, 6007));

export const smooth = (t: number): number => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/** Value noise that repeats after 64 units, 0..1. */
export function grain(x: number, y: number): number {
  const gx = Math.floor(x);
  const gy = Math.floor(y);
  const u = x - gx;
  const v = y - gy;
  const su = u * u * (3 - 2 * u);
  const sv = v * v * (3 - 2 * v);
  const x0 = gx & MASK;
  const x1 = (gx + 1) & MASK;
  const y0 = (gy & MASK) * SIDE;
  const y1 = ((gy + 1) & MASK) * SIDE;
  const top = GRAIN[y0 + x0] * (1 - su) + GRAIN[y0 + x1] * su;
  return top * (1 - sv) + (GRAIN[y1 + x0] * (1 - su) + GRAIN[y1 + x1] * su) * sv;
}

/** How thick the clouds of a front are, 0..1, this many tiles from its middle. */
export function densityOf(f: Front, dx: number, dy: number): number {
  if (f.swirl) return woundUp(f, f.swirl, dx, dy);
  const across = dy * f.cos - dx * f.sin;
  const side = across / f.length;
  if (side <= -1 || side >= 1) return 0;
  const along = (dx * f.cos + dy * f.sin + f.bow * side * side) / f.depth;
  if (along <= -1 || along >= 1) return 0;
  const body = (along > 0 ? smooth((1 - along) / WEATHER.lead) : smooth((1 + along) / WEATHER.trail)) * smooth((1 - Math.abs(side)) / 0.4) * f.grown;
  // Two layers of showers that slide past each other: some swell while others run dry.
  const u = along * f.depth;
  const size = WEATHER.shower;
  const uneven = grain(u / size + f.seed, across / size) * 0.62 + grain((u * 2.3) / size + f.age * 0.006, (across * 2.3) / size + f.seed) * 0.38;
  const d = body * WEATHER.thick + (uneven - 0.5) * WEATHER.uneven * Math.min(1, body * 2) - WEATHER.thin;
  return d <= 0 ? 0 : d >= 1 ? 1 : d;
}

/** The clouds of a great storm: an eye, a wall around it, and arms that wind outward and get thinner. */
function woundUp(f: Front, { radius, spin, turn }: Swirl, dx: number, dy: number): number {
  const r = Math.hypot(dx, dy) / radius;
  const edge = f.length / radius;
  if (r <= CYCLONE.eye || r >= edge) return 0;
  const body = smooth((r - CYCLONE.eye) / 0.4) * (1 - smooth((r - 1.4) / (edge - 1.4)));
  const angle = Math.atan2(dy, dx) * spin;
  const arm = 0.5 + 0.5 * Math.cos(CYCLONE.arms * (angle + CYCLONE.wound * Math.log(r) - turn));
  const wall = smooth((2.2 - r) / 0.9);
  // Its lumps go around with it.
  const [u, v] = [(Math.cos(angle - turn) * r * radius) / WEATHER.shower, (Math.sin(angle - turn) * r * radius) / WEATHER.shower];
  const uneven = grain(u + f.seed, v) * 0.55 + grain(u * 2.3 + f.age * 0.006, v * 2.3 + f.seed) * 0.45;
  const d = (body * (wall * 1.3 + (1 - wall) * (0.18 + 1.35 * arm)) + (uneven - 0.5) * 0.8 * Math.min(1, body * 2) - 0.16) * f.grown;
  return d <= 0 ? 0 : d >= 1 ? 1 : d;
}

/** Share of the sky that clouds of this thickness cover, and how hard it rains from them. */
export const coverOfSky = (density: number): number => smooth(density / 0.3);
export const rainOf = (density: number): number => smooth((density - 0.3) / 0.6);

/** Tiles from the middle of a front to the farthest of its clouds, whatever its direction. */
export const reachOf = (f: Front): number => (f.swirl ? f.length : f.length + f.depth + f.bow);
