import { ARMS, SEA, WATER } from '../engine/config';
import { hash01 } from '../engine/Rng';
import { DX, DY, NO_FLOW, type World } from './World';

/** The rivers as `Hydrology` has just worked them out. */
interface Net {
  readonly water: Uint8Array;
  readonly level: Float32Array;
  readonly flowDir: Uint8Array;
  readonly flow: Float32Array;
}

/** Large rivers split on the flat land before the sea: from a fork a second arm finds its own way out. */
export function splitMouths(world: World, { water, level, flowDir, flow }: Net, riverFlow: number): number {
  const { w, h, size, height } = world;
  const at = (i: number, d: number): number => {
    const x = (i % w) + DX[d];
    const y = ((i / w) | 0) + DY[d];
    return x < 1 || y < 1 || x >= w - 1 || y >= h - 1 ? -1 : y * w + x;
  };
  const low = (i: number): boolean => height[i] < SEA + ARMS.low;
  const mouths: number[] = [];
  for (let i = 0; i < size; i++) {
    if (water[i] !== WATER.river || flow[i] < riverFlow * ARMS.flow || flowDir[i] === NO_FLOW) continue;
    const next = at(i, flowDir[i]);
    if (next >= 0 && water[next] === WATER.ocean) mouths.push(i);
  }
  let arms = 0;
  for (const mouth of mouths) {
    // Up the river, as long as the land is flat.
    const main = [mouth];
    const back = ARMS.back[0] + Math.floor(hash01(mouth % w, (mouth / w) | 0, 1451) * (ARMS.back[1] - ARMS.back[0] + 1));
    while (main.length <= back) {
      const i = main[main.length - 1];
      let up = -1;
      for (let d = 0; d < 8; d++) {
        const n = at(i, d);
        if (n >= 0 && water[n] === WATER.river && flowDir[n] === ((d + 4) & 7) && (up < 0 || flow[n] > flow[up])) up = n;
      }
      if (up < 0 || !low(up)) break;
      main.push(up);
    }
    if (main.length <= ARMS.back[0]) continue;
    const fork = main[main.length - 1];
    const near = new Set(main);
    for (const side of hash01(fork % w, (fork / w) | 0, 1453) < 0.5 ? [2, 6, 1, 7] : [6, 2, 7, 1]) {
      const way = findArm(fork, (flowDir[fork] + side) & 7, near, at, low, water, height);
      if (!way) continue;
      const share = flow[fork] * ARMS.share;
      for (const i of main) if (i !== fork) flow[i] = Math.max(riverFlow, flow[i] - share);
      for (const [i, d] of way) {
        water[i] = WATER.river;
        flowDir[i] = d;
        flow[i] = Math.max(riverFlow, share);
        level[i] = height[i];
      }
      arms++;
      break;
    }
  }
  return arms;
}

/** Straight on where it can, and always to the lowest ground: tiles with the way out of each, or null. */
function findArm(
  fork: number, heading: number, main: ReadonlySet<number>, at: (i: number, d: number) => number, low: (i: number) => boolean, water: Uint8Array, height: Float32Array,
): Array<[number, number]> | null {
  const way: number[] = [];
  const dirs: number[] = [];
  let i = fork;
  for (let step = 0; step < ARMS.longest; step++) {
    let best = -1;
    let least = Infinity;
    for (let turn = -1; turn <= 1; turn++) {
      const d = (heading + turn + 8) & 7;
      const n = at(i, d);
      if (n < 0) continue;
      if (water[n] === WATER.ocean) {
        dirs.push(d);
        // One tile is no arm.
        return way.length < 3 ? null : way.map((tile, k) => [tile, dirs[k + 1]]);
      }
      if (water[n] !== WATER.none || !low(n)) continue;
      let beside = 0;
      for (let e = 0; e < 8; e++) {
        const m = at(n, e);
        if (m >= 0 && m !== i && (main.has(m) || way.includes(m) || water[m] === WATER.river || water[m] === WATER.lake)) beside++;
      }
      if (beside > (step < 2 ? 2 : 0)) continue;
      const cost = height[n] + Math.abs(turn) * 0.0015;
      if (cost < least) [least, best] = [cost, d];
    }
    if (best < 0) return null;
    i = at(i, best);
    way.push(i);
    dirs.push(best);
    if (step === 1) heading = best;
  }
  return null;
}
