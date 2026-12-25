import type { RampId } from '../../engine/config';
import { hash01 } from '../../engine/Rng';
import type { PixelImage } from '../ascii';
import { Figure } from './figure';

export const HOARDS = 5;
export const RELICS = 4;

/** Half of the picture, in native pixels. */
const HALF = 22;
const STONES: readonly RampId[] = ['gems', 'danger', 'success', 'silverLeaf'];

/** A heap of coins, larger with each size, with cups, chests and stones in it. */
export function shapeHoard(size: number, scale: number): { image: PixelImage; ax: number; ay: number } {
  const half = Math.ceil(HALF * scale);
  const f = new Figure(half * 2, half * 2, half, half, scale);
  const reach = 5 + size * 2.4;
  const tall = 0.8 + size * 1.1;
  const coins = 26 + size * 44;
  for (let k = 0; k < coins; k++) {
    const r = Math.sqrt(hash01(k, size, 1301)) * reach;
    const a = hash01(k, size, 1303) * Math.PI * 2;
    const up = tall * Math.max(0, 1 - (r / reach) ** 1.6);
    f.ball([Math.cos(a) * r, Math.sin(a) * r, up + hash01(k, 1, 1307) * 0.7], 0.9 + hash01(k, 2, 1319) * 0.7, 'gold');
  }
  for (let k = 0; k < size * 3; k++) {
    const r = Math.sqrt(hash01(k, 5, 1321)) * reach * 0.85;
    const a = hash01(k, 6, 1327) * Math.PI * 2;
    f.dot([Math.cos(a) * r, Math.sin(a) * r, tall * (1 - r / reach) + 1.4], STONES[k % STONES.length], 4, 3);
  }
  // Two chests and a fallen crown for those who have more than coins.
  if (size >= 3) {
    f.limb([-reach * 0.45, 2, tall * 0.7 + 1], [-reach * 0.45 + 4, 3, tall * 0.7 + 1], 1.9, 1.9, 'timber');
    f.dot([-reach * 0.45 + 2, 4.4, tall * 0.7 + 1.2], 'gold', 4, 3);
  }
  if (size >= 4) {
    f.limb([reach * 0.3, -2, tall * 0.8 + 1.2], [reach * 0.3 + 4, -3, tall * 0.8 + 1.2], 1.9, 1.9, 'timber');
    f.limb([reach * 0.25, 5, 1], [reach * 0.25 + 3, 6.5, 3], 0.6, 1.3, 'silverLeaf');
  }
  return { image: f.bake(), ax: half, ay: half };
}

/** What is left of guests and meals: a skull, ribs, a leg, a broken helmet. */
export function shapeRelic(kind: number, scale: number): { image: PixelImage; ax: number; ay: number } {
  const half = Math.ceil(9 * scale);
  const f = new Figure(half * 2, half * 2, half, half, scale);
  if (kind === 0) {
    f.ball([0, 0, 1.6], 2.3, 'bone');
    f.limb([1.6, 0.6, 1], [3.8, 1, 0.6], 1.3, 0.9, 'bone');
    f.dot([1, 1.4, 1.8], 'night', 0, 3);
  } else if (kind === 1) {
    f.limb([-6, 0, 0.8], [6, 1, 0.8], 0.7, 0.6, 'bone');
    for (const x of [-4, -1.5, 1, 3.5]) f.limb([x, 0, 0.8], [x - 0.6, 3.4, 2.6], 0.6, 0.5, 'bone');
  } else if (kind === 2) {
    f.limb([-3.5, 1.5, 0.6], [3, -1, 0.6], 0.6, 0.6, 'bone');
    for (const [x, y] of [[-3.9, 1], [-3.3, 2.3], [3.4, -1.6], [3.5, -0.4]] as const) f.ball([x, y, 0.8], 0.9, 'bone');
  } else {
    f.ball([0, 0, 1.2], 2.3, 'steel');
    f.limb([-3, 1.6, 0.6], [3, 1.6, 0.6], 0.6, 0.6, 'steel');
    f.limb([4, -3, 0.5], [7, 2, 0.5], 0.5, 0.4, 'timber');
  }
  return { image: f.bake(), ax: half, ay: half };
}
