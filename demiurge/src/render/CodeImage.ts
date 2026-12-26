import { colorCode, LIES, shadeCode, type Code } from './Codes';
import { SHADOW_PIXEL, type Pixel } from './Palette';

/** A small picture in codes, laid into the ground of the middle tier. 0 = nothing there. */
export interface CodeImage {
  readonly w: number;
  readonly h: number;
  readonly codes: Uint16Array;
  /** What stands on the ground: the foot of a tree, the south-west corner of a building. */
  readonly ax: number;
  readonly ay: number;
}

/** Stand for the two depths of a shadow; no color has these codes. */
const SHADE = 0xfffe;
const SHADE_EDGE = 0xffff;

/** Code of a pixel; `open` = it faces the sky, so snow can lie on it. */
export const smallCode = (pixel: Pixel, open: boolean): Code =>
  pixel === 0 ? 0 : pixel >>> 24 === 255 ? colorCode(pixel) | (open ? LIES.top : LIES.never) : pixel === SHADOW_PIXEL ? SHADE : SHADE_EDGE;

export function lay(image: CodeImage, codes: Uint16Array, side: number, left: number, top: number): void {
  for (let ty = Math.max(0, -top); ty < image.h && top + ty < side; ty++) {
    for (let tx = Math.max(0, -left); tx < image.w && left + tx < side; tx++) {
      const code = image.codes[ty * image.w + tx];
      if (code === 0) continue;
      const at = (top + ty) * side + left + tx;
      codes[at] = code < SHADE ? code : shadeCode(codes[at], code === SHADE);
    }
  }
}
