import { bakeChars, type Dab, type PixelImage } from '../ascii';
import { ramp, type Ramp } from '../Palette';

/** Pictures of an engine: two while it is built, then at rest, drawn back, and let go. */
export const ENGINE_FRAMES = 5;
export const ENGINE_FRAME = { beams: 0, frame: 1, rest: 2, back: 3, blow: 4 } as const;

const W = 30;
const H = 20;
/** Middle of the engine between its wheels, and the ground. */
const MIDDLE = 14;
const GROUND = H - 1;

/** A sheet of characters: '1'-'5' wood, 'A'-'E' iron, 'a'-'e' hides, 'k'-'m' the color of the kingdom, 's', 't' stone, 'r' rope. */
class Sheet {
  readonly rows: string[][] = Array.from({ length: H }, () => new Array<string>(W).fill('.'));

  dot(x: number, y: number, c: string): void {
    const row = this.rows[Math.round(y)];
    if (row && x >= 0 && x < W) row[Math.round(x)] = c;
  }

  rect(x: number, y: number, w: number, h: number, c: string): void {
    for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) this.dot(x + dx, y + dy, c);
  }

  line(x0: number, y0: number, x1: number, y1: number, c: string, thick = 1): void {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let k = 0; k <= n; k++) for (let d = 0; d < thick; d++) this.dot(x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n + d, c);
  }

  /** A wheel of planks with an iron hub. */
  wheel(x: number, y: number): void {
    this.rect(x - 1, y - 2, 3, 5, '2');
    this.rect(x - 2, y - 1, 5, 3, '2');
    this.rect(x - 1, y - 1, 2, 2, '3');
    this.dot(x - 1, y - 2, '4');
    this.dot(x - 2, y - 1, '4');
    this.dot(x, y, 'D');
  }
}

/** A log with an iron head, hung from the beams of a shed on wheels under wet hides. */
function ram(sheet: Sheet, frame: number): void {
  const left = 5;
  const right = 22;
  if (frame === ENGINE_FRAME.beams) {
    sheet.rect(left, GROUND - 1, 16, 1, '4');
    sheet.rect(left + 2, GROUND, 17, 1, '2');
    sheet.line(left + 3, GROUND - 4, left + 12, GROUND - 2, '3');
    return;
  }
  // The far wheels and posts first.
  for (const x of [left + 1, right - 1]) sheet.rect(x, 5, 1, 11, '1');
  if (frame !== ENGINE_FRAME.frame) {
    const shift = frame === ENGINE_FRAME.back ? -3 : frame === ENGINE_FRAME.blow ? 3 : 0;
    const y = 10;
    for (const x of [9, 18]) sheet.line(x, 5, x + shift, y, 'r');
    sheet.rect(3 + shift, y, 20, 1, '4');
    sheet.rect(3 + shift, y + 1, 20, 1, '3');
    sheet.rect(3 + shift, y + 2, 20, 1, '1');
    sheet.rect(2 + shift, y, 1, 3, '5');
    sheet.rect(21 + shift, y, 3, 3, 'C');
    sheet.rect(21 + shift, y, 3, 1, 'E');
    sheet.rect(24 + shift, y, 2, 2, 'D');
    sheet.dot(24 + shift, y + 2, 'B');
    sheet.dot(26 + shift, y + 1, 'E');
    for (const x of [8, 14]) sheet.rect(x + shift, y, 1, 3, 'C');
  }
  sheet.rect(left, 6, 1, 10, '4');
  sheet.rect(right, 6, 1, 10, '3');
  sheet.rect(left, 14, right - left + 1, 1, '3');
  sheet.rect(left, 15, right - left + 1, 1, '1');
  sheet.wheel(left + 2, GROUND - 2);
  sheet.wheel(right - 2, GROUND - 2);
  if (frame === ENGINE_FRAME.frame) {
    sheet.rect(left - 1, 4, right - left + 3, 1, '4');
    sheet.line(left, 4, MIDDLE - 1, 1, '3');
    sheet.line(right, 4, MIDDLE, 1, '2');
    return;
  }
  // The roof: patched hides, with a strip of cloth along the ridge.
  for (let row = 0; row < 5; row++) {
    const from = left - 1 - (row > 2 ? 1 : 0) + (row < 2 ? 2 - row : 0);
    const to = right + 1 + (row > 2 ? 1 : 0) - (row < 2 ? 2 - row : 0);
    for (let x = from; x <= to; x++) {
      const patch = Math.floor(x / 5) + (row > 2 ? 1 : 0);
      sheet.dot(x, 1 + row, row === 0 ? 'd' : row === 4 ? 'a' : (x + row * 2) % 5 === 0 ? 'b' : patch % 2 === 0 ? 'c' : 'd');
    }
  }
  for (let y = 1; y < 6; y++) sheet.rect(12, y, 4, 1, y === 1 ? 'm' : y === 5 ? 'k' : 'l');
}

