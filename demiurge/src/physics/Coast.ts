import { SEA, TIDE, WATER, WATERS } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { tideAt } from '../planet/Hydrosphere';
import type { World } from '../world/World';
import type { Shallow } from './Shallow';

/** Where the sea touches land. Storms push it up there (`Seas.surgeAt`), and then it runs over the low shores. */
export class Coast {
  private readonly tiles: number[] = [];
  /** Height of the lowest land beside each of them above the sea. */
  private readonly shore: number[] = [];
  private turn = 0;

  survey(world: World): void {
    const { w, size, water } = world;
    this.tiles.length = this.shore.length = 0;
    for (let i = 0; i < size; i++) {
      if (water[i] !== WATER.ocean) continue;
      const x = i % w;
      const low = Math.min(
        x > 0 ? landAt(world, i - 1) : Infinity, x < w - 1 ? landAt(world, i + 1) : Infinity,
        i >= w ? landAt(world, i - w) : Infinity, i < size - w ? landAt(world, i + w) : Infinity,
      );
      if (low === Infinity) continue;
      this.tiles.push(i);
      this.shore.push(low - SEA);
    }
  }

  /** A part of the coast per run. */
  tick({ world, seas, tick }: Sim, flow: Shallow): void {
    const { tiles, shore } = this;
    this.turn = (this.turn + 1) % WATERS.coast;
    const tide = tideAt(tick);
    for (let k = this.turn; k < tiles.length; k += WATERS.coast) {
      const i = tiles[k];
      const x = (i % world.w) + 0.5;
      const y = Math.floor(i / world.w) + 0.5;
      const storm = seas.surgeAt(x, y);
      const low = tide <= 0 || shore[k] > storm + tide * (1 + TIDE.bay);
      const surge = low ? storm : storm + tide * (1 + TIDE.bay * seas.bayAt(x, y));
      if (surge > shore[k] + WATERS.film) flow.hold(i, surge);
      else if (flow.isHeld(i)) flow.hold(i, 0);
    }
  }
}

const landAt = (world: World, i: number): number => (world.isDeep(i) ? Infinity : world.height[i]);
