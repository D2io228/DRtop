import { SEA, VOLCANO } from '../engine/config';
import { hash01, type Rng } from '../engine/Rng';
import type { World } from '../world/World';

/** The ground a new volcano will have, tile by tile. */
export interface Cone {
  readonly tiles: Int32Array;
  readonly from: Float32Array;
  readonly to: Float32Array;
  /** 1 = becomes bare rock. */
  readonly bare: Uint8Array;
}

/** A furrow that begins at a notch of the rim and winds down the flank: here the lava will run. */
interface Furrow {
  readonly angle: number;
  readonly swing: number;
  readonly phase: number;
  readonly deep: number;
}

/** Mean height of the land around a place; the sea counts as its surface. */
function groundLevel(world: World, x: number, y: number, r: number): number {
  let sum = 0;
  let n = 0;
  for (let ty = Math.floor(y - r); ty <= y + r; ty++) {
    for (let tx = Math.floor(x - r); tx <= x + r; tx++) {
      if (!world.inside(tx, ty)) continue;
      sum += Math.max(SEA, world.height[ty * world.w + tx]);
      n++;
    }
  }
  return n === 0 ? SEA : sum / n;
}

/** The furrows lie around the mountain in uneven steps, each with its own bends. */
function makeFurrows(rng: Rng, size: number): Furrow[] {
  const [least, most] = VOLCANO.notches;
  const n = Math.round(least + (most - least) * size);
  const turn = rng.range(0, Math.PI * 2);
  return Array.from({ length: n }, (_, k) => ({
    angle: turn + ((k + rng.range(-0.22, 0.22)) / n) * Math.PI * 2, swing: rng.range(0.25, 0.6), phase: rng.range(0, 6), deep: VOLCANO.furrow * rng.range(0.7, 1.2),
  }));
}

/** 0..1: how deep in one of the furrows a place lies. */
function furrowAt(furrows: readonly Furrow[], angle: number, d: number, radius: number): number {
  let best = 0;
  for (const f of furrows) {
    const at = f.angle + f.swing * Math.sin((d / radius) * 5 + f.phase) * Math.min(1, d / radius);
    let off = Math.abs(angle - at) % (Math.PI * 2);
    if (off > Math.PI) off = Math.PI * 2 - off;
    const side = off * d;
    if (off > 1.2 || side > VOLCANO.furrowWide) continue;
    best = Math.max(best, (1 - (side / VOLCANO.furrowWide) ** 2) * (f.deep / VOLCANO.furrow));
  }
  return best;
}

/** The shape of the cone: bent flanks with gullies, a bowl at the top, and notches in its rim. */
export function shapeCone(world: World, rng: Rng, x: number, y: number, radius: number, crater: number, size: number): Cone {
  const foot = Math.max(SEA + 0.004, groundLevel(world, x, y, radius * 0.6));
  const rise = Math.min(VOLCANO.height.base + VOLCANO.height.perTile * radius, VOLCANO.height.highest - foot);
  const furrows = makeFurrows(rng, size);
  const reach = Math.ceil(radius * 1.2 + (foot - 0.02) / VOLCANO.skirt);
  const lean = rng.range(0, 6);
  const lip = crater * 1.3;
  const rim = foot + rise * (1 - Math.min(1, lip / radius)) ** VOLCANO.bend;
  const [tiles, to, bare]: [number[], number[], number[]] = [[], [], []];
  for (let ty = Math.max(1, Math.floor(y - reach)); ty <= Math.min(world.h - 2, y + reach); ty++) {
    for (let tx = Math.max(1, Math.floor(x - reach)); tx <= Math.min(world.w - 2, x + reach); tx++) {
      const i = ty * world.w + tx;
      const [dx, dy] = [tx + 0.5 - x, ty + 0.5 - y];
      const angle = Math.atan2(dy, dx);
      const far = Math.hypot(dx, dy);
      // Its foot is no circle: broad lobes, and a ragged edge.
      const lobes = 0.075 * Math.sin(angle * 2 + lean) + 0.06 * Math.sin(angle * 3 + lean * 2.3) + 0.045 * Math.sin(angle * 5 + lean * 3.7);
      const d = far * (1 + (hash01(tx, ty, 1123) - 0.5) * 0.09 + lobes * Math.min(1, far / radius));
      const furrow = furrowAt(furrows, angle, d, radius);
      const gully = (Math.sin(angle * 5 + furrows[0].phase) + 0.7 * Math.sin(angle * 11 + 1.3) + 0.4 * Math.sin(angle * 17 + 4)) / 2.1;
      const share = Math.min(1, d / radius);
      let height = d < radius
        ? foot + rise * (1 - share) ** VOLCANO.bend * (1 + gully * VOLCANO.gullies * Math.sin(share * Math.PI)) - furrow * VOLCANO.furrow * Math.min(1, (1 - share) * 3)
        : foot - (d - radius) * VOLCANO.skirt;
      if (d < crater * 0.8) height = rim - VOLCANO.bowl * (1 - (d / crater) ** 2 * 0.5);
      else if (d < lip) height = rim + VOLCANO.lip - (VOLCANO.lip + VOLCANO.notchDepth) * Math.min(1, furrow * 1.5);
      if (height <= world.height[i] + 0.001 && d > lip) continue;
      tiles.push(i);
      to.push(d > lip ? Math.max(world.height[i], height) : height);
      // Whatever comes out of the sea is naked rock.
      bare.push(height >= SEA && (world.height[i] < SEA || height - world.height[i] > VOLCANO.buries || share < 0.55 + 0.4 * hash01(tx >> 1, ty >> 1, 1129) + 0.12 * gully) ? 1 : 0);
    }
  }
  return { tiles: Int32Array.from(tiles), from: Float32Array.from(tiles, (i) => world.height[i]), to: Float32Array.from(to), bare: Uint8Array.from(bare) };
}
