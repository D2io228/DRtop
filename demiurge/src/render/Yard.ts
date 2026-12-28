import { THING, THINGS } from '../engine/config';
import { AXES, ROLLS, shapeOf, VARIANTS } from './art/things';
import { carve, castOf } from './art/solids';
import type { SpriteAtlas } from './SpriteAtlas';

/** Sizes are drawn in steps of so much. */
const GRADE = 0.2;
const GRADES = 16;
/** A turn has so many pictures; one more shows a wheel that lies flat. */
const FLAT = ROLLS;
const POSES = ROLLS + 1;
/** Snow lies on it, or it is only a shadow. */
const PLAIN = 0;
const SNOWY = 1;
const CAST = 2;

/** Kinds that show which side is up only while they fly; at rest they lie flat. */
export const LIES_FLAT = Uint8Array.from(THINGS, (key) => (key === 'plank' || key === 'crate' || key === 'thatch' || key === 'floe' ? 1 : 0));

/**
 * Loose bodies from all sides. They are drawn when they are first seen that way; as long as there is no time
 * for a new picture, the most similar one stands in for it.
 */
export class Yard {
  /** Milliseconds left for new pictures in this frame. */
  spare = Infinity;
  private readonly pictures = new Map<number, number>();

  constructor(private readonly atlas: SpriteAtlas) {}

  /** Number of a body without its pose: the pictures of one body stand in a row. */
  private row(kind: number, size: number, look: number, variant: number): number {
    const grade = Math.min(GRADES - 1, Math.max(1, Math.round(size / GRADE)));
    return (((kind * 16 + (look & 15)) * GRADES + grade) * 4 + (variant % VARIANTS[kind])) * 3;
  }

  private get(kind: number, size: number, look: number, variant: number, what: number, axis: number, pose: number): number {
    const first = (this.row(kind, size, look, variant) + what) * AXES * POSES;
    const key = first + axis * POSES + pose;
    const known = this.pictures.get(key);
    if (known !== undefined) return known;
    if (this.spare <= 0) {
      const id = this.like(first, axis, pose);
      if (id >= 0) return id;
    }
    const begun = performance.now();
    const grade = Math.min(GRADES - 1, Math.max(1, Math.round(size / GRADE)));
    const solid = shapeOf(kind, grade * GRADE, look & 15, variant % VARIANTS[kind], pose === FLAT);
    const angle = (axis * Math.PI) / AXES;
    const spin = pose === FLAT ? 0 : (pose * Math.PI * 2) / ROLLS;
    const image = what === CAST ? castOf(solid, angle, spin) : carve(solid, angle, spin, what === SNOWY);
    const id = this.atlas.add(image, image.ax, image.ay);
    this.atlas.pack();
    this.pictures.set(key, id);
    this.spare -= performance.now() - begun;
    return id;
  }

  /** The same body turned a little further, or -1. */
  private like(first: number, axis: number, pose: number): number {
    for (let d = 0; d <= AXES >> 1; d++) {
      for (let r = 0; r < POSES; r++) {
        const p = (pose + r) % POSES;
        const id = this.pictures.get(first + ((axis + d) % AXES) * POSES + p) ?? this.pictures.get(first + ((axis - d + AXES) % AXES) * POSES + p);
        if (id !== undefined) return id;
      }
    }
    return -1;
  }

  /** `angle` of its axis and how far it has rolled around it, both in radians; `flat` = it no longer rolls. */
  thing(kind: number, size: number, look: number, variant: number, angle: number, spin: number, flat: boolean, snowy: boolean): number {
    const turned = Math.round((angle * AXES) / Math.PI);
    const axis = ((turned % AXES) + AXES) % AXES;
    // Half a turn on the ground is the same line, seen from the other end.
    const back = (Math.floor(turned / AXES) & 1) === 1;
    const pose = flat ? (kind === THING.wheel ? FLAT : 0) : ((Math.round(((back ? -spin : spin) * ROLLS) / (Math.PI * 2)) % ROLLS) + ROLLS) % ROLLS;
    return this.get(kind, size, look, variant, snowy ? SNOWY : PLAIN, axis, pose);
  }

  /** Its shadow on the ground, below its middle. */
  cast(kind: number, size: number, look: number, variant: number, angle: number, flat: boolean): number {
    const axis = kind === THING.boulder ? 0 : ((Math.round((angle * AXES) / Math.PI) % AXES) + AXES) % AXES;
    return this.get(kind, size, look, variant, CAST, axis, flat && kind === THING.wheel ? FLAT : 0);
  }
}
