import { CULTURE_MAP } from '../engine/config';
import { hash01 } from '../engine/Rng';
import type { Sim } from '../engine/Sim';
import type { City } from '../civ/City';
import { kingdomRamp, ramp, type Pixel, type Ramp } from './Palette';

/** Number of a faith among the colors of banners. */
export const bannerOf = (faith: number): number => faith + 9;
/** Color of a culture, on the map and in the legend. */
export const cultureColor = (id: number): string => kingdomRamp(id + 2).hex[2];
/** Land where nobody believes in anything. */
const FAITHLESS = ramp('slate');
export const FAITHLESS_COLOR = FAITHLESS.hex[2];

/** What the people of a city can be divided over. */
interface Matter {
  version(s: Sim): number;
  /** What most of them hold, how many hold what, and its colors; 0 = nothing. */
  main(c: City): number;
  shares(c: City): ReadonlyMap<number, number>;
  colors(id: number): Ramp | null;
}

export const CULTURES: Matter = { version: (s) => s.cultures.version, main: (c) => c.culture, shares: (c) => c.customs, colors: (id) => (id === 0 ? null : kingdomRamp(id + 2)) };
export const FAITHS: Matter = { version: (s) => s.faiths.version, main: (c) => c.faith, shares: (c) => c.creeds, colors: (id) => (id === 0 ? FAITHLESS : kingdomRamp(bannerOf(id))) };

/** The land in the colors of what its people hold dear: specks show that a city is of two minds. */
export class MindMap {
  /** By city: colors of the first and the second mind, and the share of the second. */
  private first = new Uint32Array(1);
  private second = new Uint32Array(1);
  private share = new Float32Array(1);

  constructor(private readonly matter: Matter) {}

  /** Changes with everything the map shows. */
  version(s: Sim): string {
    return `${s.territory.version} ${this.matter.version(s)}`;
  }

  read(s: Sim): void {
    const { size } = s.cities;
    const { matter } = this;
    if (this.first.length < size) {
      this.first = new Uint32Array(size);
      this.second = new Uint32Array(size);
      this.share = new Float32Array(size);
    }
    this.first.fill(0);
    this.share.fill(0);
    for (const c of s.cities.list) {
      const main = matter.main(c);
      const colors = matter.colors(main);
      if (!colors) continue;
      this.first[c.id] = colors.pixels[c.id % 2 === 0 ? 2 : 1];
      let [id, most] = [0, 0];
      for (const [other, n] of matter.shares(c)) if (other !== main && n > most) [id, most] = [other, n];
      const others = id === 0 ? null : matter.colors(id);
      if (!others) continue;
      this.second[c.id] = others.pixels[3];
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
