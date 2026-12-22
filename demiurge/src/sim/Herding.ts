import { HERD } from '../engine/config';

/** Radius a group of n animals keeps without anybody feeling left behind. */
export const groupRadius = (n: number): number => HERD.base + HERD.spread * Math.sqrt(n);
