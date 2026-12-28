import { BIOMES, BODY, CROP, LOOSE, ROAD, THING, TICKS_PER_SECOND, WATER } from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { World } from '../world/World';
import { douse, thud } from './Breaking';
import { blocked, crash, leans, strike } from './Hits';
import { KIND, LIE, type Loose } from './Loose';
import type { Push } from './Push';
import { plunge, soaks } from './Swimming';

const DT = 1 / TICKS_PER_SECOND;
const G = BODY.gravity;
/** How the ground slows what moves over it, against a dry meadow. */
const ROUGH = Float32Array.from(BIOMES, ({ material, key }) => (key === 'swamp' ? 2 : material === 'sand' ? 1.5 : material === 'forest' ? 1.2 : material === 'snow' ? 0.65 : material === 'rock' ? 0.85 : 1));
/** In a brook, and on a road. */
const STREAM = 2.2;
const PAVED = 0.75;
/** Kinds with an axis they roll around. */
const LONG = new Uint8Array(KIND.mass.length);
for (const kind of [THING.log, THING.plank, THING.barrel, THING.wheel, THING.hay]) LONG[kind] = 1;
/** Kinds that turn over and over whichever way they go. */
const ROUND = new Uint8Array(KIND.mass.length);
ROUND[THING.boulder] = 1;

const push: Push = { x: 0, y: 0 };
const slope: Push = { x: 0, y: 0 };

/** How steep the land is, in tiles of height per tile: the vector points uphill. */
export function gradeAt({ height, w, h }: World, tile: number, out: Push): void {
  const x = tile % w;
  const y = (tile / w) | 0;
  const west = x > 0 ? tile - 1 : tile;
  const east = x < w - 1 ? tile + 1 : tile;
  const north = y > 0 ? tile - w : tile;
  const south = y < h - 1 ? tile + w : tile;
  out.x = (height[east] - height[west]) * 0.5 * LOOSE.rise;
  out.y = (height[south] - height[north]) * 0.5 * LOOSE.rise;
}

/** Where a round body would go that leaves a place with this speed: fills `out` with x, y, x, y … every second tick, and returns how many places. Knows slopes, houses and deep water, not trees or gusts. */
export function forecast(world: World, x: number, y: number, z: number, vx: number, vy: number, vz: number, kind: number, out: Float32Array): number {
  let n = 0;
  for (let t = 1; t < out.length; t++) {
    const tile = world.at(x, y);
    if (tile < 0 || (z < 1.5 && world.solid[tile] !== 0) || (z <= 0 && world.isDeep(tile))) break;
    gradeAt(world, tile, slope);
    if (z > 0 || vz > 0) {
      vz -= G * DT;
      z += (vz - slope.x * vx - slope.y * vy) * DT;
      if (z <= 0) {
        const up = -vz * KIND.bounce[kind];
        z = 0;
        vz = up > LOOSE.rest ? up : 0;
        vx *= 0.82;
        vy *= 0.82;
      }
    } else {
      const steep = G / (1 + slope.x * slope.x + slope.y * slope.y);
      vx -= slope.x * steep * DT;
      vy -= slope.y * steep * DT;
      const speed = Math.sqrt(vx * vx + vy * vy);
      const left = Math.max(0, speed - KIND.roll[kind] * roughAt(world, tile) * DT) * (1 - Math.min(0.5, LOOSE.air * speed * DT));
      if (left < LOOSE.still) break;
      vx *= left / speed;
      vy *= left / speed;
    }
    x += vx * DT;
    y += vy * DT;
    if ((t & 1) === 1) continue;
    out[n * 2] = x;
    out[n * 2 + 1] = y - Math.max(0, z);
    n++;
  }
  return n;
}

/** How the ground of a tile holds a body, 1 = a dry meadow. */
export function roughAt(world: World, tile: number): number {
  if (world.water[tile] === WATER.river || world.flood[tile] > LOOSE.lifts) return STREAM;
  return world.road[tile] >= ROAD.road ? PAVED : ROUGH[world.biome[tile]];
}

/** Would the slope or the wind set a resting body in motion? */
export function slips(s: Sim, p: Loose, i: number): boolean {
  const kind = p.kind[i];
  const tile = p.tile[i];
  const hold = KIND.roll[kind] * roughAt(s.world, tile) * LOOSE.hold;
  gradeAt(s.world, tile, slope);
  let pull: number;
  if (LONG[kind] === 1) {
    // Along its axis it only slides.
    const c = Math.cos(p.angle[i]);
    const n = Math.sin(p.angle[i]);
    const along = Math.abs(slope.x * c + slope.y * n) * (KIND.roll[kind] / KIND.slide[kind]);
    pull = Math.max(along, Math.abs(slope.y * c - slope.x * n));
  } else pull = Math.hypot(slope.x, slope.y);
  if (pull * G > hold) return !leansBelow(s.world, p, i, tile);
  const force = s.air.forceAt(p.x[i], p.y[i]) * LOOSE.lee;
  return KIND.wind[kind] * force * force > hold * p.size[i];
}

