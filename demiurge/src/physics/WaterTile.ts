import { WATERS } from '../engine/config';
import type { World } from '../world/World';

/** Notes on a tile in the list. */
export const NOTE = {
  /** Its neighbors are in the list too: there is enough water in it to hand some on. */
  core: 1,
  /** Its edges to the east and to the south are inside the map. */
  east: 2,
  south: 4,
  /** A lake, or a sea that a wave runs through: its surface moves up and down around its level. */
  open: 8,
  /** The sea as it always is: it takes what comes, and nothing in it changes. */
  sea: 16,
  /** The sea, held at another level by a storm. */
  held: 32,
} as const;

/** 1 / h^(4/3) for the friction, by depth. */
const DRAG_STEPS = 4096;
const DRAG_DEEPEST = 0.1;
const DRAG = Float32Array.from({ length: DRAG_STEPS }, (_, k) => 1 / Math.pow(((k + 0.5) / DRAG_STEPS) * DRAG_DEEPEST, 4 / 3));
const TO_DRAG = DRAG_STEPS / DRAG_DEEPEST;

/** How much the ground holds back water of this depth, before its roughness. */
export const dragOf = (depth: number): number => {
  const at = depth * TO_DRAG;
  return DRAG[at < DRAG_STEPS ? at | 0 : DRAG_STEPS - 1];
};

/** The deepest water for which a step of this length is short enough. */
export const depthFor = (dt: number): number => (WATERS.courant / dt) ** 2 / WATERS.gravity;

/** What `regear` needs to know of the water that moves. */
interface Moving {
  readonly tiles: Int32Array;
  readonly count: number;
  readonly notes: Uint8Array;
  readonly depth: Float32Array;
  readonly east: Float32Array;
  readonly south: Float32Array;
}

/**
 * Long steps slow down the waves on water deeper than `now` or `before` (see `depthFor`). When the length changes, waves
 * keep their energy: otherwise every change would push them, and the sea would never come to rest.
 */
export function regear({ tiles, count, notes, depth, east, south }: Moving, { w, height, level }: World, now: number, before: number): void {
  const change = (i: number, j: number): number => {
    if ((notes[i] & (NOTE.open | NOTE.sea)) === 0 || (notes[j] & (NOTE.open | NOTE.sea)) === 0) return 1;
    const h = Math.max(WATERS.film, Math.max(level[i] + depth[i], level[j] + depth[j]) - Math.max(height[i], height[j]));
    return Math.sqrt(Math.min(h, now) / Math.min(h, before));
  };
  for (let k = 0; k < count; k++) {
    const i = tiles[k];
    if (east[i] !== 0) east[i] *= change(i, i + 1);
    if (south[i] !== 0) south[i] *= change(i, i + w);
  }
}
