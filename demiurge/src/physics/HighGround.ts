import { FLOOD, WATCH, WATER } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { DREAD, type Heat } from '../sim/Heat';
import { DX, DY } from '../world/World';

/**
 * Whoever sees water rise around them runs to the highest dry ground they can see. Water that only stands there
 * frightens nobody who is dry.
 */
export function fearWater(s: Sim, px: number, py: number, out: Heat): void {
  const { world, waters, floods } = s;
  const own = world.at(px, py);
  // Swimmers and sailors have other worries, and so has everything that lives in the water.
  if (own < 0 || world.isDeep(own)) return;
  const wet = world.water[own] === WATER.none && world.flood[own] >= FLOOD.wet;
  const wave = s.greatWaves.list.length > 0;
  let near = wet ? 0.4 : Infinity;
  for (const far of WATCH.looks) {
    if (near < far) break;
    for (let d = 0; d < 8; d++) {
      const i = world.at(px + DX[d] * far, py + DY[d] * far);
      if (i < 0) continue;
      if (world.isDeep(i) ? wave && waters.surfaceAt(i) > WATCH.swell : world.flood[i] >= FLOOD.wet && world.water[i] === WATER.none && waters.trendAt(i) > 0 && !(floods.at(world, i)?.crested ?? false)) near = far;
    }
  }
  if (near > WATCH.near + 2 || near >= out.fireAt) return;
  let best = -Infinity;
  let [dx, dy] = [0, 0];
  for (const far of WATCH.uphill) {
    for (let d = 0; d < 8; d++) {
      const long = (d & 1) === 0 ? far : far * Math.SQRT1_2;
      const i = world.at(px + DX[d] * long, py + DY[d] * long);
      if (i < 0 || world.isDeep(i)) continue;
      const worth = world.height[i] - world.height[own] - waters.depthAt(i) * 2 - (world.water[i] === WATER.river ? 0.01 : 0);
      if (worth <= best) continue;
      best = worth;
      dx = DX[d];
      dy = DY[d];
    }
  }
  if (best === -Infinity) return;
  // Fear drives away from a point: the one that lies opposite the way up.
  const long = Math.hypot(dx, dy);
  out.fireAt = Math.min(near, WATCH.near);
  out.fireX = px - (dx / long) * out.fireAt;
  out.fireY = py - (dy / long) * out.fireAt;
  out.dragon = DREAD.water;
}
