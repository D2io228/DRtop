import type { RampId } from '../engine/config';
import { HIGHLIGHT_PIXEL, INK_PIXEL, ramp, type Pixel } from './Palette';

/**
 * Hand-authored pixel art:
 *   '.' transparent · '1'-'5' primary ramp, dark → light · 'A'-'E' secondary ramp
 *   'x' darkest ink · 'w' brightest highlight · 'k','l','m' swap ramp (dark, middle, light)
 * Outlines are generated, never drawn by hand.
 */
export interface AsciiFrame {
  readonly primary: RampId;
  readonly secondary?: RampId;
  readonly swap?: RampId;
  /** Set to false for glyphs that are always shown on a dark panel. */
  readonly outline?: false;
  readonly rows: readonly string[];
}

export interface PixelImage {
  readonly w: number;
  readonly h: number;
  readonly pixels: Uint32Array;
}

const SWAP_STEP: Record<string, number> = { k: 1, l: 2, m: 3 };

/** A color, and what surrounds it where the shape ends. */
export interface Dab {
  readonly color: Pixel;
  readonly outline: Pixel;
}

/** The color of a character and the outline color its ramp asks for. */
function resolve(frame: AsciiFrame, char: string): Dab | null {
  if (char === '.') return null;
  if (char === 'x') return { color: INK_PIXEL, outline: ramp(frame.primary).pixels[0] };
  if (char === 'w') return { color: HIGHLIGHT_PIXEL, outline: ramp(frame.primary).pixels[0] };
  let id: RampId | undefined = frame.primary;
  let step = '12345'.indexOf(char);
  if (step < 0) {
    id = frame.secondary;
    step = 'ABCDE'.indexOf(char);
  }
  if (step < 0) {
    id = frame.swap;
    step = SWAP_STEP[char] ?? -1;
  }
  if (step < 0 || !id) throw new Error(`Pixel art uses '${char}' without a ramp for it`);
  const { pixels } = ramp(id);
  return { color: pixels[step], outline: pixels[0] };
}

/** Bakes a character map whose colors are given by ramps. `margin` makes room for the outline. */
export function bakeAscii(frame: AsciiFrame, margin: number): PixelImage {
  return bakeChars(frame.rows, margin, (char) => resolve(frame, char), frame.outline !== false);
}

/**
 * Turns a character map into pixels and adds a selective outline: each transparent pixel next to
 * an opaque one takes the darkest step of that neighbor's ramp.
 */
export function bakeChars(rows: readonly string[], margin: number, dab: (char: string) => Dab | null, outlined = true): PixelImage {
  const cols = rows[0].length;
  const w = cols + margin * 2;
  const h = rows.length + margin * 2;
  const pixels = new Uint32Array(w * h);
  const outline = new Uint32Array(w * h);
  for (let y = 0; y < rows.length; y++) {
    const row = rows[y];
    if (row.length !== cols) throw new Error(`Pixel art row ${y} is ${row.length} wide, not ${cols}`);
    for (let x = 0; x < cols; x++) {
      const found = dab(row[x]);
      if (!found) continue;
      const i = (y + margin) * w + x + margin;
      pixels[i] = found.color;
      outline[i] = found.outline;
    }
  }
  if (!outlined) return { w, h, pixels };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (pixels[i] !== 0) continue;
      const color =
        (y > 0 && outline[i - w]) ||
        (x > 0 && outline[i - 1]) ||
        (x < w - 1 && outline[i + 1]) ||
        (y < h - 1 && outline[i + w]);
      if (color) pixels[i] = color;
    }
  }
  return { w, h, pixels };
}
