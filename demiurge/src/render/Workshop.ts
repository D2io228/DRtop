import { ENGINES } from '../engine/config';
import { drawEngine, ENGINE_FRAMES } from './art/engines';
import { mirrored } from './art/poses';
import { drawMound, drawRemains, REMAINS } from './art/remains';
import { clothOf } from './Masonry';
import type { SpriteAtlas } from './SpriteAtlas';

/** Rams and catapults in the colors of the kingdoms, and what is left of battles: drawn when they are first seen. */
export class Workshop {
  /** First picture per color. */
  private readonly first = new Map<number, number>();
  private readonly lost = new Map<number, number>();
  private grave = -1;

  constructor(private readonly atlas: SpriteAtlas) {}

  engine(kind: number, frame: number, color: number, left: number): number {
    let first = this.first.get(color);
    if (first === undefined) {
      first = this.atlas.count;
      const cloth = clothOf(color);
      for (let k = 0; k < ENGINES.length; k++) {
        for (let f = 0; f < ENGINE_FRAMES; f++) {
          const image = drawEngine(k, f, cloth);
          this.atlas.add(image, image.ax, image.ay);
          this.atlas.add(mirrored(image), image.w - 1 - image.ax, image.ay);
        }
      }
      this.atlas.pack();
      this.first.set(color, first);
    }
    return first + (kind * ENGINE_FRAMES + frame) * 2 + left;
  }

  /** Something that lies on a battlefield, in the color of the kingdom that lost it there. */
  remains(kind: number, color: number, left: number): number {
    let first = this.lost.get(color);
    if (first === undefined) {
      first = this.atlas.count;
      for (let k = 0; k < REMAINS; k++) {
        const image = drawRemains(k, clothOf(color));
        this.atlas.add(image, image.w >> 1, image.h - 1);
        this.atlas.add(mirrored(image), image.w >> 1, image.h - 1);
      }
      this.atlas.pack();
      this.lost.set(color, first);
    }
    return first + kind * 2 + left;
  }

  mound(): number {
    if (this.grave < 0) {
      const image = drawMound();
      this.grave = this.atlas.add(image, image.w >> 1, image.h - 2);
      this.atlas.pack();
    }
    return this.grave;
  }
}
