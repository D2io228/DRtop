import { BIOMES, SEA, TALUS, TERRAFORM } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { DX, DY, landHeight, type World } from '../world/World';

const SANDY = Uint8Array.from(BIOMES, (b) => (b.material === 'sand' ? 1 : 0));
const STEP = [1, Math.SQRT2, 1, Math.SQRT2, 1, Math.SQRT2, 1, Math.SQRT2];
/** What the ground is made of where a power has put it; `same` leaves it as it was. */
export const EARTH = { same: -1, natural: 0, hills: 1, rock: 2 } as const;
/** Movements smaller than this are the end of a slide. */
const REST = 0.0003;

/** Thermal erosion over a list of loose tiles: what is too steep slides to its neighbors. */
export class Landslide {
  /** Region of the whole edit, in which earth may move. */
  private x0 = Infinity;
  private y0 = Infinity;
  private x1 = -1;
  private y1 = -1;
  private now: Int32Array;
  private next: Int32Array;
  private loose = 0;
  private leftMs = 0;
  private readonly queued: Uint8Array;
  private readonly earth: Uint8Array;
  private readonly share = new Float32Array(8);

  constructor(
    private readonly world: World,
    private readonly onMove: (i: number) => void,
  ) {
    this.now = new Int32Array(world.size);
    this.next = new Int32Array(world.size);
    this.queued = new Uint8Array(world.size);
    this.earth = new Uint8Array(world.size);
  }

  get active(): boolean {
    return this.loose > 0;
  }

  /** This tile has a new height and may slide. */
  loosen(i: number, earth: number): void {
    if (earth !== EARTH.same) this.earth[i] = earth;
    this.leftMs = TERRAFORM.seconds * 1000;
    if (this.queued[i] !== 0) return;
    if (this.loose === 0) {
      this.x0 = this.y0 = Infinity;
      this.x1 = this.y1 = -1;
    }
    this.queued[i] = 1;
    this.now[this.loose++] = i;
    const { w } = this.world;
    const { reach } = TERRAFORM;
    const x = i % w;
    const y = (i / w) | 0;
    this.x0 = Math.min(this.x0, x - reach);
    this.y0 = Math.min(this.y0, y - reach);
    this.x1 = Math.max(this.x1, x + reach);
    this.y1 = Math.max(this.y1, y + reach);
  }

  update(s: Sim, dtMs: number): void {
    this.leftMs -= dtMs;
    const passes = Math.max(1, Math.min(6, Math.round((dtMs * TERRAFORM.passesPerSecond) / 1000)));
    let dust = 2;
    for (let pass = 0; pass < passes && this.loose > 0; pass++) {
      const { now, next, queued } = this;
      let n = 0;
      for (let k = 0; k < this.loose; k++) queued[now[k]] = 0;
      for (let k = 0; k < this.loose; k++) {
        const i = now[k];
        const moved = this.leftMs > 0 ? this.slide(i) : 0;
        if (moved === 0) continue;
        if (moved > 0.0016 && dust > 0 && s.rng.float() < 0.05) {
          dust--;
          const { w } = this.world;
          s.effects.burst('dust', (i % w) + 0.5, ((i / w) | 0) + 0.5, 0.7);
          s.effects.sound('rumble', (i % w) + 0.5, ((i / w) | 0) + 0.5, 0.4);
        }
        n = this.wake(i, n);
      }
      this.now = next;
      this.next = now;
      this.loose = n;
    }
  }

  private allows(x: number, y: number): boolean {
    return x >= this.x0 && y >= this.y0 && x <= this.x1 && y <= this.y1 && this.world.inside(x, y);
  }

  /** The tile and its neighbors go into the next pass. */
  private wake(i: number, count: number): number {
    const { w } = this.world;
    const { next, queued } = this;
    const x = i % w;
    const y = (i / w) | 0;
    let n = count;
    for (let d = -1; d < 8; d++) {
      const nx = d < 0 ? x : x + DX[d];
      const ny = d < 0 ? y : y + DY[d];
      if (!this.allows(nx, ny)) continue;
      const j = ny * w + nx;
      if (queued[j] !== 0) continue;
      queued[j] = 1;
      next[n++] = j;
    }
    return n;
  }

  /** Steepest slope this tile holds. */
  private talus(i: number): number {
    const { world, earth } = this;
    if (world.height[i] < SEA) return TERRAFORM.submerged;
    if (earth[i] === EARTH.rock) return TERRAFORM.mountains;
    if (earth[i] === EARTH.hills) return TERRAFORM.hills;
    if (landHeight(world.height[i]) > TERRAFORM.rocky) return TALUS.rock;
    return SANDY[world.biome[i]] === 1 ? TALUS.sand : TALUS.soil;
  }

  /** Returns how much earth has moved. */
  private slide(i: number): number {
    const { world, share, earth } = this;
    const { height, w } = world;
    const x = i % w;
    const y = (i / w) | 0;
    const here = height[i];
    const talus = this.talus(i);
    // Land does not pour into the depths of the sea: the shore keeps its foot.
    const floor = here >= SEA ? SEA - TERRAFORM.shoreFoot : 0;
    let total = 0;
    let most = 0;
    for (let d = 0; d < 8; d++) {
      share[d] = 0;
      const nx = x + DX[d];
      const ny = y + DY[d];
      if (!this.allows(nx, ny)) continue;
      const excess = here - Math.max(floor, height[ny * w + nx]) - talus * STEP[d];
      if (excess <= 0) continue;
      share[d] = excess;
      total += excess;
      if (excess > most) most = excess;
    }
    if (most < REST) return 0;
    const amount = most * TERRAFORM.flow;
    height[i] = here - amount;
    this.onMove(i);
    for (let d = 0; d < 8; d++) {
      if (share[d] === 0) continue;
      const j = i + DY[d] * w + DX[d];
      height[j] += (amount * share[d]) / total;
      if (earth[j] < earth[i]) earth[j] = earth[i];
      this.onMove(j);
    }
    return amount;
  }
}
