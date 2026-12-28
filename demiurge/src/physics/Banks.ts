import { BANKS, FORCES, ROAD, SEA, WATER } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { DX, DY, type World } from '../world/World';
import { letsIn } from './Beds';

/** High water changes the land: beds are dug out and banks crumble where it is fast, and where it slows down it drops the mud. */
export class Banks {
  private readonly push = { x: 0, y: 0 };
  /** Earth on its way in the water (height units × tiles). */
  private carried = 0;
  private changes = 0;

  clear(): void {
    this.carried = this.changes = 0;
  }

  /** One piece of land around a tile in which water runs. */
  tick(s: Sim): void {
    const { world, waters, rng, land } = s;
    const { flow } = waters;
    if (flow.count === 0) {
      // All is calm again: do the rivers still run where they ran?
      if (this.changes > BANKS.recount) {
        this.changes = 0;
        land.recount();
      }
      return;
    }
    // Pieces, not single tiles everywhere: whatever changes is painted anew as one rectangle.
    const at = flow.tiles[rng.int(0, flow.count - 1)];
    const { w, h } = world;
    const x0 = Math.max(1, (at % w) - BANKS.reach);
    const y0 = Math.max(1, Math.floor(at / w) - BANKS.reach);
    const x1 = Math.min(w - 1, x0 + BANKS.reach * 2);
    const y1 = Math.min(h - 1, y0 + BANKS.reach * 2);
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const i = y * w + x;
        if (world.flood[i] < 30 || world.isDeep(i) || world.building[i] !== 0 || world.heaps.has(i)) continue;
        const speed = waters.currentAt(i, this.push);
        const power = waters.depthAt(i) * FORCES.meters * speed * speed;
        if (power > BANKS.bites) this.gnaw(s, i, power - BANKS.bites);
        else if (speed < BANKS.slow && this.carried > 0 && world.water[i] === WATER.none && world.road[i] === ROAD.none) this.drop(s, i);
      }
    }
  }

  /** The bed gets deeper, and the bank that the water runs against crumbles. */
  private gnaw(s: Sim, i: number, power: number): void {
    const { world } = s;
    const bite = Math.min(BANKS.most, power * BANKS.gnaws) * Math.max(BANKS.rock, Math.min(1, letsIn(world, i)));
    const { x, y } = this.push;
    // The outer bank of a bend lies straight ahead.
    const ahead = world.at((i % world.w) + 0.5 + Math.sign(Math.round(x / 2)), Math.floor(i / world.w) + 0.5 + Math.sign(Math.round(y / 2)));
    if (ahead >= 0 && ahead !== i && world.water[ahead] === WATER.none && world.building[ahead] === 0 && world.height[ahead] > world.height[i] + 0.002) this.lower(s, ahead, bite * 2);
    if (world.water[i] === WATER.river && bankOf(world, i) < BANKS.deep) this.lower(s, i, bite);
  }

  private lower(s: Sim, i: number, bite: number): void {
    const { world } = s;
    const to = Math.max(SEA + 0.0006, world.height[i] - bite);
    if (to >= world.height[i]) return;
    this.carried += world.height[i] - to;
    this.changes++;
    s.land.lay(i, to);
  }

  /** Slow water lets its mud fall. */
  private drop(s: Sim, i: number): void {
    const falls = Math.min(BANKS.silt, this.carried, s.waters.depthAt(i) * 0.1);
    if (falls < 0.00002) return;
    this.carried -= falls;
    this.changes++;
    s.land.lay(i, s.world.height[i] + falls);
  }
}

/** Height of the land around above a bed. */
export function bankOf(world: World, i: number): number {
  let low = Infinity;
  for (let d = 0; d < 8; d++) {
    const n = i + DY[d] * world.w + DX[d];
    if (world.water[n] === WATER.none) low = Math.min(low, world.height[n]);
  }
  return low === Infinity ? 0 : low - world.height[i];
}
