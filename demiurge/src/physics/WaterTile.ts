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
