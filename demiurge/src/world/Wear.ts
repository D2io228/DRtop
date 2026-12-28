import { AGES, ROCK, ROCKS, SEA } from '../engine/config';
import { Heap } from './Heap';
import { DX, DY } from './World';

/** How easily water cuts each kind of rock. */
const SOFT = Float32Array.from(ROCKS, ({ hard }) => 1.35 - hard);
/** What lies open once a rock is worn away: older and harder all the time. */
const BELOW = Uint8Array.from(ROCKS, ({ key }) =>
  key === 'silt' ? ROCK.sandstone : key === 'sandstone' ? ROCK.limestone : key === 'limestone' ? ROCK.slate : key === 'basalt' ? ROCK.basalt : ROCK.granite);

/**
 * Long work of water on the land. Every tile drains to the sea over the lowest way there is; each river cuts its bed
 * toward the height of the tile it runs to, by an implicit step that stays stable however much time it stands for.
 * What it carries fills lakes, covers low land and builds deltas.
 */
export class Wear {
  private readonly heap: Heap;
  private readonly to: Int32Array;
  private readonly order: Int32Array;
  private readonly level: Float32Array;
  private readonly flow: Float32Array;
  private readonly load: Float32Array;
  private readonly worn: Float32Array;
  private readonly spare: Float32Array;
  private count = 0;

  constructor(
    private readonly w: number,
    private readonly h: number,
  ) {
    const n = w * h;
    this.heap = new Heap(n);
    this.to = new Int32Array(n);
    this.order = new Int32Array(n);
    this.level = new Float32Array(n);
    this.flow = new Float32Array(n);
    this.load = new Float32Array(n);
    this.worn = new Float32Array(n);
    this.spare = new Float32Array(n);
  }

  /** One beat, in pieces. */
  *step(height: Float32Array, rock: Uint8Array): Generator<void> {
    this.route(height);
    yield;
    this.cut(height, rock);
    this.settle(height, rock);
    yield;
    this.creep(height);
    this.waves(height);
  }

  /** From the sea upward, always over the lowest place next: every tile learns where its water goes. */
  private route(height: Float32Array): void {
    const { w, h, heap, to, order, level } = this;
    heap.clear();
    to.fill(-2);
    this.count = 0;
    for (let i = 0; i < height.length; i++) {
      if (height[i] >= SEA) continue;
      to[i] = -1;
      level[i] = SEA;
      const x = i % w;
      const y = (i / w) | 0;
      for (let d = 0; d < 8; d++) {
        const [nx, ny] = [x + DX[d], y + DY[d]];
        if (nx < 0 || ny < 0 || nx >= w || ny >= h || height[ny * w + nx] < SEA) continue;
        heap.push(SEA, i);
        break;
      }
    }
    while (heap.size > 0) {
      const i = heap.pop();
      if (to[i] >= 0) order[this.count++] = i;
      const x = i % w;
      const y = (i / w) | 0;
      for (let d = 0; d < 8; d++) {
        const [nx, ny] = [x + DX[d], y + DY[d]];
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const j = ny * w + nx;
        if (to[j] !== -2) continue;
        to[j] = i;
        level[j] = Math.max(height[j], level[i] + 1e-6);
        heap.push(level[j], j);
      }
    }
  }

  private cut(height: Float32Array, rock: Uint8Array): void {
    const { order, to, flow, load, level, worn, count } = this;
    flow.fill(1);
    load.fill(0);
    for (let k = count - 1; k >= 0; k--) flow[to[order[k]]] += flow[order[k]];
    // Upward from the mouth: the tile below has been cut already.
    for (let k = 0; k < count; k++) {
      const { [k]: i } = order;
      const base = Math.max(SEA - 0.002, height[to[i]]);
      if (level[i] > height[i] + 1e-4) {
        const fill = (level[i] - height[i]) * AGES.fills;
        height[i] += fill;
        worn[i] -= fill;
        continue;
      }
      if (height[i] <= base) continue;
      const share = AGES.cut * Math.sqrt(flow[i]) * SOFT[rock[i]];
      const next = (height[i] + share * base) / (1 + share);
      load[i] += height[i] - next;
      worn[i] += height[i] - next;
      height[i] = next;
      if (worn[i] > AGES.opens) {
        rock[i] = BELOW[rock[i]];
        worn[i] = 0;
      }
    }
  }

  /** Down the rivers again with all they carry. */
  private settle(height: Float32Array, rock: Uint8Array): void {
    const { w, order, to, load, worn, spare, count } = this;
    for (let k = count - 1; k >= 0; k--) {
      const { [k]: i } = order;
      const up = height[i] - SEA;
      if (up < AGES.low) {
        const stays = Math.min(load[i] * AGES.stays, AGES.layer * (1 - up / AGES.low));
        height[i] += stays;
        load[i] -= stays;
        worn[i] -= stays;
        if (worn[i] < -AGES.covers) {
          rock[i] = ROCK.silt;
          worn[i] = 0;
        }
      }
      load[to[i]] += load[i];
    }
    // At the mouth it sinks to the floor and spreads, until land stands there.
    for (let pass = 0; pass < 10; pass++) {
      spare.fill(0);
      for (let i = w; i < height.length - w; i++) {
        if (height[i] >= SEA + AGES.delta || to[i] !== -1 || load[i] <= 0) continue;
        const share = load[i] * 0.2;
        spare[i] += share;
        if (to[i - 1] === -1) spare[i - 1] += share;
        if (to[i + 1] === -1) spare[i + 1] += share;
        if (to[i - w] === -1) spare[i - w] += share;
        if (to[i + w] === -1) spare[i + w] += share;
      }
      load.set(spare);
    }
    for (let i = w; i < height.length - w; i++) {
      if (to[i] !== -1 || load[i] <= 0) continue;
      // Only a bay that is shallow all around becomes land.
      const around = (height[i - 1] + height[i + 1] + height[i - w] + height[i + w]) / 4;
      const top = around > SEA - AGES.shoal ? SEA + AGES.delta : SEA - AGES.shoal;
      const lands = Math.min(load[i], AGES.lands, Math.max(0, top - height[i]));
      height[i] += lands;
      if (lands > AGES.covers) rock[i] = ROCK.silt;
    }
  }

  /** The sea takes spits and stacks that stand in it, and closes holes in the coast: shores grow even. */
  private waves(height: Float32Array): void {
    const { w, h, spare } = this;
    const { reach, leaves } = AGES.waves;
    spare.set(height);
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x;
        const { [i]: at } = spare;
        if (at > SEA + reach || at < SEA - leaves * 2) continue;
        let wet = 0;
        for (let d = 0; d < 8; d++) if (spare[i + DX[d] + DY[d] * w] < SEA) wet++;
        if (at >= SEA && wet >= 5) height[i] = SEA - leaves;
        else if (at < SEA && wet <= 3) height[i] = SEA + AGES.delta;
      }
    }
  }

  /** Slopes grow round. */
  private creep(height: Float32Array): void {
    const { w, h, spare } = this;
    spare.set(height);
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x;
        if (spare[i] < SEA) continue;
        height[i] += ((spare[i - 1] + spare[i + 1] + spare[i - w] + spare[i + w]) / 4 - spare[i]) * AGES.creep;
      }
    }
  }
}
