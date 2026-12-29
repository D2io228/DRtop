import { CARAVAN, VEHICLE } from '../engine/config';
import { passable } from '../sim/Ground';
import type { World } from '../world/World';

/** What a caravan is doing: loading, on its way, at the stall, going home, and gone. */
export const TREK = { load: 0, away: 1, stall: 2, back: 3, over: 4 } as const;

/** People and pack animals on a standing route. The first of them is a trader; the animals walk in the trail of the leader. */
export interface Caravan {
  readonly id: number;
  readonly route: number;
  /** Numbers of the town it comes from and of the one it goes to. */
  readonly from: number;
  readonly to: number;
  readonly race: number;
  readonly color: number;
  /** Handles of the one in front and of the others. */
  leader: number;
  readonly hands: number[];
  /** Animals that carry or pull; none are left after a robbery. VEHICLES they go by. */
  beasts: number;
  readonly vehicle: number;
  stage: number;
  /** Tick at which it was called together, and since which it does what it does. */
  readonly born: number;
  since: number;
  /** What is in the packs, and gold that belongs to the town at home. */
  good: number;
  amount: number;
  purse: number;
  /** Mark of the way the leader heads for, or -1 = they find their own way. */
  at: number;
  /** Where the leader has walked: a ring of marks a fixed distance apart, the newest one, how many were set, and the tiles walked now and a tick ago. */
  readonly trail: Float32Array;
  head: number;
  steps: number;
  gone: number;
  before: number;
}

const { marks: MARKS, step: STEP, gap: GAP } = CARAVAN;
const DIRS = [[1, 0], [-1, 0], [0.8, 0.6], [-0.8, 0.6], [0, 1], [0, -1]] as const;

/** Room one takes in the row: a horse with a cart is as long as two. */
const longOf = (caravan: Caravan): number => (caravan.vehicle === VEHICLE.cart ? 2 : 1);

/** Slots in the row behind the leader: animals and people take turns, an animal first. */
export function slotOf(caravan: Caravan, n: number, beast: boolean): number {
  const [beasts, people] = beast ? [n, Math.min(n, caravan.hands.length)] : [Math.min(n + 1, caravan.beasts), n];
  const long = longOf(caravan);
  return (beasts * long + people + (beast ? (long + 1) / 2 : 1)) * GAP;
}

/** Tiles from the first to the last. */
export const trainOf = (caravan: Caravan): number => (caravan.beasts * longOf(caravan) + caravan.hands.length) * GAP;

/** They line up beside the market: the trail begins with a free strip of ground. */
export function lineUp(world: World, caravan: Caravan, x: number, y: number): void {
  let [dx, dy]: readonly [number, number] = DIRS[0];
  let most = -1;
  for (const [ox, oy] of DIRS) {
    let free = 0;
    while (free < 12 && passable(world, world.at(x + ox * (free + 1) * 0.5, y + oy * (free + 1) * 0.5), false)) free++;
    if (free <= most) continue;
    most = free;
    [dx, dy] = [ox, oy];
  }
  const reach = Math.max(1, most * 0.5);
  for (let k = 0; k < MARKS; k++) {
    const d = Math.min(reach, k * STEP);
    // The newest mark is the last one of the ring.
    const at = (MARKS - 1 - k) * 2;
    caravan.trail[at] = x + dx * d;
    caravan.trail[at + 1] = y + dy * d;
  }
  caravan.head = MARKS - 1;
  caravan.steps = MARKS;
  caravan.gone = caravan.before = MARKS * STEP;
}

/** The leader has moved: marks are set as they go. */
export function tread(world: World, caravan: Caravan, x: number, y: number): void {
  const { trail } = caravan;
  caravan.before = caravan.gone;
  let hx = trail[caravan.head * 2];
  let hy = trail[caravan.head * 2 + 1];
  let far = Math.hypot(x - hx, y - hy);
  // Picked up and put down somewhere else.
  if (far > 3) return lineUp(world, caravan, x, y);
  while (far >= STEP) {
    hx += ((x - hx) / far) * STEP;
    hy += ((y - hy) / far) * STEP;
    caravan.head = (caravan.head + 1) % MARKS;
    trail[caravan.head * 2] = hx;
    trail[caravan.head * 2 + 1] = hy;
    caravan.steps++;
    far = Math.hypot(x - hx, y - hy);
  }
  caravan.gone = caravan.steps * STEP + far;
}

/** The place `back` tiles behind the leader; `alpha` = share of the tick that has passed. */
export function placeAt(caravan: Caravan, back: number, alpha: number, out: { x: number; y: number }): void {
  const { trail, head, steps, gone, before } = caravan;
  const k = Math.min(MARKS - 1.001, Math.max(0, steps - (before + (gone - before) * alpha - back) / STEP));
  const near = Math.floor(k);
  const t = k - near;
  const one = ((head - near + MARKS) % MARKS) * 2;
  const two = ((head - Math.min(MARKS - 1, near + 1) + MARKS) % MARKS) * 2;
  out.x = trail[one] + (trail[two] - trail[one]) * t;
  out.y = trail[one + 1] + (trail[two + 1] - trail[one + 1]) * t;
}

export const newTrail = (): Float32Array => new Float32Array(MARKS * 2);
