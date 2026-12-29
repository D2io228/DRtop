import { BOAT, ROLE_OF } from '../../../engine/config';
import { hash01 } from '../../../engine/Rng';
import { ramp, type Ramp } from '../../Palette';
import type { Model } from '../shipwright';
import { hullOf, halfWidth, topAt } from './hulls';

/** A mast with its sail, in native pixels. */
interface Mast {
  /** Where the mast stands along the keel, and its height. */
  readonly at: number;
  readonly mast: number;
  /** Upper and lower edge of the sail, and half its width. */
  readonly head: number;
  readonly foot: number;
  readonly span: number;
}

/** What stands on a boat: the mast the crew sails with, those before and behind it, and pairs of oars. */
interface Rig extends Mast {
  readonly more?: readonly Mast[];
  readonly oars: number;
}

/** Rigs in the order of SHIPS. */
export const RIGS: readonly Rig[] = [
  { at: 1.4, mast: 19.4, head: 16.4, foot: 7, span: 5.6, oars: 1 },
  { at: 1.8, mast: 31, head: 26.4, foot: 11, span: 9.6, oars: 0 },
  { at: 0.8, mast: 29.5, head: 24.4, foot: 10, span: 9.4, oars: 6 },
  { at: 1.5, mast: 32, head: 27.2, foot: 12.5, span: 11, oars: 0 },
  { at: 0.8, mast: 13.4, head: 11.6, foot: 4.4, span: 3.8, oars: 1 },
  { at: 1.6, mast: 37, head: 31.6, foot: 13.6, span: 11.4, oars: 0 },
  { at: 4.6, mast: 34, head: 29.4, foot: 12, span: 9, oars: 0, more: [{ at: -8.4, mast: 29, head: 25, foot: 13.4, span: 6.6 }] },
  { at: 1.4, mast: 41, head: 35.6, foot: 15, span: 11.6, oars: 0, more: [{ at: 14, mast: 32, head: 27.4, foot: 16.4, span: 7.4 }, { at: -13.6, mast: 32, head: 28, foot: 19, span: 6 }] },
  { at: 1, mast: 42, head: 37, foot: 14.6, span: 11.4, oars: 0, more: [{ at: 14.6, mast: 35, head: 30.4, foot: 14.4, span: 8.4 }, { at: -13.8, mast: 33, head: 29, foot: 18.4, span: 6.6 }] },
  { at: 0.6, mast: 48, head: 42.4, foot: 17, span: 12.6, oars: 0, more: [{ at: 16.4, mast: 41, head: 36, foot: 17, span: 9.8 }, { at: -15.4, mast: 38, head: 33.4, foot: 20, span: 8 }] },
];
const mastsOf = (kind: number): readonly Mast[] => {
  const rig = RIGS[kind];
  return rig.more ? [...rig.more, rig] : [rig];
};
/** Rafts and boats carry a stick and a rag. */
const light = (kind: number): boolean => ROLE_OF[kind] === BOAT.fisher;

/** Where the wind blows to, seen from the helm: straight ahead, to starboard, to port. */
export const BRACES = 3;
const BLOWS = [0, 1.15, -1.15] as const;
/** Full, and two that flutter. */
export const RIPPLES = 3;

const mastWood = (race: number): Uint32Array => ramp(race === 1 ? 'livingWood' : race === 3 ? 'bark' : 'timber').pixels;

function mast(m: Model, kind: number, race: number, { at, mast: high }: Mast): void {
  const wood = mastWood(race);
  const { deck } = hullOf(kind, race);
  for (let z = deck; z <= high; z += 0.45) {
    m.dot(at, 0, z, wood, 3, -0.2);
    if (!light(kind)) m.dot(at + 0.6, 0.6, z, wood, 2, -0.3);
  }
}