/** Does a trunk or a wall on the downhill side keep it where it is? `slope` is that of its tile. */
function leansBelow(world: World, p: Loose, i: number, tile: number): boolean {
  const far = Math.max(1e-6, Math.hypot(slope.x, slope.y));
  const below = world.at(p.x[i] - slope.x / far, p.y[i] - slope.y / far);
  return below >= 0 && below !== tile && leans(world, p, i, below);
}

/** The air pushes toward its own speed; more so what is light for its size. */
function blow(s: Sim, p: Loose, i: number, lee: number): void {
  const force = s.air.at(p.x[i], p.y[i], push) * lee;
  if (force < 0.12) return;
  const { vx, vy } = p;
  const ux = push.x * lee - vx[i] / LOOSE.gale;
  const uy = push.y * lee - vy[i] / LOOSE.gale;
  const k = (KIND.wind[p.kind[i]] / p.size[i]) * Math.sqrt(ux * ux + uy * uy) * DT;
  vx[i] += ux * k;
  vy[i] += uy * k;
}

/** One tick of a body on the ground or in the air. */
export function tumble(s: Sim, p: Loose, i: number): void {
  const { world } = s;
  const { z, vx, vy, vz } = p;
  const kind = p.kind[i];
  const flying = p.state[i] === LIE.air;
  gradeAt(world, p.tile[i], slope);
  blow(s, p, i, flying ? 1 : LOOSE.lee);
  if (flying) {
    const speed = Math.sqrt(vx[i] * vx[i] + vy[i] * vy[i] + vz[i] * vz[i]);
    const k = 1 - Math.min(0.5, (LOOSE.drag + LOOSE.air * speed) * DT * (KIND.wind[kind] > 5 ? 3 : 0.4));
    vx[i] *= k;
    vy[i] *= k;
    vz[i] = vz[i] * k - G * DT;
    p.spin[i] += speed * DT * 0.8;
    if (LONG[kind] === 1) p.angle[i] += (p.spin[i] > 0 ? 1 : -1) * Math.min(6, speed) * 0.45 * DT;
  } else roll(s, p, i, kind);
  move(s, p, i);
  if (p.alive[i] === 0 || p.state[i] === LIE.afloat || p.state[i] === LIE.sink) return;
  const rise = slope.x * vx[i] + slope.y * vy[i];
  if (p.state[i] === LIE.air) {
    z[i] += (vz[i] - rise) * DT;
    if (z[i] <= 0) land(s, p, i, rise);
    return;
  }
  // The ground falls away faster than the body does: it flies on.
  const free = vz[i] - G * DT;
  if (free > rise + LOOSE.hop) {
    z[i] = (free - rise) * DT;
    vz[i] = free;
    p.state[i] = LIE.air;
    p.wake(i);
  } else vz[i] = rise;
}

/** Downhill pull against the hold of the ground; long bodies roll across their axis and slide along it. */
function roll(s: Sim, p: Loose, i: number, kind: number): void {
  const { world, rng } = s;
  const { vx, vy } = p;
  const tile = p.tile[i];
  const steep = G / (1 + slope.x * slope.x + slope.y * slope.y);
  vx[i] -= slope.x * steep * DT;
  vy[i] -= slope.y * steep * DT;
  const rough = roughAt(world, tile) * DT;
  const reach = Math.max(0.18, p.radius[i] * (kind === THING.log ? 0.45 : 1));
  let speed = Math.sqrt(vx[i] * vx[i] + vy[i] * vy[i]);
  if (LONG[kind] === 1 && speed > 0) {
    const c = Math.cos(p.angle[i]);
    const n = Math.sin(p.angle[i]);
    const along = slowed(vx[i] * c + vy[i] * n, KIND.slide[kind] * rough);
    const across = slowed(vy[i] * c - vx[i] * n, KIND.roll[kind] * rough);
    vx[i] = along * c - across * n;
    vy[i] = along * n + across * c;
    p.spin[i] += (across * DT) / reach;
    speed = Math.sqrt(vx[i] * vx[i] + vy[i] * vy[i]);
    // It swings round until it lies across its way.
    if (speed > 0.3) p.angle[i] -= ((along * across) / (speed * speed) + (across === 0 ? 0.05 : 0)) * Math.min(1, speed * 0.4) * LOOSE.turn * DT;
  } else if (speed > 0) {
    const left = slowed(speed, KIND.roll[kind] * rough) / speed;
    vx[i] *= left;
    vy[i] *= left;
    speed *= left;
    if (ROUND[kind] === 1) {
      p.spin[i] += (speed * DT) / reach;
      // It has no axis of its own: it rolls around the one that lies across its way.
      if (speed > 0.5) p.angle[i] = Math.atan2(-vx[i], vy[i]);
    }
  }
  const k = 1 - Math.min(0.5, LOOSE.air * speed * DT);
  vx[i] *= k;
  vy[i] *= k;
  if (speed < LOOSE.still) return;
  if (ROUND[kind] === 1 && speed > LOOSE.jolt.from && rng.float() < LOOSE.jolt.chance) {
    p.vz[i] = speed * LOOSE.jolt.up + G * DT;
    return;
  }
  if (p.mass[i] >= LOOSE.trail.mass) track(s, p, i, speed);
}

