/** Value of a coarse field between the middles of its cells; (u, v) counts in cells. Beyond the edge it stays as it is there. */
export function between(field: Float32Array, cols: number, rows: number, u: number, v: number): number {
  const a = Math.max(0, Math.min(cols - 1.001, u));
  const b = Math.max(0, Math.min(rows - 1.001, v));
  const [cx, cy] = [a | 0, b | 0];
  const [fx, fy] = [a - cx, b - cy];
  const c = cy * cols + cx;
  return (field[c] * (1 - fx) + field[c + 1] * fx) * (1 - fy) + (field[c + cols] * (1 - fx) + field[c + cols + 1] * fx) * fy;
}
