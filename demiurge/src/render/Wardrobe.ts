import { FIRST_RACE, RACES } from '../engine/config';
import type { Dab } from './ascii';
import { AGES, bakePerson, paletteOf, personAnchor, PERSON_FRAMES, personFrames } from './art/people';
import { haloed, mirrored, whitened } from './art/poses';
import { risenFrames, risenPalette } from './art/undead';
import type { SpriteAtlas } from './SpriteAtlas';

const VARIANTS = 12;
/** Plain, white flash, halo. */
const LOOKS = 3;

/** Numbers of the first sprites of all outfits sewn so far; it grows with the colors of the kingdoms. */
class Rack {
  private first = new Int32Array(0);

  get(at: number, sew: () => number): number {
    if (at >= this.first.length) {
      const longer = new Int32Array(Math.max(at + 1, this.first.length * 2)).fill(-1);
      longer.set(this.first);
      this.first = longer;
    }
    if (this.first[at] < 0) this.first[at] = sew();
    return this.first[at];
  }
}

/**
 * Clothes make the people: every combination of race, age, sex, skin, hair, kingdom and health is
 * baked when somebody first wears it. One outfit takes about a millisecond.
 */
export class Wardrobe {
  private readonly living = new Rack();
  private readonly dead = new Rack();

  constructor(private readonly atlas: SpriteAtlas) {}

  /** `age` 0 grown, 1 young, 2 grey; `color` 0 = undyed; `look` from LOOK (0, 2, 4); `sick` 1 = with a fever. */
  person(kind: number, age: number, female: number, variant: number, color: number, frame: number, left: number, look: number, sick = 0): number {
    const at = (((((color * RACES.length + kind - FIRST_RACE) * AGES + age) * 2 + female) * VARIANTS + variant) * 2 + sick) * LOOKS + (look >> 1);
    const race = kind - FIRST_RACE;
    return this.living.get(at, () => this.sew(race, personFrames(RACES[race].key, age, female === 1), paletteOf(kind, variant, age, color, sick === 1), look >> 1)) + frame * 2 + left;
  }

  /** Somebody who has risen: `remains` = race × 2, plus 1 for bones. */
  risen(remains: number, female: number, frame: number, left: number, look: number): number {
    const race = remains >> 1;
    return this.dead.get((remains * 2 + female) * LOOKS + (look >> 1), () => this.sew(race, risenFrames(RACES[race].key, female === 1, (remains & 1) === 1), risenPalette(race), look >> 1)) + frame * 2 + left;
  }

  private sew(race: number, frames: ReturnType<typeof personFrames>, dabs: (char: string) => Dab | null, look: number): number {
    const { atlas } = this;
    const first = atlas.count;
    const middle = personAnchor(RACES[race].key);
    for (let frame = 0; frame < PERSON_FRAMES; frame++) {
      let image = bakePerson(frames[frame], dabs);
      // Lying and tumbling bodies are centered; standing ones keep their feet in place.
      const upright = image.w === frames[0][0].length + 2;
      let ax = upright ? middle : image.w / 2;
      let ay = image.h - 1;
      if (look === 1) image = whitened(image);
      if (look === 2) {
        image = haloed(image);
        ax++;
        ay++;
      }
      atlas.add(image, ax, ay);
      atlas.add(mirrored(image), image.w - ax, ay);
    }
    atlas.pack();
    return first;
  }
}
