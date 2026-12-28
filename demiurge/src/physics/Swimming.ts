import { CURRENTS, LOOSE, ROAD, THING, TICKS_PER_SECOND, WATER } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { streamAt } from '../planet/Whirlpools';
import { hurtBoat } from '../sea/Harm';
import { DX, DY, NO_FLOW, type World } from '../world/World';
import { douse } from './Breaking';
import { KIND, LIE, type Loose } from './Loose';
import type { Push } from './Push';
import { move } from './Rolling';

const DT = 1 / TICKS_PER_SECOND;
/** Ticks between two looks at wind and current; the way in between is straight. */
const LOOK = 2;
const SINKS = Math.round(LOOSE.sinks * TICKS_PER_SECOND);
/** Ticks at rest in a river after which a body is stuck. */
const STUCK = 24;

const push: Push = { x: 0, y: 0 };

/** Would the water of this tile lift a body, or swallow it? What sinks stands on the ground of the shallows. */
export function soaks(world: World, p: Loose, i: number, tile: number): boolean {
  if (KIND.density[p.kind[i]] >= 1) return world.isDeep(tile) && !world.isWadeable(tile);
  return world.water[tile] !== WATER.none || world.flood[tile] > LOOSE.lifts;
}

/** Into the water with a splash. `hit` is the speed of the fall. */
export function plunge(s: Sim, p: Loose, i: number, hit: number): void {
  const { effects } = s;
  const { x, y, vx, vy } = p;
  const speed = Math.sqrt(vx[i] * vx[i] + vy[i] * vy[i]) + hit;
  const bulk = Math.sqrt(p.mass[i]);
  if (speed > 1) {
    effects.burst('splash', x[i], y[i], Math.min(2.4, 0.25 + speed * bulk * 0.035));
    effects.sound('splash', x[i], y[i], Math.min(1.5, 0.2 + speed * bulk * 0.03), 1.5 / (0.8 + bulk * 0.25));
    if (hit > 8 && p.mass[i] > 5) swamp(s, x[i], y[i], p.mass[i] * hit);
  }
  if (hit > 2) douse(s, p, i);
  p.z[i] = p.vz[i] = 0;
  p.quiet[i] = 0;
  p.bed[i] = -1;
  if (KIND.density[p.kind[i]] >= 1) {
    vx[i] *= 0.2;
    vy[i] *= 0.2;
    p.state[i] = LIE.sink;
    return;
  }
  vx[i] *= 0.6;
  vy[i] *= 0.6;
  p.state[i] = LIE.afloat;
}

/** Something heavy comes down beside a boat, or on it. */
function swamp(s: Sim, x: number, y: number, force: number): void {
  const { fleet } = s.boats;
  for (let b = 0; b < fleet.count; b++) {
    if (fleet.alive[b] === 0) continue;
    const far = Math.hypot(fleet.x[b] - x, fleet.y[b] - y);
    if (far < 1.6) hurtBoat(s, b, force * LOOSE.wreck.share * (far < 0.9 ? 1 : 0.3), 'struck');
  }
}

/** Speed of the water on a tile. As long as nobody says how brooks run, they run along their beds at a leisurely pace. */
export function currentAt(s: Sim, tile: number, out: Push): number {
  const speed = s.waters.currentAt(tile, out);
  if (speed > 0) return speed;
  const { world } = s;
  const d = world.flowDir[tile];
  const water = world.water[tile];
  if (d === NO_FLOW || (water !== WATER.river && water !== WATER.lake)) return 0;
  const pace = water === WATER.lake ? LOOSE.lake : LOOSE.brook + LOOSE.river * Math.log2(1 + world.flow[tile] * 0.05);
  const far = d % 2 === 0 ? 1 : Math.SQRT2;
  out.x = (DX[d] * pace) / far;
  out.y = (DY[d] * pace) / far;
  return pace;
}

