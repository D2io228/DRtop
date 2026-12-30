import { SOCIETY_MAP, type SocietyMode } from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { City } from '../civ/City';
import { densityOf, houseOver, larderOf, loreOf, tongueOf, wealthOf } from '../society/Measures';
import { kingdomRamp, type Pixel } from './Palette';

/** What the people of a town are like in one number, on the scale of the same name. */
type Measure = Exclude<SocietyMode, 'tongues' | 'houses'>;

const MEASURES: Readonly<Record<Measure, (c: City) => number>> = {
  wealth: wealthOf, density: densityOf, loyalty: (c) => c.loyalty, sickness: (c) => c.sick / Math.max(1, c.members.length), letters: (c) => c.letters, hunger: larderOf, lore: loreOf,
};

/** Colors of a family of languages and of a ruling house, on the map and in the legend. */
export const tongueColor = (root: number, steps: number): Pixel => kingdomRamp(root + 2).pixels[Math.min(3, 1 + steps)];
export const tongueHex = (root: number): string => kingdomRamp(root + 2).hex[1];
export const houseHex = (house: number): string => kingdomRamp(house + 5).hex[2];

/** The land in the colors of what its towns are like. */
export class SocietyMap {
  private colors = new Uint32Array(1);

  constructor(private readonly onScale: (id: Measure, v: number) => Pixel) {}

  version(s: Sim): string {
    return `${s.territory.version} ${Math.floor(s.tick / SOCIETY_MAP.ticks)}`;
  }

  read(s: Sim, mode: SocietyMode): void {
    if (this.colors.length < s.cities.size) this.colors = new Uint32Array(s.cities.size);
    this.colors.fill(0);
    for (const c of s.cities.list) this.colors[c.id] = this.shade(s, c, mode);
  }

  private shade(s: Sim, c: City, mode: SocietyMode): Pixel {
    if (mode === 'tongues') {
      const culture = s.cultures.get(c.culture);
      if (!culture) return 0;
      const { root, steps } = tongueOf(s, culture);
      return tongueColor(root.id, steps);
    }
    if (mode === 'houses') {
      const house = houseOver(s, c);
      return house === 0 ? 0 : kingdomRamp(house + 5).pixels[c.id % 2 === 0 ? 2 : 1];
    }
    return this.onScale(mode, MEASURES[mode](c));
  }

  /** Of the land of a city; 0 = nobody's. */
  color(city: number): Pixel {
    return this.colors[city] ?? 0;
  }
}
