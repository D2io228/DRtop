import { hash01 } from '../../../engine/Rng';
import { BOAT, ROLE_OF, SHIP, type RampId } from '../../../engine/config';
import { ramp, type Ramp } from '../../Palette';
import type { Model } from '../shipwright';
import { TALL } from './decks';

/** Shape of a hull in native pixels. */
export interface Hull {
  /** Half the length and half the width at the gunwale, and its height above the water. */
  readonly long: number;
  readonly wide: number;
  readonly high: number;
  /** How much higher bow and stern are, and how blunt they are (large = blunt). */
  readonly bow: number;
  readonly stern: number;
  readonly sharp: number;
  readonly blunt: number;
  /** Height of the boards inside. */
  readonly deck: number;
}

/** Hulls in the order of SHIPS. */
export const HULLS: readonly Hull[] = [
  { long: 10.6, wide: 4.3, high: 4.2, bow: 3, stern: 1.8, sharp: 2, blunt: 2.8, deck: 1.6 },
  { long: 16.5, wide: 7, high: 6.6, bow: 3.4, stern: 3, sharp: 2.4, blunt: 4.2, deck: 4.2 },
  { long: 21, wide: 5.4, high: 4.8, bow: 5, stern: 4.4, sharp: 1.9, blunt: 2, deck: 2.4 },
  { long: 19.5, wide: 8.2, high: 7.2, bow: 1.6, stern: 2.2, sharp: 3.4, blunt: 5, deck: 5 },
  { long: 8.6, wide: 4.4, high: 1.9, bow: 0.2, stern: 0.2, sharp: 9, blunt: 9, deck: 2 },
  { long: 16.8, wide: 7.7, high: 8.4, bow: 2.8, stern: 3.2, sharp: 3, blunt: 4.6, deck: 5.2 },
  { long: 18.6, wide: 6.4, high: 7, bow: 3.4, stern: 5.2, sharp: 2, blunt: 3.6, deck: 4.4 },
  { long: 21.8, wide: 8.6, high: 9.2, bow: 5.4, stern: 6.6, sharp: 2.6, blunt: 4.8, deck: 6 },
  { long: 23.4, wide: 7.8, high: 9, bow: 3.2, stern: 7.6, sharp: 1.9, blunt: 4, deck: 6 },
  { long: 25.8, wide: 8.6, high: 12, bow: 2.6, stern: 6, sharp: 2.1, blunt: 4.4, deck: 8.4 },
];

export type Fitting = (m: Model, h: Hull, wood: Uint32Array, cloth: Ramp) => void;

/** How a people builds: its wood, the light edge of a board, and its own idea of a hull. */
export interface Yard {
  readonly wood: RampId;
  readonly edge: RampId;
  readonly slim: number;
  readonly rise: number;
  readonly trim: (m: Model, hull: Hull, kind: number, cloth: Ramp) => void;
}

/** Rafts and boats are small things without a deck; warships carry the signs of war. */
const small = (kind: number): boolean => ROLE_OF[kind] === BOAT.fisher;
const fights = (kind: number): boolean => ROLE_OF[kind] === BOAT.warship;

export const halfWidth = (h: Hull, t: number): number => h.wide * (1 - Math.abs(t) ** (t > 0 ? h.sharp : h.blunt)) ** 0.75;
export const topAt = (h: Hull, t: number): number => h.high + (t > 0 ? h.bow : h.stern) * Math.abs(t) ** 3.2;

/** A post at the bow or stern that rises above the gunwale and curls: `out` and `up` in pixels, over `turn` radians. */
function curl(m: Model, h: Hull, end: 1 | -1, size: number, turn: number, colors: Uint32Array, thick = 0.5): void {
  const z0 = topAt(h, end) - 0.5;
  let [u, z, a] = [end * h.long * 0.98, z0, Math.PI * 0.36];
  const steps = Math.ceil(size * 2.4);
  for (let k = 0; k < steps; k++) {
    for (let v = -thick; v <= thick; v += 0.5) m.dot(u, v, z, colors, m.light(end * Math.sin(a), 0, Math.cos(a)), 0.6);
    u += end * Math.cos(a) * 0.45;
    z += Math.sin(a) * 0.45;
    a += turn / steps;
  }
}

