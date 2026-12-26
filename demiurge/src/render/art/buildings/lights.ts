/** What can shine on a building: windows, open doors, lanterns, torches, the fire of a forge. */
export const LIGHT_KINDS = ['pane', 'door', 'lamp', 'torch', 'forge', 'fire'] as const;
export type LightKind = (typeof LIGHT_KINDS)[number];

/** One light of a building, in art pixels: x runs east from the west edge of the footprint, y up from its south edge. */
export interface LightSpot {
  readonly kind: LightKind;
  /** The smallest box around it: lower left pixel and size. */
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  /** Its pixels, as pairs of x and y. */
  readonly dots: readonly number[];
}

/** Collects the lights from the map of a picture `w` pixels wide; `left` and `ground` = its pixel at 0, 0. */
export function gather(glows: Uint8Array, kinds: readonly LightKind[], w: number, left: number, ground: number): LightSpot[] {
  const dots: number[][] = kinds.map(() => []);
  for (let i = 0; i < glows.length; i++) if (glows[i] !== 0) dots[glows[i] - 1].push((i % w) - left, ground - Math.floor(i / w));
  return kinds.flatMap((kind, k) => (dots[k].length === 0 ? [] : [box(kind, dots[k])]));
}

function box(kind: LightKind, dots: readonly number[]): LightSpot {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let k = 0; k < dots.length; k += 2) {
    x0 = Math.min(x0, dots[k]);
    x1 = Math.max(x1, dots[k]);
    y0 = Math.min(y0, dots[k + 1]);
    y1 = Math.max(y1, dots[k + 1]);
  }
  return { kind, x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, dots };
}

/** The same lights in a picture that begins `dx` pixels farther east. */
export const moved = (lights: readonly LightSpot[], dx: number): LightSpot[] =>
  lights.map((l) => ({ ...l, x: l.x - dx, dots: l.dots.map((v, k) => (k % 2 === 0 ? v - dx : v)) }));
