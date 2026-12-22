import { EROSION, SEA, TALUS } from '../engine/config';
import type { Rng } from '../engine/Rng';
import type { World } from './World';

/**
 * Droplet erosion after Hans Theobald Beyer (2015): each drop runs downhill, picks up sediment
 * where it is fast and drops it where it slows down. Carves branching valleys and sharp ridges.
 */
export function* erode(world: World, rng: Rng): Generator<number> {
  const { w, h, height } = world;
  const E = EROSION;
  const brush = buildBrush(w, E.radius);
  const total = Math.round(world.size * E.dropletsPerTile);

  for (let n = 0; n < total; n++) {
    if ((n & 255) === 255) yield n / total;
    let x = rng.range(2, w - 3);
    let y = rng.range(2, h - 3);
    // Drops that start at sea do nothing; one more try keeps the land well covered.
    if (height[(y | 0) * w + (x | 0)] < SEA) {
      x = rng.range(2, w - 3);
      y = rng.range(2, h - 3);
    }
    let dirX = 0;
    let dirY = 0;
    let speed = 1;
    let waterLeft = 1;
    let sediment = 0;
    for (let step = 0; step < E.lifetime; step++) {
      const nx = x | 0;
      const ny = y | 0;
      const i = ny * w + nx;
      const fx = x - nx;
      const fy = y - ny;
      const nw = height[i];
      const ne = height[i + 1];
      const sw = height[i + w];
      const se = height[i + w + 1];
      const here = (nw * (1 - fx) + ne * fx) * (1 - fy) + (sw * (1 - fx) + se * fx) * fy;
      if (here < SEA) break;
      const gx = (ne - nw) * (1 - fy) + (se - sw) * fy;
      const gy = (sw - nw) * (1 - fx) + (se - ne) * fx;
      dirX = dirX * E.inertia - gx * (1 - E.inertia);
      dirY = dirY * E.inertia - gy * (1 - E.inertia);
      const length = Math.sqrt(dirX * dirX + dirY * dirY);
      if (length < 1e-9) break;
      dirX /= length;
      dirY /= length;
      x += dirX;
      y += dirY;
      if (x < 2 || y < 2 || x >= w - 3 || y >= h - 3) break;

      const mx = x | 0;
      const my = y | 0;
      const j = my * w + mx;
      const ux = x - mx;
      const uy = y - my;
      const next =
        (height[j] * (1 - ux) + height[j + 1] * ux) * (1 - uy) +
        (height[j + w] * (1 - ux) + height[j + w + 1] * ux) * uy;
      const drop = next - here;
      const capacity = Math.max(-drop * speed * waterLeft * E.capacity, E.minCapacity);
      if (sediment > capacity || drop > 0) {
        const amount = drop > 0 ? Math.min(drop, sediment) : (sediment - capacity) * E.deposit;
        sediment -= amount;
        height[i] += amount * (1 - fx) * (1 - fy);
        height[i + 1] += amount * fx * (1 - fy);
        height[i + w] += amount * (1 - fx) * fy;
        height[i + w + 1] += amount * fx * fy;
      } else {
        const amount = Math.min((capacity - sediment) * E.erode, -drop);
        for (let b = 0; b < brush.offsets.length; b++) {
          height[i + brush.offsets[b]] -= amount * brush.weights[b];
        }
        sediment += amount;
      }
      speed = Math.sqrt(Math.max(0, speed * speed - drop * E.gravity));
      waterLeft *= 1 - E.evaporation;
    }
  }
}

function buildBrush(w: number, radius: number): { offsets: Int32Array; weights: Float32Array } {
  const offsets: number[] = [];
  const weights: number[] = [];
  let sum = 0;
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const weight = radius - Math.sqrt(dx * dx + dy * dy);
      if (weight <= 0) continue;
      offsets.push(dy * w + dx);
      weights.push(weight);
      sum += weight;
    }
  }
  return { offsets: Int32Array.from(offsets), weights: Float32Array.from(weights, (v) => v / sum) };
}

/** Thermal erosion: slopes steeper than the talus angle crumble onto the lowest neighbor. */
export function* crumble(world: World, passes: number): Generator<number> {
  const { w, h, height } = world;
  for (let pass = 0; pass < passes; pass++) {
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x;
        const here = height[i];
        if (here < SEA) continue;
        let low = i - 1;
        if (height[i + 1] < height[low]) low = i + 1;
        if (height[i - w] < height[low]) low = i - w;
        if (height[i + w] < height[low]) low = i + w;
        const excess = here - height[low] - TALUS.rock;
        if (excess <= 0) continue;
        height[i] -= excess * 0.25;
        height[low] += excess * 0.25;
      }
    }
    yield (pass + 1) / passes;
  }
}