const human: Yard = {
  wood: 'timber', edge: 'plank', slim: 1, rise: 1,
  trim(m, h, kind) {
    const wood = ramp('timber').pixels;
    m.line([h.long, 0, topAt(h, 1) - 1], [h.long + 0.8, 0, topAt(h, 1) + 2], wood, 3, 0.5);
    m.line([-h.long, 0, topAt(h, -1) - 1], [-h.long - 0.4, 0, topAt(h, -1) + 1.4], wood, 3, 0.5);
    if (fights(kind)) dragonHead(m, h);
  },
};

/** The beast that looks out for enemies. */
function dragonHead(m: Model, h: Hull): void {
  const { pixels } = ramp('timber');
  const gold = ramp('gold').pixels;
  curl(m, h, 1, 7, 0.9, pixels, 0.7);
  const [u, z] = [h.long + 1.6, topAt(h, 1) + 5.2];
  m.box(u, u + 3, -0.8, 0.8, z, z + 1.8, pixels, 4);
  m.dot(u + 1.2, 0.9, z + 1.4, gold, 4, 2);
  m.dot(u + 1.2, -0.9, z + 1.4, gold, 4, 2);
  m.dot(u - 0.6, 0, z + 2.8, gold, 3, 2);
}

const elf: Yard = {
  wood: 'birchBark', edge: 'livingWood', slim: 0.86, rise: 1.7,
  trim(m, h, kind) {
    const { pixels } = ramp('birchBark');
    curl(m, h, 1, small(kind) ? 4.5 : 8, 2.6, pixels, small(kind) ? 0 : 0.5);
    curl(m, h, -1, small(kind) ? 3 : 6, 2.2, pixels, small(kind) ? 0 : 0.5);
    // A line of silver leaves below the gunwale.
    const leaf = ramp('silverLeaf').pixels;
    for (let t = -0.8; t <= 0.8; t += small(kind) ? 0.32 : 0.2) for (const side of [-1, 1]) m.dot(t * h.long, side * (halfWidth(h, t) * 0.93 + 0.3), topAt(h, t) * 0.62, leaf, 3, 1);
  },
};

const dwarf: Yard = {
  wood: 'plank', edge: 'timber', slim: 1.12, rise: 0.55,
  trim(m, h, kind) {
    const iron = ramp('iron').pixels;
    // Iron bands around the hull, and a plate over the bow.
    for (const t of small(kind) ? [-0.55, 0.45] : [-0.72, -0.3, 0.2, 0.62]) {
      for (let q = 0; q <= 1; q += 0.12) for (const side of [-1, 1]) m.dot(t * h.long, side * (halfWidth(h, t) * (0.66 + 0.34 * q ** 0.7) + 0.2), topAt(h, t) * q, iron, m.light(0, side, 0) + 1, 0.8);
    }
    for (let z = 0; z <= topAt(h, 1) + 0.6; z += 0.4) for (const v of [-0.6, 0, 0.6]) m.dot(h.long * (0.9 + 0.1 * (z / topAt(h, 1))), v, z, iron, z > topAt(h, 1) - 0.6 ? 4 : 3, 1);
    if (fights(kind)) m.line([h.long * 0.9, 0, 0.6], [h.long + 5, 0, 1.6], iron, 3, 1);
  },
};

