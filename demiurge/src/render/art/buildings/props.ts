import type { RampId } from '../../../engine/config';
import type { Ramp } from '../../Palette';
import type { Mason } from './Mason';

/** Small things that tell what a building is for. x, y = lower left corner. */

export function logPile(m: Mason, x: number, y: number, rows = 2): void {
  for (let r = 0; r < rows; r++) {
    for (let k = 0; k < rows + 1 - r; k++) {
      const px = x + k * 3 + r * 1.5;
      m.rect(px, y + r * 2, 3, 2, 'bark', 2);
      m.dot(px, y + r * 2 + 1, 'bark', 3);
      m.dot(px + 1, y + r * 2, 'plank', 4);
      m.dot(px + 1, y + r * 2 + 1, 'plank', 3);
    }
  }
}

export function crate(m: Mason, x: number, y: number): void {
  m.rect(x, y, 4, 4, 'plank', 2);
  m.rect(x, y + 3, 4, 1, 'plank', 4);
  m.dot(x + 1, y + 1, 'plank', 1);
  m.dot(x + 2, y + 2, 'plank', 1);
  m.dot(x, y + 1, 'plank', 3);
}

export function barrel(m: Mason, x: number, y: number): void {
  m.rect(x, y, 3, 4, 'timber', 2);
  m.rect(x, y + 1, 3, 1, 'iron', 2);
  m.rect(x, y + 3, 3, 1, 'timber', 4);
  m.dot(x, y + 2, 'timber', 3);
}

export function sack(m: Mason, x: number, y: number): void {
  m.rect(x, y, 3, 2, 'linen', 3);
  m.dot(x + 1, y + 2, 'linen', 2);
  m.dot(x + 2, y, 'linen', 1);
}

export function hay(m: Mason, x: number, y: number): void {
  m.rect(x, y, 5, 3, 'thatch', 2);
  m.rect(x, y + 2, 5, 1, 'thatch', 4);
  m.dot(x + 1, y + 1, 'thatch', 3);
  m.dot(x + 3, y, 'thatch', 1);
  m.dot(x + 4, y + 1, 'thatch', 1);
}

export function stones(m: Mason, x: number, y: number, id: RampId = 'masonry', high = 2): void {
  for (let r = 0; r < high; r++) {
    for (let k = 0; k < high + 1 - r; k++) {
      m.rect(x + k * 3 + r * 1.5, y + r * 2, 3, 2, id, 2);
      m.dot(x + k * 3 + r * 1.5, y + r * 2 + 1, id, 4);
      m.dot(x + k * 3 + r * 1.5 + 1, y + r * 2 + 1, id, 3);
      m.dot(x + k * 3 + r * 1.5 + 2, y + r * 2, id, 1);
    }
  }
}

export function anvil(m: Mason, x: number, y: number): void {
  m.rect(x + 1, y, 3, 2, 'timber', 1);
  m.rect(x, y + 2, 5, 2, 'iron', 2);
  m.rect(x, y + 3, 5, 1, 'iron', 4);
  m.dot(x + 4, y + 2, 'iron', 1);
}

/** An open hearth with embers. */
export function forge(m: Mason, x: number, y: number): void {
  m.rect(x, y, 6, 5, 'masonry', 1);
  m.rect(x, y + 4, 6, 1, 'masonry', 3);
  m.rect(x + 1, y + 1, 4, 2, 'glow', 2);
  m.dot(x + 2, y + 1, 'glow', 4);
  m.dot(x + 3, y + 2, 'ember', 3);
  m.dot(x + 1, y + 3, 'ember', 2);
  m.shines('forge', x + 1, y + 1, 4, 2);
}

/** Striped cloth over a stall, with goods on the table. */
export function stall(m: Mason, x: number, y: number, w: number, cloth: Ramp, goods: readonly RampId[], pale: Ramp): void {
  m.rect(x, y, 1, 7, 'timber', 3);
  m.rect(x + w - 1, y, 1, 7, 'timber', 2);
  m.rect(x + 1, y, w - 2, 2, 'plank', 1);
  m.rect(x, y + 2, w, 1, 'plank', 4);
  for (let k = 0; k < w - 2; k++) m.dot(x + 1 + k, y + 3, goods[(k >> 1) % goods.length], k % 2 === 0 ? 4 : 2);
  for (let dx = -1; dx <= w; dx++) {
    const strip = ((dx + 1) >> 1) % 2 === 0 ? cloth : pale;
    for (let dy = 0; dy < 4; dy++) m.put(x + dx, y + 6 + dy, strip, dy === 3 ? 4 : dy === 0 ? 1 : dx > w * 0.7 ? 2 : 3);
    if (dx % 2 === 0) m.put(x + dx, y + 5, strip, 1);
  }
}

