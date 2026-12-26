import type { Easel } from './Easel';

/** Colors of wood in winter: the bark of the trunk, and thin twigs from dark to light. */
export interface Wood {
  readonly bark: Uint32Array;
  readonly twigs: Uint32Array;
}

/** Side twigs: where on a limb they leave it, and by which angle they turn away. */
const FORKS = [[0.34, 0.8], [0.55, -0.85], [0.76, 0.75]] as const;
/** Up to this share of its length a limb is two pixels thick. */
const THICK = 0.36;

/**
 * A crown without leaves. `discs` are the balls of leaves it carries in summer: a limb leads through
 * the middle of each to its rim, with twigs on both sides, so that the tree keeps its shape.
 */
export function boughs(e: Easel, discs: readonly number[], fork: number, { bark, twigs }: Wood): void {
  const { rng } = e;
  let mx = 0;
  let my = 0;
  for (let d = 0; d < discs.length; d += 3) {
    mx += (discs[d] * 3) / discs.length;
    my += (discs[d + 1] * 3) / discs.length;
  }
  for (let d = 0; d < discs.length; d += 3) {
    const x = discs[d];
    const y = discs[d + 1];
    const r = discs[d + 2];
    // Outward from the middle of the crown, but never down: everything seeks the light.
    const outward = Math.atan2(Math.max(y - my + r * 0.45, Math.abs(x - mx) * 0.15 + 0.1), x - mx);
    const lit = Math.cos(outward) < 0.25;
    const tipX = x + Math.cos(outward) * (r + 0.4);
    const tipY = y + Math.sin(outward) * (r + 0.4);
    const from = Math.min(fork, y - r * 0.4);
    const x0 = lit ? -1 : 0;
    line(e, x0, from, tipX, tipY, 0.6, (px, py, t) => {
      if (t > THICK) e.twig(px, py, twigs[lit ? 2 : 1]);
      else {
        e.limb(px, py, bark[lit ? 3 : 2]);
        if (e.k === 1) e.limb(px + 1, py, bark[1]);
      }
    });
    for (const [at, turn] of FORKS) {
      const t = at + rng.range(-0.08, 0.08);
      const angle = Math.atan2(tipY - from, tipX - x0) + turn + rng.range(-0.2, 0.2);
      const reach = r * rng.range(0.8, 1.1) * (1.2 - at * 0.5);
      const fx = x0 + (tipX - x0) * t ** 1.6;
      const fy = from + (tipY - from) * t;
      const up = Math.cos(angle) * -0.55 + Math.sin(angle) * 0.62;
      const step = up > 0.35 ? 3 : up > -0.1 ? 2 : 1;
      line(e, fx, fy, fx + Math.cos(angle) * reach, fy + Math.sin(angle) * reach, 0, (px, py, s) => e.twig(px, py, twigs[s > 0.6 ? step : Math.min(step, 2)]));
    }
  }
}

/** A line of single pixels between two points of a full-size tree, bent upward first like everything that seeks the light. */
function line(e: Easel, x0: number, y0: number, x1: number, y1: number, bend: number, stroke: (x: number, y: number, t: number) => void): void {
  const { k } = e;
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * k * 1.4));
  for (let s = 0; s <= steps; s++) {
    const t = s / steps;
    stroke((x0 + (x1 - x0) * t ** (1 + bend)) * k, (y0 + (y1 - y0) * t) * k, t);
  }
}
