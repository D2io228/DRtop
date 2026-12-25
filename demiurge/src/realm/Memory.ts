import { DEEDS, OPINION, WAYS, type DeedKey, DEED } from '../engine/config';
import type { Kingdom } from '../civ/Kingdoms';

/** Below this nobody remembers it any more. */
const GONE = 0.5;

/** One kingdom has done something to another that will be remembered. `share` 1 = in full. */
export function remember(k: Kingdom | null, by: Kingdom | null, deed: DeedKey, share = 1): void {
  if (!k || !by || k === by) return;
  let known = k.deeds.get(by.id);
  if (!known) k.deeds.set(by.id, (known = new Float32Array(DEEDS.length)));
  const n = DEED[deed];
  const { points, most } = DEEDS[n];
  const sum = known[n] + points * share;
  known[n] = most > 0 ? Math.min(most, sum) : Math.max(most, sum);
}

/** Points of opinion a deed is still worth. */
export const recall = (k: Kingdom, other: number, deed: DeedKey): number => k.deeds.get(other)?.[DEED[deed]] ?? 0;

/** How much longer than others a people remembers a wrong. */
export function memoryOf(k: Kingdom): number {
  const { years, least, most } = OPINION.memory;
  return Math.min(most, Math.max(least, WAYS[k.race].grudge / years));
}

/** Every season memories grow a little paler. */
export function fadeDeeds(k: Kingdom): void {
  const long = memoryOf(k);
  for (const [id, known] of k.deeds) {
    let left = false;
    for (let n = 0; n < known.length; n++) {
      if (known[n] === 0) continue;
      const { years, points } = DEEDS[n];
      known[n] *= 1 - 1 / (4 * years * (points < 0 ? long : 1));
      if (Math.abs(known[n]) < GONE) known[n] = 0;
      else left = true;
    }
    if (!left) k.deeds.delete(id);
  }
}