const orc: Yard = {
  wood: 'bark', edge: 'leather', slim: 1.05, rise: 1.1,
  trim(m, h, kind) {
    const bone = ramp('bone').pixels;
    // Tusks, and stakes along the side of whatever goes to war.
    for (const side of [-1, 1]) {
      for (let k = 0; k <= 8; k++) {
        const a = k / 8;
        m.dot(h.long * 0.86 + a * (small(kind) ? 3.4 : 5.4), side * (1.9 - a * a * 1.1), topAt(h, 0.9) - 0.6 + a * a * (small(kind) ? 3 : 5), bone, a > 0.6 ? 4 : 3, 1.2);
      }
      if (ROLE_OF[kind] < BOAT.warship) continue;
      for (let t = -0.7; t <= 0.75; t += 0.24) m.line([t * h.long, side * halfWidth(h, t), topAt(h, t) - 1], [t * h.long, side * (halfWidth(h, t) + 1.8), topAt(h, t) + 1.8], bone, 3, 0.6);
    }
    if (!fights(kind)) return;
    const u = h.long + 0.6;
    m.box(u - 1.4, u + 1.2, -1.2, 1.2, topAt(h, 1), topAt(h, 1) + 2.4, bone, 4);
    for (const side of [-0.8, 0.8]) m.dot(u + 1.6, side, topAt(h, 1) + 1.4, ramp('skinDark').pixels, 0, 2);
  },
};

/** Yards in the order of RACES. */
export const YARDS: readonly Yard[] = [human, elf, dwarf, orc];

/** The hull a people builds for a kind of boat. */
export function hullOf(kind: number, race: number): Hull {
  const { slim, rise } = YARDS[race];
  const h = HULLS[kind];
  return { ...h, wide: h.wide * slim, bow: h.bow * rise, stern: h.stern * rise };
}

/** How far a hull has been built: ribs, half planked, planked, whole; and what storms and stones have left of it. */
export const BUILT = { ribs: 0, half: 1, planked: 2, whole: 3, worn: 4 } as const;

/** The skeleton of a boat: a keel that rises to both posts, and ribs like those of a stranded whale. */
function layFrame(m: Model, h: Hull, wood: Uint32Array): void {
  const apart = Math.max(3.4, h.long / 4);
  for (let u = -h.long; u <= h.long; u += 0.4) {
    const t = u / h.long;
    const rise = Math.max(0, Math.abs(t) - 0.72) / 0.28;
    for (let z = 0; z <= rise * topAt(h, t); z += 0.4) m.dot(u, 0, z, wood, 3);
    m.dot(u, 0, 0, wood, 3);
  }
  for (let u = -Math.floor((h.long * 0.72) / apart) * apart; u <= h.long * 0.74; u += apart) {
    const t = u / h.long;
    const width = halfWidth(h, t);
    const top = topAt(h, t);
    for (const side of [-1, 1]) {
      for (let v = 0; v <= width * 0.66; v += 0.4) m.dot(u, side * v, 0, wood, 2);
      for (let q = 0; q <= 1; q += 0.3 / top) m.dot(u, side * width * (0.66 + 0.34 * q ** 0.7), q * top, wood, side < 0 ? 4 : 3, 0.2);
    }
  }
}

