import { BOAT_LOOK, RACES, SHIP, SHIPS } from '../engine/config';
import { bakeAscii } from './ascii';
import { drawCatch, drawFoam, drawHull, drawMirror, drawOars, drawSail, drawSinking, drawSmall, SAILS, SINKING, slipSize } from './art/boats';
import { BUILT } from './art/boats/hulls';
import { STROKES } from './art/boats/rigs';
import { drawNet, drawSlip, FOAMS, NET_SIZES } from './art/boats/waters';
import { BIRD_ROWS } from './art/creatures';
import { mirrored } from './art/poses';
import { HEADINGS, type BoatImage } from './art/shipwright';
import { clothOf } from './Masonry';
import type { SpriteAtlas } from './SpriteAtlas';

/** Models without a color of the kingdom on their hull. */
const SMALL: ReadonlySet<number> = new Set([SHIP.boat, SHIP.raft]);

/** Parts of a boat, each with a number of pictures per heading. */
const PART = { hull: 0, sail: 1, mirror: 2, foam: 3, oars: 4, sinking: 5, small: 6, load: 7, slip: 8 } as const;
const PICTURES = [2, SAILS, 2, FOAMS, STROKES, SINKING, 2, 2, 6] as const;
const PARTS = PICTURES.length;
const MOST = Math.max(...PICTURES);
/** Without these a boat would not be there at all; the others can follow a few frames later. */
const WHOLE = [true, true, false, false, false, true, true, false, true];
/** Only ships of war, traders and transports show the color of the kingdom on their hull. */
const PLAIN = 0;

/**
 * Boats are drawn when they are first seen: sixteen headings of every kind in the style of every
 * people and the color of every kingdom are far too many to draw in advance. When many come into
 * view at once, they borrow similar pictures until there is time for their own.
 */
export class Boathouse {
  /** Milliseconds left for new pictures in this frame; the Flotilla sets it. */
  spare = Infinity;
  private readonly pictures = new Map<number, number>();
  private nets = -1;
  private gulls = -1;

  constructor(private readonly atlas: SpriteAtlas) {}

  private get(part: number, kind: number, race: number, color: number, heading: number, picture: number): number {
    const first = (((color * RACES.length + race) * SHIPS.length + kind) * PARTS + part) * MOST * HEADINGS;
    const key = first + picture * HEADINGS + heading;
    const known = this.pictures.get(key);
    if (known !== undefined) return known;
    if (this.spare <= 0) {
      const id = this.like(first, heading, picture);
      if (id >= 0 || !WHOLE[part]) return id;
    }
    const begun = performance.now();
    const image = draw(part, kind, race, color, heading, picture);
    const id = this.atlas.add(image, image.ax, image.ay);
    this.atlas.pack();
    this.pictures.set(key, id);
    this.spare -= performance.now() - begun;
    return id;
  }

  /** The most similar picture there is already: the same boat turned a little, or with its sail full. -1 = none. */
  private like(first: number, heading: number, picture: number): number {
    for (let p = picture; ; p = 0) {
      for (let d = 0; d <= HEADINGS >> 1; d++) {
        const id = this.pictures.get(first + p * HEADINGS + ((heading + d) % HEADINGS)) ?? this.pictures.get(first + p * HEADINGS + ((heading - d + HEADINGS) % HEADINGS));
        if (id !== undefined) return id;
      }
      if (p === 0) return -1;
    }
  }

  hull(kind: number, race: number, color: number, heading: number, worn: boolean): number {
    return this.get(PART.hull, kind, race, SMALL.has(kind) ? PLAIN : color, heading, worn ? 1 : 0);
  }

  /** `sail` as in `drawSail`. */
  sail(kind: number, race: number, color: number, heading: number, sail: number): number {
    return this.get(PART.sail, kind, race, color, heading, sail);
  }

  mirror(kind: number, race: number, color: number, heading: number, sails: boolean): number {
    return this.get(PART.mirror, kind, race, color, heading, sails ? 1 : 0);
  }

  foam(kind: number, race: number, heading: number, frame: number): number {
    return this.get(PART.foam, kind, race, PLAIN, heading, frame);
  }

  oars(kind: number, race: number, heading: number, stroke: number): number {
    return this.get(PART.oars, kind, race, PLAIN, heading, stroke);
  }

  sinking(kind: number, race: number, color: number, heading: number, frame: number): number {
    return this.get(PART.sinking, kind, race, color, heading, frame);
  }

  /** For the view from above: hull and sail at half the size. */
  small(kind: number, race: number, color: number, heading: number, sails: boolean): number {
    return this.get(PART.small, kind, race, color, heading, sails ? 1 : 0);
  }

  /** Fish in a fishing boat: some on the planks (0), or a heap up to the benches (1). */
  load(race: number, heading: number, heap: number): number {
    return this.get(PART.load, 0, race, PLAIN, heading, heap);
  }

  /** `built` 0..1; `wet` = there is no beach, and it takes shape beside the planks of the pier. */
  slip(kind: number, race: number, color: number, heading: number, built: number, wet: boolean): number {
    return this.get(PART.slip, kind, race, SMALL.has(kind) ? PLAIN : color, heading, (built < 0.35 ? BUILT.ribs : built < 0.7 ? BUILT.half : BUILT.planked) + (wet ? 3 : 0));
  }

  /** A net on the water; the corks dance between two frames. */
  net(size: number, frame: number): number {
    if (this.nets < 0) {
      this.nets = this.atlas.count;
      for (let s = 0; s < NET_SIZES; s++) {
        for (let f = 0; f < 2; f++) {
          const image = drawNet(s, f);
          this.atlas.add(image, image.ax, image.ay);
        }
      }
      this.atlas.pack();
    }
    return this.nets + Math.min(NET_SIZES - 1, size) * 2 + (frame & 1);
  }

  /** Frames as those of the other birds. */
  gull(frame: number, left: number): number {
    if (this.gulls < 0) {
      this.gulls = this.atlas.count;
      for (const rows of BIRD_ROWS) {
        const image = bakeAscii({ primary: 'foam', secondary: 'gold', rows }, 1);
        this.atlas.add(image, image.w / 2, image.h / 2);
        this.atlas.add(mirrored(image), image.w / 2, image.h / 2);
      }
      this.atlas.pack();
    }
    return this.gulls + frame * 2 + left;
  }
}

function draw(part: number, kind: number, race: number, color: number, heading: number, picture: number): BoatImage {
  const cloth = clothOf(color);
  switch (part) {
    case PART.hull:
      return drawHull(kind, race, cloth, heading, picture === 0 ? BUILT.whole : BUILT.worn);
    case PART.sail:
      return drawSail(kind, race, cloth, heading, picture);
    case PART.mirror:
      return drawMirror(kind, race, cloth, heading, picture === 1, BOAT_LOOK.mirror);
    case PART.foam:
      return drawFoam(kind, race, heading, picture);
    case PART.oars:
      return drawOars(kind, race, heading, picture);
    case PART.sinking:
      return drawSinking(kind, race, cloth, heading, picture);
    case PART.small:
      return drawSmall(kind, race, cloth, heading, picture === 1);
    case PART.load:
      return drawCatch(race, heading, picture);
    default:
      return drawSlip(slipSize(kind), heading, kind, race, cloth, picture % 3, picture >= 3);
  }
}
