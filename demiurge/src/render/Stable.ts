import { GOODS } from '../engine/config';
import { BEAST_COATS, BEAST_KINDS, BEAST_FRAMES, drawBeast, drawPack, type StableImage } from './art/packs';
import { mirrored } from './art/poses';
import { clothOf } from './Masonry';
import type { SpriteAtlas } from './SpriteAtlas';

/** Pack animals and what is tied on their backs: drawn when the first caravan is seen. */
export class Stable {
  /** First picture per animal, and per animal and color of a kingdom. */
  private readonly beasts = new Map<number, number>();
  private readonly packs = new Map<number, number>();

  constructor(private readonly atlas: SpriteAtlas) {}

  private add(image: StableImage): void {
    this.atlas.add(image, image.ax, image.ay);
    this.atlas.add(mirrored(image), image.w - 1 - image.ax, image.ay);
  }

  beast(kind: number, coat: number, frame: number, left: number): number {
    let first = this.beasts.get(kind);
    if (first === undefined) {
      first = this.atlas.count;
      for (let c = 0; c < BEAST_COATS; c++) for (let f = 0; f < BEAST_FRAMES; f++) this.add(drawBeast(kind, c, f));
      this.atlas.pack();
      this.beasts.set(kind, first);
    }
    return first + (coat * BEAST_FRAMES + frame) * 2 + left;
  }

  /** `good` below 0 = empty packs under a cloth. */
  pack(kind: number, good: number, color: number, left: number): number {
    const key = color * BEAST_KINDS + kind;
    let first = this.packs.get(key);
    if (first === undefined) {
      first = this.atlas.count;
      for (let g = -1; g < GOODS.length; g++) this.add(drawPack(kind, g, clothOf(color)));
      this.atlas.pack();
      this.packs.set(key, first);
    }
    return first + (good + 1) * 2 + left;
  }
}