/** A little flag that shows the wind, in the color of the kingdom. */
function pennant(m: Model, kind: number, blows: number, ripple: number, cloth: Ramp): void {
  const { at, mast: high } = RIGS[kind];
  const long = light(kind) ? 5 : 9;
  const deep = light(kind) ? 2 : 3;
  for (let k = 0; k <= long; k += 0.4) {
    const wave = Math.sin(k * 0.9 + ripple * 2.1) * 0.6 * (k / long);
    for (let z = 0; z <= (1 - k / long) * deep + 0.4; z += 0.4) m.dot(at + Math.cos(blows) * k, Math.sin(blows) * k, high - 0.2 - z + wave, cloth.pixels, z < 0.8 ? 4 : 3, 0.4);
  }
}

interface Cloth {
  /** Half the width of the sail, as a share of the widest, `q` of the way down; and how far down it reaches at `p` across. */
  cut(q: number): number;
  hem(p: number): number;
  /** Color at a place: ramp, and steps darker or lighter. */
  dye(p: number, q: number, cloth: Ramp): readonly [Uint32Array, number];
}

const SAILS: readonly Cloth[] = [
  // Broad stripes of the king's color on wool.
  {
    cut: (q) => 0.94 + 0.08 * q, hem: () => 1,
    dye: (p, _, cloth) => (Math.abs(p) < 0.2 || (Math.abs(p) > 0.6 && Math.abs(p) < 0.92) ? [cloth.pixels, 0] : [ramp('wool').pixels, 0]),
  },
  // A leaf with its veins.
  {
    cut: (q) => Math.sin(Math.PI * (0.12 + 0.74 * q)) ** 0.75 * 1.06, hem: (p) => 1 + 0.12 * (1 - Math.abs(p)),
    dye: (p, q, cloth) => (Math.abs(p) < 0.09 ? [cloth.pixels, -1] : Math.abs((q * 4.2 - Math.abs(p) * 1.5 + 8) % 1) < 0.2 ? [cloth.pixels, 1] : q < 0.32 + 0.2 * Math.abs(p) ? [cloth.pixels, 0] : [ramp('silverLeaf').pixels, 2]),
  },
  // A field of color with a border, and the anvil of the guild as a square on its point.
  {
    cut: () => 1.05, hem: () => 0.92,
    dye: (p, q, cloth) => (Math.abs(p) > 0.86 || q < 0.1 || q > 0.84 ? [ramp('linen').pixels, 1] : Math.abs(p) * 1.1 + Math.abs(q - 0.48) * 1.5 < 0.42 ? [ramp('gold').pixels, 1] : [cloth.pixels, 0]),
  },
  // Hides sewn together, torn below, with the mark of a claw.
  {
    cut: (q) => 0.78 + 0.3 * q, hem: (p) => 0.86 + 0.2 * Math.abs(((p * 2.6 + 9) % 1) - 0.5),
    dye(p, q, cloth) {
      if (Math.abs(((p + 0.5 * q) * 2.6 + 9) % 1) < 0.26 && q > 0.2 && q < 0.8) return [cloth.pixels, 0];
      return [ramp(hash01(Math.floor(p * 2.2 + 9), Math.floor(q * 2.6), 41) < 0.4 ? 'leather' : 'hide').pixels, q > 0.45 && q < 0.52 ? -1 : 0];
    },
  },
];

/** Mast, yard and a sail full of wind. */
export function laySail(m: Model, kind: number, race: number, cloth: Ramp, brace: number, ripple: number): void {
  for (const one of mastsOf(kind)) hoist(m, kind, race, cloth, brace, ripple, one);
  pennant(m, kind, BLOWS[brace], ripple, cloth);
}

