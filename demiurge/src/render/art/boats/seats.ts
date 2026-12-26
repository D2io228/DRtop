import { HULLS } from './hulls';

/** Where those on board stand, in native pixels along the keel and across it; the first one steers. */
export type Seat = readonly [along: number, across: number];

const pairs = (from: number, to: number, count: number, across: number): Seat[] =>
  Array.from({ length: count * 2 }, (_, k) => [from + (((k >> 1) * (to - from)) / Math.max(1, count - 1)), k % 2 === 0 ? -across : across] as const);

/** Four abreast, from the bow back. */
const ranks = (from: number, to: number, count: number): Seat[] =>
  Array.from({ length: count * 4 }, (_, k) => [from + (((k >> 2) * (to - from)) / (count - 1)) + (k % 2), ((k % 4) - 1.5) * 3.3] as const);

/** Benches in the order of BOATS. */
export const SEATS: readonly (readonly Seat[])[] = [
  [[-5.6, 0], [4.6, 0.4]],
  [[-12.4, 0], [8, -2.4], [-6, 2.8], [11, 1.6], [4, -3], [-2, -3]],
  [[-15, 0], ...pairs(-10.5, 13, 6, 2.6)],
  [[-16, 0], [-15, 3.4], [15, 2], [15, -2], ...ranks(11, -11, 6)],
];

/** Feet of the helmsman stand higher where there is a castle or a stern deck. */
export const standAt = (kind: number, seat: number): number => (seat === 0 && kind > 0 ? HULLS[kind].high + (kind === 1 ? 4.4 : 2) : HULLS[kind].deck);