/** An arm on a strong frame, pulled down by ropes until it is let go. */
function catapult(sheet: Sheet, frame: number): void {
  if (frame === ENGINE_FRAME.beams) {
    sheet.rect(8, GROUND - 1, 12, 1, '4');
    sheet.rect(7, GROUND, 14, 1, '2');
    sheet.line(10, GROUND - 4, 18, GROUND - 2, '3');
    return;
  }
  const base = 15;
  sheet.rect(6, base - 2, 16, 1, '1');
  // The far leg of the frame.
  sheet.line(18, base - 1, 16, 5, '1');
  if (frame !== ENGINE_FRAME.frame) {
    const [px, py] = [15, base - 2];
    // Where the end of the arm is: down behind, on its way, and up against the beam.
    const [ex, ey] = frame === ENGINE_FRAME.rest ? [4, 9] : frame === ENGINE_FRAME.back ? [8, 3] : [16, 1];
    sheet.line(px, py, ex, ey, '4', 2);
    if (frame === ENGINE_FRAME.rest) {
      sheet.line(ex + 2, ey + 2, 8, base - 1, 'r');
      sheet.rect(ex - 2, ey - 2, 3, 2, 't');
      sheet.dot(ex - 2, ey - 2, 's');
    }
    sheet.rect(ex - 2, ey, 4, 1, '5');
    sheet.rect(ex - 1, ey + 1, 3, 1, '2');
    sheet.rect(px - 1, py - 1, 3, 3, 'r');
    sheet.dot(px, py, 'D');
  }
  sheet.line(20, base - 1, 18, 4, '3', 1);
  sheet.line(21, base - 1, 19, 4, '4', 1);
  sheet.rect(15, 4, 5, 2, '3');
  sheet.rect(15, 4, 5, 1, '5');
  sheet.rect(5, base, 18, 1, '4');
  sheet.rect(5, base + 1, 18, 1, '2');
  for (const x of [9, 13, 17]) sheet.dot(x, base, 'D');
  sheet.wheel(8, GROUND - 2);
  sheet.wheel(20, GROUND - 2);
  if (frame !== ENGINE_FRAME.frame) {
    // A pennant in the color of the kingdom.
    sheet.rect(20, 0, 1, 5, '3');
    sheet.rect(21, 0, 3, 1, 'm');
    sheet.rect(21, 1, 4, 1, 'l');
    sheet.rect(21, 2, 2, 1, 'k');
  }
}

/** A long arm with a chest of stones at its short end, higher than any house. */
function trebuchet(sheet: Sheet, frame: number): void {
  if (frame === ENGINE_FRAME.beams) {
    sheet.rect(6, GROUND - 1, 16, 1, '4');
    sheet.rect(5, GROUND, 18, 1, '2');
    sheet.line(8, GROUND - 5, 20, GROUND - 2, '3');
    sheet.rect(21, GROUND - 3, 4, 3, 'k');
    return;
  }
  const [px, py] = [15, 7];
  sheet.rect(4, 17, 22, 1, '4');
  sheet.rect(4, 18, 22, 1, '2');
  for (const x of [7, 14, 22]) sheet.dot(x, 17, 'D');
  sheet.line(8, 16, px, py, '1');
  sheet.line(22, 16, px, py, '1');
  if (frame !== ENGINE_FRAME.frame) {
    // The end with the sling, and the end with the weight: down and up, on their way, and the other way round.
    const [ex, ey, wx, wy] = frame === ENGINE_FRAME.rest ? [3, 15, 20, 3] : frame === ENGINE_FRAME.back ? [3, 5, 20, 8] : [11, 0, 18, 12];
    sheet.line(px, py, ex, ey, '4');
    sheet.line(px, py + 1, ex, ey + 1, '2');
    sheet.line(px, py, wx, wy, '4', 2);
    sheet.rect(wx - 1, wy + 1, 5, 4, '2');
    sheet.rect(wx - 1, wy + 1, 5, 1, '4');
    sheet.rect(wx, wy, 3, 1, 't');
    if (frame === ENGINE_FRAME.rest) {
      sheet.line(ex, ey, 9, 16, 'r');
      sheet.rect(9, 15, 2, 2, 't');
    } else sheet.line(ex, ey, ex + (frame === ENGINE_FRAME.back ? -2 : 4), Math.max(0, ey - 2), 'r');
  }
  sheet.line(9, 16, px, py - 1, '4');
  sheet.line(21, 16, px + 1, py - 1, '3');
  sheet.rect(px - 1, py - 1, 3, 3, 'C');
  sheet.dot(px, py, 'E');
  if (frame !== ENGINE_FRAME.frame) {
    sheet.rect(24, 9, 1, 8, '3');
    sheet.rect(25, 9, 4, 1, 'm');
    sheet.rect(25, 10, 4, 2, 'l');
    sheet.rect(25, 12, 2, 1, 'k');
  }
}

