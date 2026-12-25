import { HIDES, INK, NP_NEAR } from '../engine/config';
import type { PixelImage } from './ascii';
import { shapeDragon, shapeShadow, type Pose } from './art/dragon';
import { shapeHoard, shapeRelic } from './art/hoard';
import type { FrameView } from './Renderer';
import { sprites } from './Sprites';

/** Sizes in which everything is drawn: near, from above, and from far away. */
const SCALES = [1, 0.5, 0.25] as const;
/** Smallest pixel of a dragon in CSS pixels, so that it can be found on the map of the world. */
const LEAST = 1.2;
/** Color of a shadow: the ink, as one opaque pixel. */
const SHADE = 0xff000000 | (Number.parseInt(INK.slice(5, 7), 16) << 16) | (Number.parseInt(INK.slice(3, 5), 16) << 8) | Number.parseInt(INK.slice(1, 3), 16);

type Shape = { image: PixelImage; ax: number; ay: number };

/** Pictures of dragons and lairs, baked when they are first needed. */
export class DragonArt {
  private readonly ready = new Map<string, number>();

  private get(key: string, shape: () => Shape): number {
    const known = this.ready.get(key);
    if (known !== undefined) return known;
    const { atlas } = sprites();
    const { image, ax, ay } = shape();
    const id = atlas.add(image, ax, ay);
    atlas.pack();
    this.ready.set(key, id);
    return id;
  }

  /** Which of the sizes suits this zoom. */
  sizeFor(view: FrameView): number {
    return view.zoom >= NP_NEAR - 0.5 ? 0 : view.zoom >= NP_NEAR / 2 - 0.5 ? 1 : 2;
  }

  dragon(hide: number, pose: Pose, heading: number, size: number): number {
    return this.get(`${hide} ${nameOf(pose)} ${heading} ${size}`, () => shapeDragon(HIDES[hide], pose, heading, SCALES[size]));
  }

  shadow(pose: Pose, heading: number, size: number): number {
    return this.get(`shadow ${nameOf(pose)} ${heading} ${size}`, () => shapeShadow(HIDES[0], pose, heading, SCALES[size], SHADE));
  }

  hoard(gold: number, size: number): number {
    return this.get(`hoard ${gold} ${size}`, () => shapeHoard(gold, SCALES[size]));
  }

  relic(kind: number, size: number): number {
    return this.get(`relic ${kind} ${size}`, () => shapeRelic(kind, SCALES[size]));
  }

  /** Puts a picture on the canvas; from far away it stays larger than the land around it. */
  put(ctx: CanvasRenderingContext2D, view: FrameView, id: number, size: number, x: number, y: number): void {
    const { atlas } = sprites();
    if (size === 0) return atlas.draw(ctx, view, id, x, y);
    const dot = Math.max(view.ppt / (NP_NEAR * SCALES[size]), LEAST * view.scale);
    const [w, h] = [atlas.w[id], atlas.h[id]];
    const left = Math.round(view.ox + x * view.ppt - atlas.ax[id] * dot);
    const top = Math.round(view.oy + y * view.ppt - atlas.ay[id] * dot);
    ctx.drawImage(atlas.pages[atlas.page[id]], atlas.sx[id], atlas.sy[id], w, h, left, top, Math.round(w * dot), Math.round(h * dot));
  }
}

const nameOf = (pose: Pose): string => (pose.kind === 'stand' ? `stand${pose.beat}${pose.gape ? 'o' : ''}` : pose.kind === 'fly' || pose.kind === 'sleep' ? `${pose.kind}${pose.beat}` : pose.kind);

export const dragonArt = new DragonArt();
