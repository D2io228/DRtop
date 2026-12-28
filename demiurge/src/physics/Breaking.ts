import { LOOSE, secondsToTicks, THING, THINGS, WATER } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { KIND, LIE, type Loose } from './Loose';

const BURNS = Uint16Array.from(KIND.burns, (seconds) => (seconds > 0 ? secondsToTicks(seconds) : 0));

/** Hits the ground, or something hard: sound, dust, and too much for what is brittle. */
export function thud(s: Sim, p: Loose, i: number, hit: number): void {
  const { effects } = s;
  const { x, y } = p;
  const kind = p.kind[i];
  const force = p.mass[i] * hit;
  if (kind === THING.boulder) {
    effects.sound('thud', x[i], y[i], Math.min(1.5, 0.25 + force / 160), 1.15 - Math.min(0.55, p.mass[i] / 60));
    if (force > 110) {
      effects.shake(Math.min(0.55, force / 1100), x[i], y[i]);
      effects.sound('rumble', x[i], y[i], Math.min(1.2, force / 420), 0.8);
      effects.burst('dustRing', x[i], y[i], Math.min(1, force / 700));
      effects.scatterBirds(x[i], y[i], 9);
    }
    effects.burst('debris', x[i], y[i], Math.min(1.2, force / 200));
  } else if (kind === THING.log || kind === THING.plank || kind === THING.barrel || kind === THING.crate || kind === THING.wheel) {
    effects.sound('knock', x[i], y[i], Math.min(1.1, 0.2 + force / 34), 1.35 - Math.min(0.6, p.mass[i] / 8));
  }
  effects.burst(kind === THING.thatch || kind === THING.hay ? 'straw' : kind === THING.floe ? 'snow' : 'dust', x[i], y[i], Math.min(1.8, 0.2 + force / 60));
  if (KIND.breaks[kind] > 0 && hit > KIND.breaks[kind]) breakUp(s, p, i);
}

/** Pieces of it stay. */
export function breakUp(s: Sim, p: Loose, i: number): void {
  const { effects, rng } = s;
  const kind = p.kind[i];
  const [x, y, vx, vy, size, why, from] = [p.x[i], p.y[i], p.vx[i], p.vy[i], p.size[i], p.why[i], p.from[i]];
  const parts = kind === THING.boulder || kind === THING.floe;
  if (parts && size < 0.8) return;
  const look = p.look[i];
  p.release(i);
  if (parts) effects.burst(kind === THING.floe ? 'snow' : 'debris', x, y, 1.6);
  else effects.burst('planks', x, y, 0.8);
  effects.sound(parts ? 'crack' : 'crumble', x, y, 0.7, parts ? 1.3 : 1.5);
  const n = parts ? rng.int(2, 3) : rng.int(1, 2);
  for (let k = 0; k < n; k++) {
    const a = rng.range(0, Math.PI * 2);
    const v = rng.range(1, 3);
    s.things.drop(s, parts ? THINGS[kind] : 'plank', x + Math.cos(a) * 0.3, y + Math.sin(a) * 0.3, 0.2, vx * 0.6 + Math.cos(a) * v, vy * 0.6 + Math.sin(a) * v, rng.range(1.5, 3.5), {
      size: parts ? size * 0.62 : 1, look: parts ? look : 0, source: why, from,
    });
  }
}

/** Catches fire, if it can burn. */
export function kindle(p: Loose, i: number): void {
  if (p.burning[i] !== 0 || p.state[i] === LIE.sink) return;
  p.burning[i] = BURNS[p.kind[i]];
  if (p.burning[i] > 0) p.wake(i);
}

export function douse(s: Sim, p: Loose, i: number): void {
  if (p.burning[i] === 0) return;
  p.burning[i] = 0;
  s.effects.burst('steam', p.x[i], p.y[i], 1, 0.3);
  s.effects.sound('hiss', p.x[i], p.y[i], 0.5);
}

/** One tick in flames, on land or on the water. Returns true when nothing is left. */
export function burn(s: Sim, p: Loose, i: number): boolean {
  const { effects, world, rng } = s;
  const beat = s.tick + i;
  const tile = p.tile[i];
  if (beat % 6 === 0) effects.burst('embers', p.x[i], p.y[i], 0.7, 0.3 + p.z[i]);
  if (beat % 14 === 0) effects.burst('smoke', p.x[i], p.y[i], 0.5, 0.5 + p.z[i]);
  if (beat % 20 === 0) {
    if (world.wet[tile] > 90) {
      douse(s, p, i);
      return false;
    }
    if (p.state[i] === LIE.land && world.water[tile] === WATER.none && rng.chance(0.4)) s.fire.ignite(s, tile);
  }
  if (--p.burning[i] > 0) return false;
  effects.burst('smoke', p.x[i], p.y[i], 1, 0.3);
  p.release(i);
  return true;
}

/** Trunks and beams give back what they took: a little better soil. */
export function molder({ world }: Sim, p: Loose, i: number): void {
  const tile = p.tile[i];
  if (KIND.wood[p.kind[i]] === 0 || world.landmass[tile] <= 0) return;
  world.fertility[tile] = Math.min(1, world.fertility[tile] + LOOSE.soil * Math.min(1, p.mass[i] / KIND.mass[THING.log]));
}
