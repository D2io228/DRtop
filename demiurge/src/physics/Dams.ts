import { DAMS, FORCES, WATER, WATERS } from '../engine/config';
import type { Sim } from '../engine/Sim';

/** Loose earth that lies in the bed of a river and holds its water back. */
export interface Dam {
  readonly tile: number;
  /** Height of the bed below it, and the highest it has ever been. */
  readonly bed: number;
  top: number;
  readonly from: number;
  /** Tick since which water runs over it, 0 = not yet. */
  over: number;
}

interface Burst {
  readonly tile: number;
  readonly tick: number;
}

/**
 * Whatever earth is piled up in a river bed (`Terraform.lay` keeps account of it) dams the river: what it carries every
 * day gathers behind it, rises, runs over the top, cuts the dam down, and the lake comes down the valley at once.
 */
export class Dams {
  readonly list: Dam[] = [];
  private readonly bursts: Burst[] = [];

  clear(): void {
    this.list.length = this.bursts.length = 0;
  }

  /** Did a dam burst on this tile since that tick? */
  burstAt(i: number, since: number): boolean {
    for (const { tile, tick } of this.bursts) if (tile === i && tick >= since) return true;
    return false;
  }

  tick(s: Sim): void {
    const { world } = s;
    const { heaps } = world;
    if (heaps.size === 0 && this.list.length === 0) return;
    for (const [i, bed] of heaps) if (!this.list.some(({ tile }) => tile === i)) this.list.push({ tile: i, bed, top: world.height[i], from: s.tick, over: 0 });
    for (let k = this.list.length - 1; k >= 0; k--) if (!this.hold(s, this.list[k])) this.list.splice(k, 1);
    while (this.bursts.length > 0 && s.tick - this.bursts[0].tick > DAMS.settles) this.bursts.shift();
  }

  /** One dam holds, or is cut down. False when nothing is left of it. */
  private hold(s: Sim, dam: Dam): boolean {
    const { world, waters, land } = s;
    const { height, heaps } = world;
    const { tile, bed } = dam;
    const stands = height[tile] - bed;
    dam.top = Math.max(dam.top, height[tile]);
    if (stands < 0.0004 || world.water[tile] !== WATER.river) {
      heaps.delete(tile);
      return false;
    }
    if (stands < DAMS.least && dam.top - bed < DAMS.least) return true;
    if (s.tick - dam.from > DAMS.settles && dam.over === 0) {
      // It has held for years: from now on it is land, and the water behind it a lake.
      heaps.delete(tile);
      land.recount();
      return false;
    }
    const behind = waters.beds.above(tile);
    if (behind >= 0 && !heaps.has(behind) && height[tile] > height[behind] + waters.beds.pool[behind]) {
      waters.pour(s, behind, Math.min(DAMS.most, world.flow[behind] * DAMS.feeds) * DAMS.every);
    }
    this.cut(s, dam);
    if (dam.over === 0 && height[tile] - bed < (dam.top - bed) * (1 - DAMS.burst)) {
      dam.over = s.tick;
      this.bursts.push({ tile, tick: s.tick });
      s.effects.sound('surge', tile % world.w, Math.floor(tile / world.w));
    }
    return true;
  }

  /** Water that runs over loose earth takes it along, here and right beside. */
  private cut(s: Sim, { tile, bed }: Dam): void {
    const { world, waters, land } = s;
    const { w, height } = world;
    const x = tile % w;
    const y = (tile / w) | 0;
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        if (!world.inside(x + dx, y + dy)) continue;
        const i = (y + dy) * w + x + dx;
        const deep = waters.depthAt(i);
        if (deep <= WATERS.film || world.isDeep(i) || height[i] <= bed) continue;
        const power = waters.flow.through(i) * FORCES.meters;
        const share = i === tile ? 1 : DAMS.sides;
        const bite = Math.min(DAMS.cap, DAMS.cuts * power) * share;
        const floor = i === tile ? bed : bed + 0.002;
        if (bite > 0.00002 && height[i] > floor) land.lay(i, Math.max(floor, height[i] - bite));
      }
    }
  }
}