export function fence(m: Mason, x: number, y: number, w: number, id: RampId): void {
  for (let dx = 0; dx < w; dx++) m.dot(x + dx, y + 1, id, 2);
  for (let dx = 0; dx < w; dx += 3) {
    m.dot(x + dx, y, id, 2);
    m.dot(x + dx, y + 2, id, 4);
  }
}

/** A lantern under a beam or an awning. */
export function lantern(m: Mason, x: number, y: number): void {
  m.dot(x, y + 1, 'iron', 1);
  m.dot(x, y, 'gold', 3);
  m.shines('lamp', x, y);
}

/** Sharpened stakes. */
export function stakes(m: Mason, x: number, y: number, w: number, h: number): void {
  for (let dx = 0; dx < w; dx++) {
    const high = h - (dx % 2);
    for (let dy = 0; dy < high; dy++) m.dot(x + dx, y + dy, 'timber', dx % 2 === 0 ? 3 : 1);
    if (dx % 2 === 0) m.dot(x + dx, y + high, 'bone', 3);
  }
}

/** A long cloth in the color of the kingdom, hanging on a wall or a pole. */
export function banner(m: Mason, x: number, y: number, w: number, h: number, cloth: Ramp): void {
  for (let dy = 0; dy < h; dy++) {
    for (let dx = 0; dx < w; dx++) {
      if (dy === 0 && w > 2 && dx !== 0 && dx !== w - 1) continue;
      m.put(x + dx, y + dy, cloth, dy === h - 1 ? 4 : dx === 0 ? 3 : dx === w - 1 ? 1 : 2);
    }
  }
}

/** The bare pole; the cloth that flies from it is animated on the map. */
export function pole(m: Mason, x: number, y: number, h: number, id: RampId = 'timber'): void {
  for (let dy = 0; dy < h; dy++) m.dot(x, y + dy, id, dy === h - 1 ? 4 : 3);
}

export function skull(m: Mason, x: number, y: number): void {
  m.rect(x, y + 1, 4, 3, 'bone', 3);
  m.rect(x + 1, y, 2, 1, 'bone', 2);
  m.dot(x + 1, y + 2, 'night', 0);
  m.dot(x + 3, y + 2, 'night', 0);
  m.dot(x - 1, y + 3, 'bone', 4);
  m.dot(x + 4, y + 3, 'bone', 2);
  m.dot(x - 1, y + 4, 'bone', 4);
  m.dot(x + 4, y + 4, 'bone', 3);
}

/** Spears and a shield on a rack. */
export function weapons(m: Mason, x: number, y: number, cloth: Ramp): void {
  for (const dx of [0, 6]) {
    for (let dy = 0; dy < 7; dy++) m.dot(x + dx, y + dy, 'timber', 3);
    m.dot(x + dx, y + 7, 'iron', 4);
    m.dot(x + dx, y + 8, 'iron', 3);
  }
  for (let dx = 1; dx < 6; dx++) m.dot(x + dx, y + 1, 'timber', 1);
  for (let dy = 0; dy < 4; dy++) for (let dx = 0; dx < 4; dx++) {
    if ((dy === 0 || dy === 3) && (dx === 0 || dx === 3)) continue;
    m.put(x + 1.5 + dx, y + 2 + dy, cloth, dx + (3 - dy) < 3 ? 4 : 2);
  }
  m.dot(x + 3, y + 4, 'iron', 4);
}

/** A straw figure to practice on. */
export function target(m: Mason, x: number, y: number): void {
  m.rect(x + 1, y, 1, 3, 'timber', 2);
  m.rect(x, y + 3, 4, 4, 'thatch', 3);
  m.rect(x + 1, y + 4, 2, 2, 'danger', 2);
}
