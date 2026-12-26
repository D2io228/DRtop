import type { RampId } from '../../../engine/config';
import { hash01 } from '../../../engine/Rng';
import { ramp, type Ramp } from '../../Palette';
import type { Mason } from './Mason';
import { ashlar, blocks, boards, grain, hides, leaves, plastered, shingles, straw, tiles } from './textures';

/** Everything a plan needs to know while it draws. */
export interface Site {
  readonly m: Mason;
  /** 0 human, 1 elf, 2 dwarf, 3 orc. */
  readonly race: number;
  /** 0 simple, 1 skilled, 2 grand. */
  readonly look: number;
  /** Color of the kingdom, or undyed cloth. */
  readonly cloth: Ramp;
  /** Changes details from one building to the next. */
  readonly seed: number;
  /** Where smoke leaves the roof, in art pixels. Set by whoever draws the chimney. */
  smoke: readonly [number, number] | null;
  /** Top of the flagpole; the flag itself moves in the wind. */
  flag: readonly [number, number] | null;
}

/** How a people builds: the shell of a house of any size, and the parts that go on it. */
export interface Style {
  shell(c: Site, x: number, w: number, wall: number, roof: number): void;
  door(c: Site, x: number, w: number, h: number): void;
  window(c: Site, x: number, y: number): void;
  chimney(c: Site, x: number, y: number): void;
  /** Material of fences, frames and props. */
  wood: RampId;
}

/** Posts and a rail over plaster. */
function beams(m: Mason, x: number, w: number, h: number): void {
  for (let dx = 0; dx < w; dx++) m.dot(x + dx, h - 2, 'timber', 2);
  for (let k = 0; k <= 3; k++) {
    const px = x + Math.round((k * (w - 1)) / 3);
    for (let y = 0; y < h - 1; y++) m.dot(px, y, 'timber', k === 0 ? 3 : 2);
  }
}

const human: Style = {
  wood: 'timber',
  shell({ m, look }, x, w, wall, roof) {
    if (look === 0) {
      m.wall(x, 0, w, wall, 'timber', boards);
      m.roof(x - 1, wall - 1, w + 2, roof, 2, ramp('thatch'), straw);
    } else if (look === 1) {
      m.wall(x, 0, w, wall, 'plaster', plastered);
      beams(m, x, w, wall);
      m.roof(x - 1, wall - 1, w + 2, roof, 2, ramp('timber'), shingles);
    } else {
      m.wall(x, 0, w, wall, 'masonry', blocks);
      m.roof(x - 1, wall - 1, w + 2, roof, 2, ramp('roofRed'), tiles);
    }
  },
  door({ m, look }, x, w, h) {
    m.door(x, 0, w, h, look === 2 ? 'masonry' : 'timber', look === 2);
  },
  window({ m, look }, x, y) {
    m.window(x, y);
    if (look > 0) m.dot(x + 2, y, 'timber', 2);
  },
  chimney(c, x, y) {
    if (c.look === 0) {
      c.m.rect(x, y, 2, 1, 'night', 1);
      c.smoke = [x + 1, y + 1];
      return;
    }
    const id = c.look === 1 ? 'masonry' : 'roofRed';
    c.m.wall(x, y - 3, 3, 6, id, blocks);
    c.m.rect(x, y + 2, 3, 1, id, 1);
    c.smoke = [x + 1.5, y + 4];
  },
};

const elf: Style = {
  wood: 'livingWood',
  shell({ m, look, seed }, x, w, wall, roof) {
    const tall = wall + 1;
    const pale = look === 2;
    m.wall(x + 1, 0, w - 2, tall, pale ? 'birchBark' : 'livingWood', grain);
    // Roots spread at the foot.
    for (const [dx, step] of [[0, 2], [w - 1, 1]] as const) {
      m.dot(x + dx, 0, pale ? 'birchBark' : 'livingWood', step);
      m.dot(x + dx, 1, pale ? 'birchBark' : 'livingWood', step);
    }
    if (look === 0) {
      const mid = x + w / 2 - 0.5;
      const r = Math.min(w * 0.36, roof * 0.62);
      m.balls([mid - w * 0.27, tall + r * 0.45, r * 0.82, mid + w * 0.27, tall + r * 0.4, r * 0.8, mid, tall + r * 0.95, r], 'leafRoof', 0.9, wall - 1);
      sprinkle(m, x, wall, w, roof, 'blossom', seed, 5);
    } else if (look === 1) {
      m.spire(x - 1, wall - 1, w + 2, roof + 2, 1.6, ramp('leafRoof'), leaves, 1.35);
      m.balls([x + 1, wall, 2.4, x + w - 2, wall, 2.3], 'oakLeaf', 0.8, wall - 2);
      sprinkle(m, x, wall, w, roof * 0.6, 'blossom', seed, 4);
    } else {
      m.spire(x - 1, wall - 1, w + 2, roof + 4, 1.2, ramp('silverLeaf'), leaves, 1.6);
      for (let dx = 0; dx < w; dx++) m.dot(x + dx, wall - 1, 'gold', dx % 3 === 0 ? 4 : 2);
      m.dot(x + w / 2 - 0.5, wall + roof + 3, 'gold', 4);
    }
  },
  door({ m, look }, x, w, h) {
    m.door(x, 0, w, h, look === 2 ? 'gold' : 'livingWood', true, true);
  },
  window({ m, look }, x, y) {
    m.window(x, y, look === 2 ? 1 : 2, 2, true);
  },
  chimney(c, x, y) {
    c.smoke = [x + 1, y + 1];
  },
};