/** One tick of a body in the water. */
export function swim(s: Sim, p: Loose, i: number): void {
  const { world } = s;
  if (p.state[i] === LIE.sink) return sink(s, p, i);
  const tile = p.tile[i];
  const water = world.water[tile];
  if (water === WATER.river) {
    if (p.bed[i] !== tile) {
      const from = p.bed[i];
      p.bed[i] = tile;
      if (from >= 0 && catches(s, p, i, from, tile)) return snag(s, p, i);
    }
  } else if (water !== WATER.none || world.flood[tile] > LOOSE.lifts) p.bed[i] = -1;
  else if (p.bed[i] < 0 || world.water[p.bed[i]] !== WATER.river || strayed(world, p, i)) return ground(p, i);
  if (((s.tick + i) & (LOOK - 1)) === 0) steer(s, p, i, LOOK * DT);
  drift(s, p, i);
  // Pressed against others that lie across the river: after a while it belongs to them.
  if (p.bed[i] < 0 || p.state[i] !== LIE.afloat) return;
  if (Math.abs(p.x[i] - p.prevX[i]) + Math.abs(p.y[i] - p.prevY[i]) > 0.02) p.quiet[i] = 0;
  else if (++p.quiet[i] > STUCK) snag(s, p, i);
}

function sink(s: Sim, p: Loose, i: number): void {
  p.x[i] += p.vx[i] * DT;
  p.y[i] += p.vy[i] * DT;
  p.vx[i] *= 0.9;
  p.vy[i] *= 0.9;
  if (p.quiet[i] % 9 === 4) s.effects.burst('ring', p.x[i], p.y[i], 1);
  if (++p.quiet[i] > SINKS) p.release(i);
}

/** The water has carried it onto the land. */
function ground(p: Loose, i: number): void {
  p.state[i] = LIE.land;
  p.bed[i] = -1;
  p.quiet[i] = 0;
  p.vx[i] *= 0.6;
  p.vy[i] *= 0.6;
}

/** Has it left the line from the middle of its bed to the next one? */
function strayed(world: World, p: Loose, i: number): boolean {
  const { w } = world;
  const bed = p.bed[i];
  const d = world.flowDir[bed];
  const dx = p.x[i] - (bed % w) - 0.5;
  const dy = p.y[i] - ((bed / w) | 0) - 0.5;
  if (d === NO_FLOW) return Math.max(Math.abs(dx), Math.abs(dy)) > LOOSE.banks;
  const far = d % 2 === 0 ? 1 : Math.SQRT2;
  const [ux, uy] = [DX[d] / far, DY[d] / far];
  const along = dx * ux + dy * uy;
  return along < -LOOSE.banks || along > far + LOOSE.banks || Math.abs(dx * uy - dy * ux) > LOOSE.banks;
}

