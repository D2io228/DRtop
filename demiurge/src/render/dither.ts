/** 4×4 Bayer matrix, values 0..15. Index with ((y & 3) << 2) | (x & 3). */
export const BAYER_4 = Uint8Array.of(0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