/** Lays the hull with everything that is fixed to it. */
export function layHull(m: Model, kind: number, race: number, cloth: Ramp, built: number = BUILT.whole): void {
  const yard = YARDS[race];
  const h = hullOf(kind, race);
  const wood = ramp(yard.wood).pixels;
  const edge = ramp(yard.edge).pixels;
  if (built < BUILT.planked) layFrame(m, h, edge);
  if (built === BUILT.ribs) return;
  const planked = built === BUILT.half ? 0.5 : 1;
  const rot = built === BUILT.worn ? 0.34 : race === 3 ? 0.2 : 0.06;
  const fine = 0.42 / h.long;
  for (let t = -1; t <= 1; t += fine) {
    const width = halfWidth(h, t);
    const top = topAt(h, t);
    const slope = (halfWidth(h, Math.min(1, t + fine)) - halfWidth(h, Math.max(-1, t - fine))) / (2 * fine * h.long);
    for (let q = 0; q <= planked; q += 0.34 / top) {
      const span = width * (0.66 + 0.34 * q ** 0.7);
      const u = t * h.long * (0.9 + 0.1 * q);
      // Every other strake lies in the shadow of the one above it.
      const seam = Math.floor(q * top * 0.5) % 2 === 1 ? 1 : 0;
      const worn = hash01(Math.round(u), Math.floor(q * top), 11 + race) < rot ? 1 : 0;
      for (const side of [-1, 1]) {
        // Storms and stones have torn whole planks out of a battered hull.
        if (built === BUILT.worn && q > 0.5 && hash01(Math.floor(u / 2.6 + side * 9), kind, 31) < 0.3) {
          if (q < 0.62) m.dot(u, side * span, q * top, edge, 0);
          continue;
        }
        m.dot(u, side * span, q * top, wood, m.light(-slope, side, -0.12) - seam * (q < 0.9 ? 1 : 0) - worn);
        if (q * top >= h.deck && span > 1) m.dot(u, side * (span - 0.8), q * top, wood, Math.max(1, m.light(slope, -side, 0) - 1), -0.4);
      }
    }
    if (built < BUILT.planked) {
      // The floor is laid first.
      for (let v = -width * 0.6; v <= width * 0.6; v += 0.5) if (Math.abs(t) < 0.86) m.dot(t * h.long, v, 0.6, wood, 2, -0.6);
      continue;
    }
    for (let v = -width * 0.9; v <= width * 0.9; v += 0.5) if (Math.abs(t) < 0.94) m.dot(t * h.long, v, h.deck, edge, Math.floor(v / 1.6 + 40) % 2 === 0 ? 2 : 1, -0.5);
    // The gunwale catches the light. A battered one has gaps.
    const jag = race === 3 && Math.floor(t * h.long * 0.5 + 60) % 3 === 0 ? 0.9 : 0;
    for (const side of [-1, 1]) {
      if (built === BUILT.worn && hash01(Math.floor((t * h.long) / 2.6 + side * 9), kind, 31) < 0.3) continue;
      m.dot(t * h.long, side * width, top + jag, edge, side > 0 ? 4 : 3, 0.3);
      if (!small(kind)) m.dot(t * h.long, side * (width - 0.7), top + jag, edge, 3, 0.2);
    }
  }
  if (built < BUILT.whole) return;
  if (small(kind)) for (const t of [-0.52, 0.02, 0.5]) for (let v = -halfWidth(h, t) + 0.8; v <= halfWidth(h, t) - 0.8; v += 0.5) for (const du of [0, 0.7]) m.dot(t * h.long + du, v, h.high - 1.2, edge, 4 - (du > 0 ? 1 : 0));
  (FITTINGS[kind] ?? TALL[kind - FITTINGS.length])(m, h, edge, cloth);
  if (kind !== SHIP.raft) yard.trim(m, h, kind, cloth);
}