/** A barrel of bronze between two wheels, with its trail on the ground. */
function cannon(sheet: Sheet, frame: number): void {
  if (frame === ENGINE_FRAME.beams) {
    sheet.rect(8, GROUND - 1, 12, 1, '4');
    sheet.rect(10, GROUND - 3, 9, 2, 'B');
    sheet.rect(10, GROUND - 3, 9, 1, 'D');
    return;
  }
  // It jumps back when it speaks.
  const shift = frame === ENGINE_FRAME.back ? -3 : frame === ENGINE_FRAME.blow ? -1 : 0;
  sheet.line(3 + shift, GROUND - 1, 13 + shift, 12, '3', 2);
  sheet.line(3 + shift, GROUND - 1, 8 + shift, 15, '4');
  if (frame !== ENGINE_FRAME.frame) {
    for (let k = 0; k < 17; k++) {
      const y = 12 - Math.round(k * 0.18);
      sheet.dot(9 + k + shift, y - 2, 'E');
      sheet.dot(9 + k + shift, y - 1, 'D');
      sheet.dot(9 + k + shift, y, 'C');
      if (k < 13) sheet.dot(9 + k + shift, y + 1, 'A');
    }
    for (const x of [9, 15, 24]) sheet.rect(x + shift, 8 - Math.round((x - 9) * 0.18) + 1, 1, 5, 'B');
    sheet.rect(7 + shift, 11, 2, 2, 'C');
    sheet.rect(25 + shift, 7, 2, 4, 'D');
  }
  sheet.rect(13 + shift, 11, 5, 5, '1');
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    sheet.dot(15 + shift + Math.cos(a) * 4, GROUND - 4 + Math.sin(a) * 4, k % 3 === 0 ? '5' : '3');
    if (k % 2 === 0) for (let r = 1; r < 4; r++) sheet.dot(15 + shift + Math.cos(a) * r, GROUND - 4 + Math.sin(a) * r, '4');
  }
  sheet.rect(14 + shift, GROUND - 5, 2, 2, 'D');
  if (frame !== ENGINE_FRAME.frame) {
    sheet.rect(5 + shift, 8, 1, 9, '3');
    sheet.rect(1 + shift, 8, 4, 1, 'm');
    sheet.rect(0 + shift, 9, 5, 2, 'l');
  }
}

const RAMPS: ReadonlyArray<readonly [chars: string, ramp: Ramp]> = [
  ['12345', ramp('timber')], ['ABCDE', ramp('steel')], ['abcde', ramp('hide')], [' r', ramp('linen')], ['  ts', ramp('rock')],
];

function dabOf(cloth: Ramp): (char: string) => Dab | null {
  return (char) => {
    if (char === '.') return null;
    const own = 'klm'.indexOf(char);
    if (own >= 0) return { color: cloth.pixels[own + 1], outline: cloth.pixels[0] };
    for (const [chars, { pixels }] of RAMPS) {
      const step = chars.indexOf(char);
      if (step >= 0) return { color: pixels[step], outline: pixels[0] };
    }
    throw new Error(`An engine uses '${char}'`);
  };
}

/** By ENGINE. */
const PAINT = [ram, catapult, trebuchet, cannon] as const;

/** One picture of an engine that looks to the right, with the pixel that stands on the ground in its middle. */
export function drawEngine(kind: number, frame: number, cloth: Ramp): PixelImage & { readonly ax: number; readonly ay: number } {
  const sheet = new Sheet();
  PAINT[kind](sheet, frame);
  return { ...bakeChars(sheet.rows.map((row) => row.join('')), 1, dabOf(cloth)), ax: MIDDLE + 1, ay: GROUND + 1 };
}
