import { LOOSE, REFERENCE_AREA, THING, WATER } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { kindle, molder } from './Breaking';
import { KIND, LIE, type Loose } from './Loose';
import { slips } from './Rolling';
import { snagged, soaks } from './Swimming';

/** One look at a body: has its time come, or the ground under it changed? The awake ones only grow older. */
export function look(s: Sim, p: Loose, i: number): void {
  const { world, rng } = s;
  if (p.state[i] === LIE.held || p.state[i] === LIE.sink) return;
  const tile = p.tile[i];
  const swims = p.state[i] === LIE.afloat;
  // Wood drinks water, and one day it goes down.
  if (swims) p.until[i] -= Math.round((LOOSE.soaked - 1) * LOOSE.look);
  if (p.kind[i] === THING.floe) melt(s, p, i);
  if (p.alive[i] === 0) return;
  if (s.tick >= p.until[i]) return perish(s, p, i);
  if (p.turn[i] >= 0) return;
  if (world.fire[tile] !== 0) kindle(p, i);
  if (world.lava[tile] !== 0) return melted(s, p, i);
  if (swims) {
    if (!soaks(world, p, i, tile) && p.bed[i] < 0) p.wake(i);
    else if (snagged(p, i) && (world.flood[tile] > LOOSE.lifts || rng.chance(LOOSE.jam.loose))) loosen(p, i);
    return;
  }
  // A house was built over it.
  if (world.solid[tile] !== 0) return aside(s, p, i);
  if (soaks(world, p, i, tile) || slips(s, p, i)) p.wake(i);
}

/** Lava takes everything. */
function melted(s: Sim, p: Loose, i: number): void {
  s.effects.burst(KIND.burns[p.kind[i]] > 0 ? 'embers' : 'sparks', p.x[i], p.y[i], 1, 0.2);
  s.effects.burst('smoke', p.x[i], p.y[i], 1);
  p.release(i);
}

/** Its time is over: rotten, melted, or full of water. */
function perish(s: Sim, p: Loose, i: number): void {
  if (p.state[i] === LIE.air) return;
  if (p.state[i] === LIE.afloat && p.kind[i] !== THING.floe) {
    p.state[i] = LIE.sink;
    p.quiet[i] = 0;
    p.wake(i);
    return;
  }
  molder(s, p, i);
  p.release(i);
}

/** Ice becomes less where it is warm. */
function melt(s: Sim, p: Loose, i: number): void {
  const warm = s.seasons.airAt(s.world, p.tile[i]);
  if (warm > 0) p.until[i] -= Math.round(warm * LOOSE.look * 0.35);
}

/** One comes free, and what leaned on it too. */
function loosen(p: Loose, i: number): void {
  p.wake(i);
  for (let j = p.near(p.x[i], p.y[i]); j >= 0; j = p.next[j]) {
    if (snagged(p, j) && Math.hypot(p.x[j] - p.x[i], p.y[j] - p.y[i]) < 2.2) p.wake(j);
  }
}

function aside(s: Sim, p: Loose, i: number): void {
  const tile = s.buildings.beside(s.world, p.tile[i]);
  if (tile < 0) return p.release(i);
  p.x[i] = p.prevX[i] = (tile % s.world.w) + 0.5;
  p.y[i] = p.prevY[i] = ((tile / s.world.w) | 0) + 0.5;
  p.tile[i] = tile;
  p.place(i);
  p.wake(i);
}

/** Ice that drifts about, per area of the largest world. */
export function floesIn({ world, things }: Sim): number {
  const { pool } = things;
  let n = 0;
  for (let i = 0; i < pool.top; i++) if (pool.alive[i] === 1 && pool.kind[i] === THING.floe) n++;
  return n / (world.size / REFERENCE_AREA);
}

/** In the warm half of the year ice breaks off the coldest coasts, once per second a little. */
export function calve(s: Sim): void {
  const { world, rng, things } = s;
  const { chance, most, cold, tries } = LOOSE.floes;
  if (s.seasons.swing < 0 || !rng.chance(chance * (world.size / REFERENCE_AREA))) return;
  if (floesIn(s) >= most) return;
  for (let k = 0; k < tries; k++) {
    const x = rng.range(3, world.w - 3);
    const y = rng.range(3, world.h - 3);
    const tile = world.at(x, y);
    if (world.water[tile] !== WATER.ocean || world.temperature[tile] > cold) continue;
    if (world.landmass[world.at(x + 2, y)] <= 0 && world.landmass[world.at(x - 2, y)] <= 0 && world.landmass[world.at(x, y + 2)] <= 0 && world.landmass[world.at(x, y - 2)] <= 0) continue;
    things.drop(s, 'floe', x, y, 0, 0, 0, 0, { size: rng.range(0.6, 1.25), source: 'ice', look: rng.int(0, 3) });
    s.effects.burst('snow', x, y, 0.6);
    return;
  }
}