/** What each kind carries besides its sail. */
const FITTINGS: readonly Fitting[] = [
  // A steering oar over the stern.
  (m, h, wood) => m.line([-h.long * 0.8, 1.2, h.high + 1.4], [-h.long - 2.4, 2.6, 0], wood, 2, 0.4),
  // A castle for the helmsman, a hatch, and goods in the open hold.
  (m, h, wood, cloth) => {
    const back = -h.long * 0.92;
    m.box(back, -h.long * 0.52, -h.wide * 0.68, h.wide * 0.68, h.high, h.high + 4.4, wood, 3);
    for (const side of [-1, 1]) for (let u = back; u <= -h.long * 0.52; u += 2) m.line([u, side * h.wide * 0.68, h.high + 4.4], [u, side * h.wide * 0.68, h.high + 6], wood, 4, 0.5);
    for (let u = back; u <= -h.long * 0.5; u += 0.5) for (const side of [-1, 1]) m.dot(u, side * h.wide * 0.68, h.high + 6, wood, 4, 0.7);
    m.box(h.long * 0.28, h.long * 0.56, -2.6, 2.6, h.deck, h.deck + 1.6, ramp('timber').pixels, 2);
    for (const [u, v, id] of [[-3.4, -2.6, 'thatch'], [-3.4, 1.8, 'linen'], [2.2, 2.4, 'thatch'], [-0.4, 3.2, 'linen']] as const) m.box(u - 1.2, u + 1.2, v - 1.1, v + 1.1, h.deck, h.deck + 3, ramp(id).pixels, 4);
    for (let u = -h.long * 0.45; u < h.long * 0.8; u += 0.5) for (const side of [-1, 1]) m.dot(u, side * (halfWidth(h, u / h.long) + 0.3), h.high * 0.72, cloth.pixels, m.light(0, side, 0), 0.5);
  },
  // Shields along both sides, in the colors of the kingdom.
  (m, h, wood, cloth) => {
    const steel = ramp('steel').pixels;
    for (let n = 0, u = -h.long * 0.68; u <= h.long * 0.66; u += 3.9, n++) {
      const t = u / h.long;
      for (const side of [-1, 1]) {
        const colors = n % 2 === 0 ? cloth.pixels : wood;
        for (let du = -1.7; du <= 1.7; du += 0.5) {
          for (let dz = -1.7; dz <= 1.7; dz += 0.5) {
            const r = du * du + dz * dz;
            if (r > 3) continue;
            m.dot(u + du, side * (halfWidth(h, t) + 0.7), topAt(h, t) - 0.2 + dz, r < 0.4 ? steel : colors, r < 0.4 ? 4 : dz > 0.4 ? 4 : dz < -0.9 ? 2 : 3, 1);
          }
        }
      }
    }
    m.box(-h.long * 0.8, -h.long * 0.62, -2, 2, h.deck, h.high + 1, wood, 3);
  },
  // High rails, benches, and a ramp drawn up at the bow.
  (m, h, wood, cloth) => {
    for (let u = -h.long * 0.8; u <= h.long * 0.78; u += 3.2) for (const side of [-1, 1]) m.line([u, side * halfWidth(h, u / h.long), h.high], [u, side * halfWidth(h, u / h.long), h.high + 2.4], wood, 3, 0.4);
    for (let u = -h.long * 0.82; u <= h.long * 0.8; u += 0.5) for (const side of [-1, 1]) m.dot(u, side * halfWidth(h, u / h.long), h.high + 2.4, wood, 4, 0.5);
    for (let v = -4; v <= 4; v += 0.5) for (let z = 0; z <= 6; z += 0.5) m.dot(h.long * 0.88 + z * 0.35, v, h.high - 0.5 + z, wood, Math.floor(v + 40) % 2 === 0 ? 3 : 2, 0.6);
    for (let u = -h.long * 0.7; u < h.long * 0.7; u += 0.5) for (const side of [-1, 1]) m.dot(u, side * (halfWidth(h, u / h.long) + 0.3), h.high * 0.66, cloth.pixels, m.light(0, side, 0), 0.5);
    m.box(-h.long * 0.94, -h.long * 0.7, -h.wide * 0.6, h.wide * 0.6, h.high, h.high + 2.6, wood, 3);
  },
];

/** Fish on the planks (0), or a heap up to the benches (1). */
export function layCatch(m: Model, race: number, heap: number): void {
  const h = hullOf(0, race);
  const [fish, dark] = [ramp('scaleBlue').pixels, ramp('foam').pixels];
  const [spread, high] = heap === 0 ? [0.28, -1.4] : [0.42, 0];
  for (let t = -spread; t <= spread; t += 0.035) {
    for (let v = -halfWidth(h, t) + 1 - high * 0.4; v <= halfWidth(h, t) - 1 + high * 0.4; v += 0.5) {
      const roll = hash01(Math.round(t * h.long), Math.round(v), 23);
      m.dot(t * h.long, v, h.high - 0.9 + high + (1 - Math.abs(t) * 2) * 1.1, roll < 0.24 ? dark : fish, roll < 0.24 ? 4 : roll < 0.6 ? 4 : 3, 0.5);
    }
  }
}