/** Current, wind and waves: the body takes on their speed, a light one sooner. */
function steer(s: Sim, p: Loose, i: number, dt: number): void {
  const { world } = s;
  const { x, y, vx, vy } = p;
  const kind = p.kind[i];
  const bed = p.bed[i];
  let tx = 0;
  let ty = 0;
  if (bed >= 0) {
    const speed = currentAt(s, bed, push);
    const d = world.flowDir[bed];
    [tx, ty] = [push.x, push.y];
    // The middle of the stream runs from bed to bed; only a flood goes its own way.
    if (d !== NO_FLOW && world.flood[bed] <= LOOSE.lifts) {
      const ax = (bed % world.w) + DX[d] + 0.5 - x[i];
      const ay = ((bed / world.w) | 0) + DY[d] + 0.5 - y[i];
      const far = Math.max(0.05, Math.sqrt(ax * ax + ay * ay));
      tx = (ax / far) * speed;
      ty = (ay / far) * speed;
    }
  } else {
    const tile = p.tile[i];
    if (currentAt(s, tile, push) > 0) [tx, ty] = [push.x, push.y];
    if (world.isDeep(tile)) {
      streamAt(s, x[i], y[i], push);
      tx += push.x * CURRENTS.carries;
      ty += push.y * CURRENTS.carries;
      const catches = LOOSE.windage * Math.min(1.5, 0.5 + KIND.wind[kind] * 0.1);
      if (s.air.at(x[i], y[i], push) > 0) {
        tx += push.x * catches;
        ty += push.y * catches;
      }
      if (s.seas.swellAt(x[i], y[i], push) > 0) {
        tx += push.x * LOOSE.swell;
        ty += push.y * LOOSE.swell;
      }
    }
  }
  const k = Math.min(1, (LOOSE.grip * (bed >= 0 ? LOOSE.bedGrip : 1) * dt) / Math.cbrt(Math.max(0.2, p.mass[i])));
  vx[i] += (tx - vx[i]) * k;
  vy[i] += (ty - vy[i]) * k;
  if (kind !== THING.log && kind !== THING.plank && kind !== THING.barrel) return;
  const speed = Math.sqrt(vx[i] * vx[i] + vy[i] * vy[i]);
  if (speed < 0.15) return;
  // Long bodies swim lengthwise down a river; on the open sea they turn slowly as they please.
  const c = Math.cos(p.angle[i]);
  const n = Math.sin(p.angle[i]);
  const along = (vx[i] * c + vy[i] * n) / speed;
  const across = (vy[i] * c - vx[i] * n) / speed;
  p.angle[i] += along * across * (bed >= 0 ? LOOSE.align : 0.12) * Math.min(1.5, speed) * dt;
}

function drift(s: Sim, p: Loose, i: number): void {
  const { world } = s;
  if (p.bed[i] < 0) return coast(s, p, i);
  const { x, y, vx, vy } = p;
  const nx = Math.min(world.w - 0.5, Math.max(0.5, x[i] + vx[i] * DT));
  const ny = Math.min(world.h - 0.5, Math.max(0.5, y[i] + vy[i] * DT));
  const tile = Math.floor(ny) * world.w + Math.floor(nx);
  // The corner of a house at the bank: the river goes on.
  if (tile !== p.tile[i] && world.solid[tile] !== 0 && world.water[tile] === WATER.none) return void (vx[i] = vy[i] = 0);
  p.tile[i] = tile;
  x[i] = nx;
  y[i] = ny;
}

/** Over open water, and onto the beach. */
function coast(s: Sim, p: Loose, i: number): void {
  const { world } = s;
  move(s, p, i);
  if (p.alive[i] === 0 || p.state[i] !== LIE.afloat || soaks(world, p, i, p.tile[i])) return;
  ground(p, i);
  if (p.vx[i] * p.vx[i] + p.vy[i] * p.vy[i] > 0.2) s.effects.burst('droplets', p.x[i], p.y[i], 0.6);
}

/** Does something hold it here: a bridge, or a sharp bend of a narrow brook? Only what is long gets caught. */
function catches(s: Sim, p: Loose, i: number, from: number, tile: number): boolean {
  const { world, rng } = s;
  const kind = p.kind[i];
  if (kind !== THING.log && kind !== THING.plank && kind !== THING.floe) return false;
  const { jam } = LOOSE;
  if (world.flood[tile] > LOOSE.lifts) return false;
  if (world.road[tile] >= ROAD.road) return rng.chance(jam.bridge);
  if (world.flow[tile] > jam.brook) return false;
  const turn = Math.abs(world.flowDir[from] - world.flowDir[tile]) & 7;
  return (turn === 2 || turn === 6 || turn === 3 || turn === 5) && rng.chance(jam.bend);
}

/** Lies across the river until something sets it free. */
function snag(s: Sim, p: Loose, i: number): void {
  if (p.vx[i] * p.vx[i] + p.vy[i] * p.vy[i] > 0.3) s.effects.sound('knock', p.x[i], p.y[i], 0.5, 0.9);
  p.quiet[i] = 0;
  p.rest(i);
}

/** Is a body that swims lying still because something holds it? */
export const snagged = (p: Loose, i: number): boolean => p.state[i] === LIE.afloat && p.turn[i] < 0;

