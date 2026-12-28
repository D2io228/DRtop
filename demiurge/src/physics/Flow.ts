import { AIR } from '../engine/config';

/**
 * The smallest change of an even wind that lets no air pile up anywhere (Sherman 1978): `p` is a potential
 * whose slope is added to the wind, and what flows into a cell of depth `d` has to flow out of it again.
 * One round of successive over-relaxation; `scale` = side of a cell in cells of the finest grid.
 */
export function sweep(d: Float32Array, p: Float32Array, cols: number, rows: number, ux: number, uy: number, scale: number): void {
  const over = AIR.over;
  for (let cy = 0, c = 0; cy < rows; cy++) {
    for (let cx = 0; cx < cols; cx++, c++) {
      const own = d[c];
      const w = cx > 0;
      const e = cx < cols - 1;
      const n = cy > 0;
      const s = cy < rows - 1;
      // Twice the mean depth of both sides; beyond the edge it goes on as it is.
      const dw = own + (w ? d[c - 1] : own);
      const de = own + (e ? d[c + 1] : own);
      const dn = own + (n ? d[c - cols] : own);
      const ds = own + (s ? d[c + cols] : own);
      const pull = (w ? dw * p[c - 1] : 0) + (e ? de * p[c + 1] : 0) + (n ? dn * p[c - cols] : 0) + (s ? ds * p[c + cols] : 0);
      const push = (ux * (de - dw) + uy * (ds - dn)) * scale;
      p[c] += over * ((pull + push) / (dw + de + dn + ds) - p[c]);
    }
  }
}

/** Finds the flow from nothing: first on a coarse grid, then on finer ones that begin with what the last one found. */
export function settle(d: Float32Array, p: Float32Array, cols: number, rows: number, ux: number, uy: number, scale = 1): void {
  p.fill(0);
  const small = cols <= 8 || rows <= 8;
  if (!small) {
    const half = Math.ceil(cols / 2);
    const low = Math.ceil(rows / 2);
    const depth = new Float32Array(half * low);
    const found = new Float32Array(half * low);
    for (let y = 0; y < low; y++) {
      for (let x = 0; x < half; x++) {
        const [x0, y0] = [x * 2, y * 2];
        const [x1, y1] = [Math.min(cols - 1, x0 + 1), Math.min(rows - 1, y0 + 1)];
        depth[y * half + x] = (d[y0 * cols + x0] + d[y0 * cols + x1] + d[y1 * cols + x0] + d[y1 * cols + x1]) / 4;
      }
    }
    settle(depth, found, half, low, ux, uy, scale * 2);
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) p[y * cols + x] = found[(y >> 1) * half + (x >> 1)];
  }
  const [least, most] = AIR.rounds;
  for (let k = small ? least : most; k > 0; k--) sweep(d, p, cols, rows, ux, uy, scale);
}