function hoist(m: Model, kind: number, race: number, cloth: Ramp, brace: number, ripple: number, one: Mast): void {
  const { at, head, foot, span } = one;
  const blows = BLOWS[brace];
  // The yard turns halfway into the wind, and a little toward the viewer: a sail seen from its edge is a stick.
  const normal = blows * 0.55 + 0.46 * m.south[1] * Math.abs(m.south[1]) ** 3;
  const [nu, nv] = [Math.cos(normal), Math.sin(normal)];
  const [yu, yv] = [-nv, nu];
  const { cut, hem, dye } = SAILS[race];
  mast(m, kind, race, one);
  const wide = span;
  const high = head - foot;
  const belly = wide * (ripple === 0 ? 0.5 : 0.4);
  for (let p = -1; p <= 1; p += 0.36 / wide) {
    const reach = hem(p);
    for (let q = 0; q <= reach; q += 0.4 / high) {
      const half = wide * cut(Math.min(1, q));
      const round = 1 - p * p;
      const wave = ripple === 0 ? 0 : Math.sin(p * 4.4 + q * 2.4 + ripple * 2.6) * 0.8 * (0.3 + q);
      const deep = belly * round ** 0.7 * Math.sin(Math.PI * Math.min(1, 0.12 + q * 0.8)) + wave;
      const across = p * half;
      // The belly turns its left side to the light and its right side away from it.
      const [bend, sag] = [-2 * p * belly * 0.9 / wide - (ripple === 0 ? 0 : Math.cos(p * 4.4 + q * 2.4 + ripple * 2.6) * 0.5), (0.45 - q) * 1.2];
      const [au, av] = [nu - yu * bend, nv - yv * bend];
      const [colors, step] = dye(p, q, cloth);
      // The side that is seen is the one that turns south.
      const south = au * m.south[0] + av * m.south[1] >= 0 ? 1 : -1;
      const lit = m.light(au * south * 0.8, av * south * 0.8, sag * 0.5 + 0.34);
      m.dot(at + nu * (deep + 0.6) + yu * across, nv * (deep + 0.6) + yv * across, head - q * high, colors, Math.max(1, lit + step), 0.1);
    }
  }
  const wood = mastWood(race);
  const yard = wide * cut(0) + 0.8;
  for (let p = -yard; p <= yard; p += 0.4) m.dot(at + yu * p + nu * 0.4, yv * p + nv * 0.4, head + 0.5, wood, 3, 0.5);
}

/** The sail rolled up under its yard, which is lowered a little. */
export function layFurled(m: Model, kind: number, race: number, cloth: Ramp, ripple: number, bare = false): void {
  for (const one of mastsOf(kind)) {
    mast(m, kind, race, one);
    if (!bare) furl(m, race, cloth, one);
  }
  if (!bare) pennant(m, kind, Math.PI * (ripple === 0 ? 0.94 : 1.06), ripple, cloth);
}

function furl(m: Model, race: number, cloth: Ramp, { at, head, span }: Mast): void {
  const wood = mastWood(race);
  const z = head * 0.82;
  const wool = ramp(race === 1 ? 'silverLeaf' : race === 3 ? 'hide' : race === 2 ? 'linen' : 'wool').pixels;
  for (let p = -span; p <= span; p += 0.36) {
    const sag = 1.5 * (1 - (p / span) ** 2) + 0.5;
    m.dot(at + 0.4, p, z + 0.9, wood, 3, 0.4);
    for (let d = 0; d <= sag; d += 0.4) m.dot(at + 0.6, p, z - d, Math.floor(p / 2.4 + 40) % 2 === 0 ? wool : cloth.pixels, d < 0.7 ? 4 : 2, 0.5);
  }
}

/** Oars in the water, at one of four moments of a stroke. */
export const STROKES = 4;
export function layOars(m: Model, kind: number, race: number, stroke: number): void {
  const { oars } = RIGS[kind];
  const h = hullOf(kind, race);
  const wood = ramp('plank').pixels;
  const swing = [-0.5, 0, 0.5, 0][stroke];
  const lift = stroke === 1 ? 2.2 : 0;
  for (let n = 0; n < oars; n++) {
    const u = light(kind) ? -0.6 : -h.long * 0.5 + (n * h.long) / (oars - 0.4);
    const t = u / h.long;
    for (const side of [-1, 1]) {
      const v = halfWidth(h, t);
      const far = light(kind) ? 5 : 6.4;
      m.line([u, side * v, topAt(h, t) - 0.4], [u - swing * far, side * (v + far), 0.2 + lift], wood, 3, 0.8);
    }
  }
}
