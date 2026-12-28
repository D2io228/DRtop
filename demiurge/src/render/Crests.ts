import { hash01 } from '../engine/Rng';
import { ramp } from './Palette';

/** Directions, sizes and moments of a wave there is a picture of. */
export const CREST_DIRS = 16;
export const CREST_SIZES = 5;
export const CREST_FRAMES = 4;
/** Side of one picture in native pixels. */
export const CREST_SIDE = 26;
/** Half width of the crests by size, and how far white water trails behind them. */
const HALF = [3.5, 5, 6.5, 8.5, 10.5];
const FOAM = [0, 0, 1.6, 3.2, 5];
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** Rising, full, breaking, and what is left of it. */
const FRAMES = [
  { wide: 0.6, crest: true, foam: 0, dark: 0.5 },
  { wide: 1, crest: true, foam: 0.4, dark: 1 },
  { wide: 1, crest: true, foam: 1, dark: 1 },
  { wide: 0.9, crest: false, foam: 1, dark: 0 },
] as const;

/** Number of the direction nearest to a vector. */
export const crestDir = (dx: number, dy: number): number => (Math.round((Math.atan2(dy, dx) / (Math.PI * 2)) * CREST_DIRS) + CREST_DIRS) % CREST_DIRS;

let sheet: HTMLCanvasElement | null = null;

/** Left, top, width and height of what is painted in each picture, with a rim of one pixel: the rest need not be drawn. */
export const CREST_BOX = new Uint8Array(CREST_DIRS * CREST_SIZES * CREST_FRAMES * 4);

/** Where the box of a picture starts in `CREST_BOX`. */
export const crestBox = (dir: number, size: number, frame: number): number => ((dir * CREST_SIZES + size) * CREST_FRAMES + frame) * 4;

/** All crests on one sheet: frames of all sizes side by side, one row per direction. */
export function crestSheet(): HTMLCanvasElement {
  if (sheet) return sheet;
  sheet = document.createElement('canvas');
  sheet.width = CREST_SIDE * CREST_SIZES * CREST_FRAMES;
  sheet.height = CREST_SIDE * CREST_DIRS;
  const ctx = sheet.getContext('2d');
  if (!ctx) return sheet;
  for (let dir = 0; dir < CREST_DIRS; dir++) {
    for (let size = 0; size < CREST_SIZES; size++) {
      for (let frame = 0; frame < CREST_FRAMES; frame++) paint(ctx, (size * CREST_FRAMES + frame) * CREST_SIDE, dir * CREST_SIDE, dir, size, frame);
    }
  }
  return sheet;
}

function paint(ctx: CanvasRenderingContext2D, left: number, top: number, dir: number, size: number, frame: number): void {
  const angle = (dir / CREST_DIRS) * Math.PI * 2;
  const [dx, dy] = [Math.cos(angle), Math.sin(angle)];
  const { wide, crest, foam, dark } = FRAMES[frame];
  const half = HALF[size] * wide;
  const trail = FOAM[size] * foam;
  const light = ramp('foam').hex;
  const deep = ramp('ocean').hex[0];
  // The light comes from the north-west: a face that looks there shines, the other one lies in the shade.
  const lit = dx + dy < 0.2;
  let [x0, y0, x1, y1] = [CREST_SIDE, CREST_SIDE, 0, 0];
  for (let y = 0; y < CREST_SIDE; y++) {
    for (let x = 0; x < CREST_SIDE; x++) {
      const px = x + 0.5 - CREST_SIDE / 2;
      const py = y + 0.5 - CREST_SIDE / 2;
      const across = (px * -dy + py * dx) / half;
      if (Math.abs(across) > 1) continue;
      // The ends of a wave hang back.
      const ahead = px * dx + py * dy + across * across * half * 0.34;
      const order = (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
      let color = '';
      let alpha = 1;
      if (Math.abs(ahead) <= 0.55) {
        if (crest) color = light[trail > 0 ? 4 : size > 0 ? 3 : 2];
        else if (order < 0.5) color = light[3];
      } else if (ahead < 0 && ahead > -trail - 0.5) {
        if (order < (1 + ahead / (trail + 0.5)) * (crest ? 0.95 : 0.6)) color = light[ahead > -1.6 && crest ? 4 : 3];
      } else if (dark > 0 && ((lit && ahead < 0 && ahead > -1.6 - trail) || (!lit && ahead > 0 && ahead < 1.7)) && Math.abs(across) < 0.9) {
        color = deep;
        alpha = 0.42 * dark;
      }
      if (color === '') continue;
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.fillRect(left + x, top + y, 1, 1);
    }
  }
  ctx.globalAlpha = 1;
  if (x1 < x0) return;
  [x0, y0] = [Math.max(0, x0 - 1), Math.max(0, y0 - 1)];
  CREST_BOX.set([x0, y0, Math.min(CREST_SIDE, x1 + 2) - x0, Math.min(CREST_SIDE, y1 + 2) - y0], crestBox(dir, size, frame));
}

let bed: HTMLCanvasElement | null = null;

/** The bottom of the sea where the water has left it: a ragged patch of wet sand with puddles. */
export function bedPatch(): HTMLCanvasElement {
  if (bed) return bed;
  bed = document.createElement('canvas');
  bed.width = bed.height = CREST_SIDE;
  const ctx = bed.getContext('2d');
  if (!ctx) return bed;
  const sand = ramp('beach').hex;
  const pool = ramp('shallow').hex[2];
  for (let y = 0; y < CREST_SIDE; y++) {
    for (let x = 0; x < CREST_SIDE; x++) {
      const far = Math.hypot(x + 0.5 - CREST_SIDE / 2, y + 0.5 - CREST_SIDE / 2) + hash01(x, y, 7027) * 2.4;
      const order = (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
      if (far > 8.5 || (far > 6 && order > (8.5 - far) / 2.5)) continue;
      const roll = hash01(x >> 1, y, 7039);
      ctx.fillStyle = roll < 0.08 ? pool : roll < 0.3 ? sand[1] : sand[2];
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return bed;
}
