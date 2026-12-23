import { FIRST_RACE, RACES } from '../engine/config';
import { AGES, bakePerson, paletteOf, personAnchor, PERSON_FRAMES, personFrames } from './art/people';
import { haloed, mirrored, whitened } from './art/poses';
import type { SpriteAtlas } from './SpriteAtlas';

const VARIANTS = 12;
/** Plain, white flash, halo. */
const LOOKS = 3;

/**
 * Clothes make the people: every combination of race, age, sex, skin, hair and kingdom is baked
 * when somebody first wears it. One outfit takes about a millisecond.
 */
export class Wardrobe {
  /** Number of the first sprite of an outfit, or -1. */
  private outfits = new Int32Array(0);

  constructor(private readonly atlas: SpriteAtlas) {}

  /** `age` 0 grown, 1 young, 2 grey; `color` 0 = undyed; `look` from LOOK (0, 2, 4). */
  person(kind: number, age: number, female: number, variant: number, color: number, frame: number, left: number, look: number): number {
    const at = ((((color * RACES.length + kind - FIRST_RACE) * AGES + age) * 2 + female) * VARIANTS + variant) * LOOKS + (look >> 1);
    if (at >= this.outfits.length) {
      const longer = new Int32Array(Math.max(at + 1, this.outfits.length * 2)).fill(-1);
      longer.set(this.outfits);
      this.outfits = longer;
    }
    let first = this.outfits[at];
    if (first < 0) first = this.outfits[at] = this.sew(kind, age, female === 1, variant, color, look >> 1);
    return first + frame * 2 + left;
  }

  private sew(kind: number, age: number, female: boolean, variant: number, color: number, look: number): number {
    const { atlas } = this;
    const { key } = RACES[kind - FIRST_RACE];
    const first = atlas.count;
    const dabs = paletteOf(kind, variant, age, color);
    const middle = personAnchor(key);
    const frames = personFrames(key, age, female);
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
