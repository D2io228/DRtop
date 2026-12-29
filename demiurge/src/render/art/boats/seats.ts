import { SHIP } from '../../../engine/config';
import { HULLS } from './hulls';

/** Where those on board stand, in native pixels along the keel and across it; the first one steers. */
export type Seat = readonly [along: number, across: number];

const pairs = (from: number, to: number, count: number, across: number): Seat[] =>
  Array.from({ length: count * 2 }, (_, k) => [from + (((k >> 1) * (to - from)) / Math.max(1, count - 1)), k % 2 === 0 ? -across : across] as const);

/** Four abreast, from the bow back. */
const ranks = (from: number, to: number, count: number): Seat[] =>
  Array.from({ length: count * 4 }, (_, k) => [from + (((k >> 2) * (to - from)) / (count - 1)) + (k % 2), ((k % 4) - 1.5) * 3.3] as const);

/** Benches in the order of SHIPS. */
export const SEATS: readonly (readonly Seat[])[] = [
  [[-5.6, 0], [4.6, 0.4]],
  [[-12.4, 0], [8, -2.4], [-6, 2.8], [11, 1.6], [4, -3], [-2, -3]],
  [[-15, 0], ...pairs(-10.5, 13, 6, 2.6)],
  [[-16, 0], [-15, 3.4], [15, 2], [15, -2], ...ranks(11, -11, 6)],
  [[-5, 0], [3.6, 0.4]],
  [[-12.6, 0], [8, -2.6], [-5, 3], [11.4, 1.4], [3, -3.2], [-2.6, -3], [5.6, 3]],
  [[-13.4, 0], [9.6, -1.8], [-5, 2.4], [13, 0.8], [3, -2.6], [-2, -2.4], [6, 2.6], [0, 2.6]],
  [[-17, 0], [-14, 3.2], [16, 1.6], [16, -1.6], [-14, -3.2], [13, 0], ...ranks(10, -8, 5), ...ranks(9, -7, 4)],
  [[-18, 0], [-14, 2.8], [16, 0], ...pairs(-8, 12, 6, 2.8)],
  [[-20, 0], [-16, 3], [18, 0], [-16, -3], ...pairs(-9, 14, 8, 3.2)],
];

const NO_DECK: ReadonlySet<number> = new Set([SHIP.boat, SHIP.raft]);
/** How far above the gunwale the helmsman stands. */
const HIGH: Readonly<Record<number, number>> = { [SHIP.barge]: 4.4, [SHIP.cog]: 6, [SHIP.caravel]: 7, [SHIP.carrack]: 9.4, [SHIP.galleon]: 9, [SHIP.shipOfLine]: 7.6 };

/** Feet of the helmsman stand higher where there is a castle or a stern deck. */
export const standAt = (kind: number, seat: number): number => (seat === 0 && !NO_DECK.has(kind) ? HULLS[kind].high + (HIGH[kind] ?? 2) : HULLS[kind].deck);
