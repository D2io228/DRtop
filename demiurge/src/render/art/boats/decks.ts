import { SHIP_DEFS, SHIP } from '../../../engine/config';
import { ramp } from '../../Palette';
import type { Model } from '../shipwright';
import { halfWidth, topAt, type Fitting, type Hull } from './hulls';

/** A house on the deck from `from` to `to` (shares of the hull), so many pixels high, with a rail around its roof. */
function castle(m: Model, h: Hull, wood: Uint32Array, from: number, to: number, high: number, wide: number): void {
  const base = topAt(h, (from + to) / 2) - 1;
  const [u0, u1, v] = [from * h.long, to * h.long, h.wide * wide];
  m.box(u0, u1, -v, v, base, base + high, wood, 3);
  for (let u = u0; u <= u1; u += 0.5) {
    for (const side of [-1, 1]) {
      if (Math.floor(u * 0.5 + 60) % 2 === 0) m.dot(u, side * v, base + high + 1, wood, 3, 0.6);
      m.dot(u, side * v, base + high + 1.9, wood, 4, 0.7);
    }
  }
}

/** A band of color along both sides. */
function band(m: Model, h: Hull, colors: Uint32Array, at: number, shade = 3): void {
  for (let t = -0.96; t <= 0.9; t += 0.45 / h.long) for (const side of [-1, 1]) m.dot(t * h.long, side * (halfWidth(h, t) + 0.35), topAt(h, t) * at, colors, shade, 0.7);
}

/** Lit windows across the stern, and a lantern above them. */
function gallery(m: Model, h: Hull, rows: number): void {
  const [gold, dark] = [ramp('gold').pixels, ramp('timber').pixels];
  const u = -h.long * 0.99;
  for (let row = 0; row < rows; row++) {
    const z = topAt(h, -1) - 2 - row * 3;
    for (let v = -h.wide * 0.5; v <= h.wide * 0.5; v += 0.5) for (let dz = 0; dz < 1.6; dz += 0.5) m.dot(u - 0.7, v, z + dz, Math.floor(v * 0.6 + 40) % 2 === 0 ? gold : dark, dz < 0.6 ? 3 : 4, 1);
  }
  m.box(u - 1, u + 0.2, -0.7, 0.7, topAt(h, -1) + 5.4, topAt(h, -1) + 7.4, gold, 4);
}

/** Open ports with the mouth of a gun in each. */
function ports(m: Model, h: Hull, count: number, rows: number): void {
  const [dark, iron] = [ramp('basalt').pixels, ramp('iron').pixels];
  const each = Math.ceil(count / rows);
  for (let row = 0; row < rows; row++) {
    const z = h.high * (rows === 1 ? 0.52 : 0.34 + row * 0.32);
    for (let n = 0; n < each; n++) {
      const u = h.long * (-0.62 + (1.2 * (n + 0.5)) / each);
      for (const side of [-1, 1]) {
        const v = side * (halfWidth(h, u / h.long) * (0.86 + 0.1 * (z / h.high)) + 0.7);
        for (let du = -0.9; du <= 0.9; du += 0.5) for (let dz = -0.8; dz <= 0.8; dz += 0.5) m.dot(u + du, v, z + dz, dark, 1, 0.9);
        m.line([u, v, z], [u, v + side * 1.6, z], iron, 3, 1.2);
      }
    }
  }
}

/** A spar over the bow. */
const sprit = (m: Model, h: Hull, wood: Uint32Array, far: number): void => m.line([h.long * 0.86, 0, topAt(h, 0.9)], [h.long + far, 0, topAt(h, 1) + far * 0.55], wood, 3, 0.5);

function cargo(m: Model, h: Hull): void {
  for (const [u, v, id] of [[-0.16, -0.36, 'thatch'], [0.2, 0.3, 'linen'], [0.02, 0.34, 'thatch'], [0.3, -0.3, 'soil']] as const) m.box(u * h.long - 1.3, u * h.long + 1.3, v * h.wide - 1.2, v * h.wide + 1.2, h.deck, h.deck + 2, ramp(id).pixels, 3);
}

/** Decks of the models that follow the first four, in the order of SHIPS. */
export const TALL: readonly Fitting[] = [
  // Logs side by side, tied together, and an oar to steer with.
  (m, h, wood) => {
    const [bark, rope] = [ramp('bark').pixels, ramp('thatch').pixels];
    for (let v = -h.wide + 0.6; v <= h.wide - 0.6; v += 0.4) {
      const log = Math.floor((v + h.wide) / 1.7);
      const [from, to] = [-h.long + (log % 3) * 0.8, h.long - ((log * 2) % 3) * 0.9];
      const round = Math.abs(((v + h.wide) % 1.7) - 0.85);
      for (let u = from; u <= to; u += 0.4) m.dot(u, v, h.high + 0.9 - round * 0.9, Math.abs(Math.abs(u) - h.long * 0.6) < 0.5 ? rope : u > to - 0.6 ? wood : bark, round < 0.4 ? 4 : 2, 0.3);
    }
    m.line([-h.long * 0.7, 1, h.high + 3], [-h.long - 2.4, 2.4, 0], wood, 2, 0.4);
  },
  // A tub with a fighting top at either end, and room for everything between them.
  (m, h, wood, cloth) => {
    castle(m, h, wood, -0.96, -0.5, 4.6, 0.7);
    castle(m, h, wood, 0.62, 0.9, 3.2, 0.5);
    band(m, h, cloth.pixels, 0.72);
    cargo(m, h);
  },
  // Slim, with a high stern.
  (m, h, wood, cloth) => {
    castle(m, h, wood, -0.97, -0.42, 3.8, 0.66);
    band(m, h, cloth.pixels, 0.8);
    sprit(m, h, wood, 4);
    cargo(m, h);
  },
  // Towers of wood fore and aft, and a deck full of people.
  (m, h, wood, cloth) => {
    castle(m, h, wood, -0.98, -0.4, 5.4, 0.74);
    castle(m, h, wood, -0.98, -0.68, 9, 0.62);
    castle(m, h, wood, 0.56, 0.95, 4.6, 0.56);
    band(m, h, cloth.pixels, 0.62);
    band(m, h, wood, 0.86, 4);
    sprit(m, h, wood, 5);
  },
  (m, h, wood, cloth) => {
    castle(m, h, wood, -0.98, -0.44, 4.2, 0.72);
    castle(m, h, wood, 0.6, 0.84, 2.6, 0.5);
    band(m, h, cloth.pixels, 0.82);
    band(m, h, ramp('gold').pixels, 0.94, 4);
    ports(m, h, SHIP_DEFS[SHIP.galleon].guns ?? 0, 1);
    gallery(m, h, 1);
    sprit(m, h, wood, 6);
  },
  (m, h, wood, cloth) => {
    castle(m, h, wood, -0.98, -0.5, 3.4, 0.74);
    band(m, h, cloth.pixels, 0.5);
    band(m, h, cloth.pixels, 0.86);
    band(m, h, ramp('gold').pixels, 0.97, 4);
    ports(m, h, SHIP_DEFS[SHIP.shipOfLine].guns ?? 0, 2);
    gallery(m, h, 2);
    sprit(m, h, wood, 7);
  },
];