const dwarf: Style = {
  wood: 'plank',
  shell({ m, look, seed }, x, w, wall, roof) {
    const id = look === 0 ? 'masonry' : 'rock';
    // Walls lean inward: wider at the foot.
    m.wall(x - 1, 0, w + 2, 2, id, ashlar);
    m.wall(x, 1, w, wall - 1, id, look === 0 ? blocks : ashlar);
    if (look === 0) {
      const mid = x + w / 2 - 0.5;
      m.balls([mid - w * 0.24, wall, w * 0.3, mid + w * 0.24, wall, w * 0.3, mid, wall + roof * 0.25, w * 0.36], 'grassland', 0.5, wall - 1);
      sprinkle(m, x, wall, w, roof * 0.6, 'gold', seed, 3);
      return;
    }
    const steps = 3;
    const rise = Math.max(3, Math.round(roof / steps));
    for (let s = 0; s < steps; s++) {
      const cut = Math.round((s * w) / 7) - 1;
      const at = wall - 1 + s * rise;
      m.wall(x + cut, at, w - cut * 2, rise, 'slate', ashlar);
      for (let dx = 0; dx < w - cut * 2; dx++) m.dot(x + cut + dx, at + rise - 1, look === 2 && s < 2 ? 'gold' : 'slate', look === 2 && s < 2 ? (dx % 4 === 0 ? 4 : 2) : 4);
      m.level(x + cut, at + rise - 2, w - cut * 2, 2);
    }
  },
  door({ m, look }, x, w, h) {
    m.rect(x - 2, 0, w + 4, h + 2, look === 0 ? 'masonry' : 'peaks', 2);
    for (let dx = -2; dx < w + 2; dx++) m.dot(x + dx, h + 1, look === 2 ? 'gold' : 'peaks', 4);
    for (let y = 0; y <= h; y++) m.dot(x - 2, y, 'peaks', 3);
    m.door(x, 0, w, h, 'rock');
  },
  window({ m }, x, y) {
    m.window(x, y, 1, 2, true);
  },
  chimney(c, x, y) {
    c.m.wall(x, y - 4, 4, 7, 'rock', ashlar);
    c.m.rect(x, y + 2, 4, 1, c.look === 2 ? 'gold' : 'peaks', 3);
    c.smoke = [x + 2, y + 4];
  },
};

const orc: Style = {
  wood: 'timber',
  shell({ m, look, cloth }, x, w, wall, roof) {
    const tall = wall + roof;
    const skin = ramp(look === 2 ? 'hideRed' : 'hide');
    // Poles cross above the smoke hole.
    const mid = x + w / 2;
    for (let k = 0; k < 4; k++) {
      m.dot(mid - 2 - k * 0.6 + 0.5, tall - 1 + k, 'timber', 3);
      m.dot(mid + 1 + k * 0.6, tall - 1 + k, 'timber', 2);
    }
    m.spire(x - 1, 0, w + 2, tall, 2, skin, hides, look === 0 ? 1 : 0.62);
    if (look === 0) return;
    // A painted band in the color of the clan, ribs and spikes.
    for (let dx = 0; dx < w; dx++) {
      for (let dy = 0; dy < 2; dy++) if (m.has(x + dx, wall + dy)) m.put(x + dx, wall + dy, cloth, dx < w / 2 ? 3 : 2);
    }
    for (const side of [-1, 1]) {
      for (let k = 0; k < 4; k++) {
        const px = side < 0 ? x - 1 - (k >> 1) : x + w + (k >> 1);
        m.dot(px, k + 1, look === 2 ? 'iron' : 'bone', side < 0 ? 4 : 2);
      }
    }
  },
  door({ m, look }, x, w, h) {
    for (let y = 0; y <= h; y++) {
      const cut = Math.floor((y / (h + 1)) * (w / 2));
      for (let dx = cut; dx < w - cut; dx++) m.dot(x + dx, y, 'night', y > h - 2 ? 0 : 1);
      m.dot(x + cut - 1, y, look === 2 ? 'hideRed' : 'hide', 4);
    }
    m.dot(x - 1, 0, 'hide', 4);
    // Only what is still open: the flap covers the rest.
    m.shines('door', x + (w >> 2), 0, Math.ceil(w / 2), h);
  },
  window() {
    // Tents have none.
  },
  chimney(c, x, y) {
    c.smoke = [x + 1, y + 2];
  },
};

/** Dots of another color on what is already there. */
export function sprinkle(m: Mason, x: number, y: number, w: number, h: number, id: RampId, seed: number, count: number): void {
  for (let k = 0; k < count * 3 && count > 0; k++) {
    const px = x + Math.floor(hash01(k, 1, seed + 71) * w);
    const py = y + Math.floor(hash01(k, 2, seed + 71) * h);
    if (!m.has(px, py) || !m.has(px, py + 1)) continue;
    m.dot(px, py, id, 3);
    count--;
  }
}

export const STYLES: readonly Style[] = [human, elf, dwarf, orc];
