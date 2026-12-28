import { AQUIFER, CLIMATE, CURRENTS, METERS_TOP, SEA, WATER } from '../engine/config';
import { Noise } from '../engine/Noise';
import type { Rng } from '../engine/Rng';
import { Currents } from './Currents';
import { landHeight, type World } from './World';

const DIAGONAL = Math.SQRT2;

/** Two-pass chamfer distance (Rosenfeld and Pfaltz) from every tile where `near[i] === 0`. */
export function* spreadDistance(near: Float32Array, w: number, h: number): Generator<number> {
  for (let y = 0; y < h; y++) {
    if ((y & 127) === 127) yield (0.5 * y) / h;
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      let d = near[i];
      if (x > 0) d = Math.min(d, near[i - 1] + 1);
      if (y > 0) {
        d = Math.min(d, near[i - w] + 1);
        if (x > 0) d = Math.min(d, near[i - w - 1] + DIAGONAL);
        if (x < w - 1) d = Math.min(d, near[i - w + 1] + DIAGONAL);
      }
      near[i] = d;
    }
  }
  for (let y = h - 1; y >= 0; y--) {
    if ((y & 127) === 0) yield 1 - (0.5 * y) / h;
    for (let x = w - 1; x >= 0; x--) {
      const i = y * w + x;
      let d = near[i];
      if (x < w - 1) d = Math.min(d, near[i + 1] + 1);
      if (y < h - 1) {
        d = Math.min(d, near[i + w] + 1);
        if (x < w - 1) d = Math.min(d, near[i + w + 1] + DIAGONAL);
        if (x > 0) d = Math.min(d, near[i + w - 1] + DIAGONAL);
      }
      near[i] = d;
    }
  }
}

/** Temperature and the part of moisture that does not depend on rivers. Kept for live edits. */
export class Climate {
  /** Fixed random parts, so an edited tile is re-derived exactly like a generated one. */
  readonly warmth: Float32Array;
  readonly humidity: Float32Array;
  /** Degrees by which the whole world is warmer now than it was made. */
  shift = 0;
  /** What the sea does to the land behind its coasts. */
  readonly currents = new Currents();
  private readonly fromSea: Float32Array;
  /** Rain of every row by itself, and blended with its neighbors. */
  private readonly rows: Float32Array;
  private readonly rain: Float32Array;

  constructor(
    private readonly world: World,
    rng: Rng,
  ) {
    const { w, h, size } = world;
    const noise = new Noise(rng);
    this.warmth = new Float32Array(size);
    this.humidity = new Float32Array(size);
    this.fromSea = new Float32Array(size);
    this.rows = new Float32Array(size);
    this.rain = new Float32Array(size);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const v = y / h;
        const i = y * w + x;
        this.warmth[i] = noise.fbm(u * 5, v * 5 + 40, 3) * CLIMATE.noise;
        this.humidity[i] = 0.5 + 0.5 * Math.max(-1, Math.min(1, noise.fbm(u * 4 + 80, v * 4, 4) * 1.5));
      }
    }
  }

  /** Recomputes temperature and moisture of the whole map from the current heights and waters. */
  *derive(): Generator<number> {
    const { world, fromSea } = this;
    const { w, h, height, temperature, moisture, water, params, riverDistance: fromRiver } = world;
    const flat = params.kind === 'grassland';
    const { currents } = this;
    yield* currents.solve(world);
    for (let y = 0; y < h; y++) {
      const base = this.base(Math.abs((y + 0.5) / h - 0.5) * 2);
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        temperature[i] = base - this.lapse(height[i]) + this.warmth[i] + currents.heatAt(x + 0.5, y + 0.5);
      }
      if ((y & 63) === 63) yield (0.3 * y) / h;
    }

    const far = w + h;
    for (let i = 0; i < world.size; i++) {
      const kind = water[i];
      fromSea[i] = kind === WATER.ocean || kind === WATER.lake || (kind === 0 && height[i] < SEA) ? 0 : far;
      fromRiver[i] = kind === WATER.river || kind === WATER.lake ? 0 : far;
    }
    yield 0.3;
    for (const p of spreadDistance(fromSea, w, h)) yield 0.3 + p * 0.15;
    for (const p of spreadDistance(fromRiver, w, h)) yield 0.45 + p * 0.15;

    const { rain } = this;
    for (const p of this.rainShadow(rain)) yield 0.6 + p * 0.2;
    const reach = w * CLIMATE.waterReach;
    for (let i = 0; i < world.size; i++) {
      const value = flat
        ? CLIMATE.flatMoisture + this.humidity[i] * 0.1
        : CLIMATE.moistureBase +
        CLIMATE.moistureNoise * this.humidity[i] +
        CLIMATE.moistureWater * Math.exp(-fromSea[i] / reach) +
        CLIMATE.moistureRain * rain[i] +
        CLIMATE.riverMoisture * Math.exp(-fromRiver[i] / CLIMATE.riverReach) +
        params.moisture * 0.4 +
        CURRENTS.damp * currents.heatAt((i % w) + 0.5, ((i / w) | 0) + 0.5) +
        AQUIFER.damp * (world.groundAt(i) - AQUIFER.usual) +
        world.bog[i] / 255;
      moisture[i] = Math.min(1, Math.max(0, value));
      if ((i & 32767) === 32767) yield 0.8 + (0.2 * i) / world.size;
    }
  }

  /**
   * Wind-driven rain: every row is swept west to east by a parcel of air that fills over water and
   * rains out where the ground rises, so the lee of a mountain range stays dry.
   */
  private *rainShadow(out: Float32Array): Generator<number> {
    const { w, h, height } = this.world;
    const rain = this.rows;
    // The preview is coarser: the same slope spans fewer, taller steps.
    const step = 512 / w;
    for (let y = 0; y < h; y++) {
      let air: number = CLIMATE.airStart;
      let previous = height[y * w];
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const here = height[i];
        if (here < SEA) air = Math.min(1, air + CLIMATE.airRefill * step);
        else {
          const rise = Math.max(0, here - Math.max(SEA, previous));
          air = Math.max(0, air - air * (CLIMATE.airLoss * step + rise * CLIMATE.airUplift));
        }
        rain[i] = air;
        previous = here;
      }
    }
    yield 0.4;
    // Rows are independent, so blend them vertically.
    const reach = Math.max(1, Math.round(w / 128));
    for (let y = 0; y < h; y++) {
      if ((y & 127) === 127) yield 0.4 + (0.6 * y) / h;
      for (let x = 0; x < w; x++) {
        let sum = 0;
        for (let k = -2; k <= 2; k++) {
          const row = Math.min(h - 1, Math.max(0, y + k * reach));
          sum += rain[row * w + x];
        }
        out[y * w + x] = sum / 5;
      }
    }
  }

  /** Temperature of one tile whose height has just changed. */
  temperatureAt(i: number): number {
    const { world } = this;
    const latitude = Math.abs((((i / world.w) | 0) + 0.5) / world.h - 0.5) * 2;
    return this.base(latitude) - this.lapse(world.height[i]) + this.warmth[i] + this.currents.heatAt((i % world.w) + 0.5, ((i / world.w) | 0) + 0.5);
  }

  private base(latitude: number): number {
    const { params } = this.world;
    const { equator, poles, flatTemperature } = CLIMATE;
    return (params.kind === 'grassland' ? flatTemperature : equator + (poles - equator) * latitude) + params.temperature + this.shift;
  }

  private lapse(height: number): number {
    return ((Math.max(0, landHeight(height)) * METERS_TOP) / 1000) * CLIMATE.lapsePerKm;
  }
}
