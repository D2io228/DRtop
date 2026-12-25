import { RELATION_RAMPS, type RampId } from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { Stance } from '../engine/snapshot';
import type { Kingdom } from '../civ/Kingdoms';
import { stanceTo } from '../inspect/relations';
import { hexToPixel, ramp, type Pixel } from './Palette';

export const STANCE_COLORS = Object.fromEntries(
  (Object.entries(RELATION_RAMPS) as Array<[Stance, RampId]>).map(([stance, id]) => [stance, ramp(id).hex[2]]),
) as Record<Stance, string>;

/** Neighboring lands of the same kind stay apart, because every other kingdom is a little fainter. */
const VEIL = [0.86, 0.74];

/** What every land is to one kingdom, as colors per city. */
export class RelationMap {
  /** Number of the kingdom whose view is shown; when it is gone, the largest one takes its place. */
  realm = 0;
  private pixels = new Uint32Array(1);

  seer({ kingdoms }: Sim): Kingdom | null {
    const chosen = kingdoms.get(this.realm);
    if (chosen?.proclaimed) return chosen;
    let largest: Kingdom | null = null;
    for (const k of kingdoms.list) if (k.proclaimed && k.people > (largest?.people ?? -1)) largest = k;
    return largest;
  }

  /** Changes with everything the map shows. */
  version(s: Sim): string {
    const seer = this.seer(s);
    return `${s.territory.version} ${s.diplomacy.version} ${seer?.id ?? 0} ${seer?.met.size ?? 0}`;
  }

  /** Works out the colors of all cities. */
  read(s: Sim): void {
    const seer = this.seer(s);
    if (this.pixels.length < s.cities.size) this.pixels = new Uint32Array(s.cities.size);
    this.pixels.fill(0);
    if (!seer) return;
    for (const c of s.cities.list) {
      const realm = s.kingdoms.get(c.realm);
      if (!realm) continue;
      const pixel = hexToPixel(STANCE_COLORS[stanceTo(s, seer, realm)]);
      this.pixels[c.id] = ((pixel & 0xffffff) | (Math.round(VEIL[realm.id & 1] * 255) << 24)) >>> 0;
    }
  }

  /** Of the land of a city; 0 = nobody's. */
  color(city: number): Pixel {
    return this.pixels[city] ?? 0;
  }
}