const slowed = (v: number, by: number): number => (v > by ? v - by : v < -by ? v + by : 0);

/** What is heavy leaves a mark, dust, and a sound behind. */
function track(s: Sim, p: Loose, i: number, speed: number): void {
  const { world, effects } = s;
  if (speed < 1.5) return;
  const beat = s.tick + i;
  const wet = world.water[p.tile[i]] === WATER.river;
  if (beat % LOOSE.trail.dust === 0) effects.burst(wet ? 'splash' : 'dust', p.x[i], p.y[i] + 0.1, Math.min(1, 0.12 + speed * 0.05 * Math.sqrt(p.size[i])));
  if (beat % 7 === 0 && p.kind[i] === THING.boulder) effects.sound('roll', p.x[i], p.y[i], Math.min(1, speed * 0.07) * Math.sqrt(p.size[i]), 1.25 - p.size[i] * 0.3);
}

/** One step; asks the tile it enters. */
export function move(s: Sim, p: Loose, i: number): void {
  const { world } = s;
  const { x, y, vx, vy } = p;
  let nx = x[i] + vx[i] * DT;
  let ny = y[i] + vy[i] * DT;
  if (nx < 0.5 || nx > world.w - 0.5) {
    nx = Math.min(world.w - 0.5, Math.max(0.5, nx));
    vx[i] *= -0.4;
  }
  if (ny < 0.5 || ny > world.h - 0.5) {
    ny = Math.min(world.h - 0.5, Math.max(0.5, ny));
    vy[i] *= -0.4;
  }
  const before = p.tile[i];
  const tile = Math.floor(ny) * world.w + Math.floor(nx);
  if (tile !== before) {
    if (blocked(s, p, i, before, tile)) return;
    if (p.alive[i] === 0) return;
    p.tile[i] = tile;
    if (p.state[i] === LIE.land) enter(s, p, i, tile);
  }
  x[i] = nx;
  y[i] = ny;
}

/** Rolls onto another tile. */
function enter(s: Sim, p: Loose, i: number, tile: number): void {
  const { world } = s;
  if (soaks(world, p, i, tile)) return plunge(s, p, i, 0);
  if (p.mass[i] < LOOSE.trail.mass) return;
  const fast = p.vx[i] * p.vx[i] + p.vy[i] * p.vy[i] > 2.5;
  if (!fast || world.water[tile] !== WATER.none) return;
  if (world.crop[tile] >= CROP.sown && p.mass[i] > 3) {
    world.crop[tile] = CROP.tilled;
    world.touchGrass(tile);
  }
  if (world.grass[tile] > 40) {
    world.grass[tile] *= LOOSE.trail.grass;
    world.touchGrass(tile);
  }
}

/** Comes down: jumps up again, or stays. `rise` is how fast the ground comes toward it. */
function land(s: Sim, p: Loose, i: number, rise: number): void {
  const { world } = s;
  const { vx, vy, vz, z } = p;
  const hit = rise - vz[i];
  const tile = p.tile[i];
  z[i] = 0;
  const speed = Math.sqrt(vx[i] * vx[i] + vy[i] * vy[i] + hit * hit);
  if (soaks(world, p, i, tile)) return plunge(s, p, i, hit);
  p.state[i] = LIE.land;
  // What it falls on, before it is slowed down.
  strike(s, p, i, speed);
  if (crash(s, p, i, tile, hit) || p.alive[i] === 0) return;
  if (hit > LOOSE.rest) thud(s, p, i, hit);
  if (p.alive[i] === 0) return;
  if (world.water[tile] === WATER.river && hit > 2) douse(s, p, i);
  const up = hit * KIND.bounce[p.kind[i]];
  if (up > LOOSE.rest) {
    vz[i] = rise + up;
    z[i] = 0.01;
    p.state[i] = LIE.air;
    // Whatever it lands on turns some of its fall into a new direction.
    vx[i] = vx[i] * 0.82 + s.rng.range(-0.08, 0.08) * hit;
    vy[i] = vy[i] * 0.82 + s.rng.range(-0.08, 0.08) * hit;
    return;
  }
  vz[i] = rise;
}
