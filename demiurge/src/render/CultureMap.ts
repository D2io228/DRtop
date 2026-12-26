import { CULTURE_MAP } from '../engine/config';
import { hash01 } from '../engine/Rng';
import type { Sim } from '../engine/Sim';
import { kingdomRamp, type Pixel } from './Palette';

/** Color of a culture, on the map and in the legend. */
export const cultureColor = (id: number): string => kingdomRamp(id + 2).hex[2];

/** The land in the colors of those who live on it: specks show that a city is of two minds. */
export class CultureMap {
  /** By city: colors of the first and the second culture, and the share of the second. */
  private first = new Uint32Array(1);
  private second = new Uint32Array(1);
  private share = new Float32Array(1);

  /** Changes with everything the map shows. */
  version(s: Sim): string {
    return `${s.territory.version} ${s.cultures.version}`;
  }

  read(s: Sim): void {
    const { size } = s.cities;
    if (this.first.length < size) {
      this.first = new Uint32Array(size);
      this.second = new Uint32Array(size);
      this.share = new Float32Array(size);
    }
    this.first.fill(0);
    this.share.fill(0);
    for (const c of s.cities.list) {
      if (!s.cultures.get(c.culture)) continue;
      this.first[c.id] = kingdomRamp(c.culture + 2).pixels[c.id % 2 === 0 ? 2 : 1];
      let [id, most] = [0, 0];
      for (const [other, n] of c.customs) if (other !== c.culture && n > most) [id, most] = [other, n];
      if (id === 0) continue;
      this.second[c.id] = kingdomRamp(id + 2).pixels[3];
      this.share[c.id] = most / Math.max(1, c.members.length);
    }
  }

  /** Of the land of a city at a place; 0 = nobody's. */
  color(city: number, x: number, y: number): Pixel {
    const { speck } = CULTURE_MAP;
    if ((this.share[city] ?? 0) > 0 && hash01((x / speck) | 0, (y / speck) | 0, 4801) < this.share[city]) return this.second[city];
    return this.first[city] ?? 0;
  }
}
