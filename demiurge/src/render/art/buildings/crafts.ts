import type { BuildingKey, RampId } from '../../../engine/config';
import { ramp } from '../../Palette';
import type { Mason } from './Mason';
import { banner, barrel, crate, fence, hay, lantern, logPile, pole, sack, skull } from './props';
import { STYLES, type Site } from './styles';
import { ashlar, blocks, boards, plain, tiles } from './textures';

const ELF = 1;
const DWARF = 2;
const ORC = 3;

/** A grindstone lying on its bed, with the beam that turns it. */
function quern(m: Mason, x: number, y: number): void {
  m.rect(x, y, 7, 2, 'rock', 1);
  m.rect(x + 1, y + 2, 5, 2, 'rock', 3);
  m.rect(x + 1, y + 3, 5, 1, 'rock', 4);
  m.dot(x + 3, y + 3, 'night', 1);
  for (let k = 0; k < 5; k++) m.dot(x + 3 + k, y + 4 + (k >> 1), 'timber', 3);
}

/** Four sails on a cross. */
function sails(m: Mason, cx: number, cy: number, r: number, cloth: RampId): void {
  for (const [dx, dy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]] as const) {
    for (let k = 1; k <= r; k++) {
      m.dot(cx + dx * k, cy + dy * k, 'timber', 3);
      if (k < 2) continue;
      m.dot(cx + dx * k - dx, cy + dy * k, cloth, dy > 0 ? 4 : 3);
      if (k % 2 === 0) m.dot(cx + dx * k - dx * 2, cy + dy * k, cloth, 2);
    }
  }
  m.rect(cx, cy, 1, 1, 'iron', 4);
}

/** A round pot with a dark mouth. */
function pot(m: Mason, x: number, y: number, id: RampId = 'roofRed'): void {
  m.rect(x, y, 3, 2, id, 2);
  m.dot(x, y + 1, id, 4);
  m.rect(x, y + 2, 3, 1, id, 1);
}

/** A domed oven of clay or stone with a glowing mouth. */
function oven(m: Mason, x: number, y: number, r: number, id: RampId): void {
  m.balls([x + r, y + r * 0.7, r], id, 0.2, y);
  m.rect(x + r - 1.5, y, 4, 3, 'night', 0);
  m.rect(x + r - 0.5, y, 2, 2, 'glow', 2);
  m.dot(x + r, y, 'glow', 4);
  m.shines('forge', x + r - 1, y, 3, 2);
}

/** Something stretched in a frame to dry. */
function rack(m: Mason, x: number, y: number, id: RampId): void {
  pole(m, x, y, 7);
  pole(m, x + 5, y, 7);
  m.rect(x, y + 6, 6, 1, 'timber', 4);
  m.rect(x + 1, y + 1, 4, 5, id, 3);
  m.dot(x + 1, y + 1, id, 1);
  m.dot(x + 4, y + 5, id, 4);
  m.dot(x + 4, y + 1, id, 2);
}

function sheep(m: Mason, x: number, y: number, dark = false): void {
  const id: RampId = dark ? 'woolBlack' : 'woolCream';
  m.rect(x, y + 1, 4, 3, id, 3);
  m.rect(x, y + 3, 4, 1, id, 4);
  m.dot(x - 1, y + 2, dark ? 'woolCream' : 'woolBlack', 1);
  m.dot(x, y, 'night', 1);
  m.dot(x + 3, y, 'night', 1);
}

type CraftKey = Extract<BuildingKey, 'mill' | 'bakery' | 'sawmill' | 'pasture' | 'weaver' | 'pottery' | 'vineyard' | 'tannery' | 'bank'>;

/** Workshops: the house in the style of its people, and before it what is made there. */
export const crafts: Record<CraftKey, (c: Site, variant: number) => void> = {
  mill(c) {
    const { m, race, look } = c;
    const s = STYLES[race];
    if (look === 0 || race === ORC) {
      // A hut and a stone somebody turns by hand.
      s.shell(c, 0, 9, 5, race === DWARF ? 6 : 8);
      s.door(c, 2, 3, 4);
      quern(m, 9, 0);
      sack(m, -2, 0);
      return;
    }
    const id: RampId = look === 2 || race === DWARF ? 'masonry' : race === ELF ? 'livingWood' : 'plaster';
    for (let y = 0; y < 14; y++) {
      const inset = Math.floor(y / 5);
      m.wall(3 + inset, y, 10 - inset * 2, 1, id, look === 2 || race === DWARF ? blocks : plain);
    }
    m.spire(4, 14, 8, 5, 2, ramp(race === ELF ? 'leafRoof' : race === DWARF ? 'slate' : 'roofRed'), tiles, 0.9);
    m.door(6, 0, 4, 5, 'timber', look === 2);
    m.window(7, 8, 2, 2);
    sails(m, 8, 13, 7, race === ELF ? 'silverLeaf' : 'linen');
    sack(m, 13, 0);
    sack(m, 14, 2);
  },

  bakery(c) {
    const { m, race } = c;
    const s = STYLES[race];
    s.shell(c, 0, 10, 5, race === DWARF ? 6 : 8);
    s.door(c, 2, 3, 4);
    oven(m, 9, 0, 3.4, race === ORC ? 'hideRed' : race === DWARF ? 'masonry' : 'roofRed');
    m.rect(12, 5, 2, 5, 'masonry', 2);
    m.rect(12, 9, 2, 1, 'masonry', 4);
    c.smoke = [13, 11];
    // Loaves on a board under the window.
    m.rect(5, 1, 4, 1, 'plank', 4);
    for (let k = 0; k < 4; k += 2) m.rect(5 + k, 2, 2, 1, 'thatch', 3);
  },

  sawmill(c) {
    const { m, race } = c;
    const id = STYLES[race].wood;
    // An open shed over the saw pit.
    m.rect(1, 0, 13, 6, 'night', 1);
    for (const x of [1, 7, 13]) m.rect(x, 0, 1, 6, id, 3);
    m.roof(0, 5, 15, 6, 2, ramp(race === DWARF ? 'slate' : race === ELF ? 'leafRoof' : race === ORC ? 'hide' : 'timber'), race === ORC ? plain : boards);
    m.rect(2, 2, 11, 1, 'bark', 3);
    for (let k = 0; k < 5; k++) m.dot(8, 1 + k, 'iron', k % 2 === 0 ? 4 : 2);
    // Fresh boards, stacked to dry.
    for (let r = 0; r < 4; r++) {
      m.rect(16, r * 2, 7, 1, 'plank', 4);
      m.rect(16, r * 2 + 1, 7, 1, 'plank', 1);
      m.dot(18, r * 2 + 1, 'plank', 3);
      m.dot(21, r * 2 + 1, 'plank', 3);
    }
    logPile(m, -2, 0, 2);
    lantern(m, 4, 3);
  },

  pasture(c) {
    const { m, race, seed } = c;
    const s = STYLES[race];
    s.shell(c, 13, 9, 4, race === DWARF ? 5 : 7);
    m.rect(15, 0, 5, 3, 'night', 1);
    const id = s.wood;
    fence(m, -1, 11, 14, id);
    sheep(m, 2, 6, (seed & 3) === 0);
    sheep(m, 8, 7);
    sheep(m, 6, 3, (seed & 3) === 1);
    fence(m, -1, 0, 14, id);
    for (let y = 1; y < 12; y += 3) m.rect(-1, y, 1, 3, id, 2);
    hay(m, 9, 1);
    if (race === ORC) skull(m, 21, 0);
  },

  weaver(c) {
    const { m, race, cloth } = c;
    const s = STYLES[race];
    s.shell(c, 0, 10, 5, race === DWARF ? 7 : 8);
    s.door(c, 5, 3, 4);
    s.window(c, 2, 2);
    // Dyed cloth on a line, and the loom beside the house.
    pole(m, 10, 0, 9, s.wood);
    pole(m, 16, 0, 9, s.wood);
    m.rect(10, 8, 7, 1, 'linen', 2);
    banner(m, 11, 3, 2, 5, cloth);
    banner(m, 14, 4, 2, 4, ramp('linen'));
    m.rect(11, 0, 4, 2, 'timber', 2);
    m.rect(11, 2, 4, 1, 'woolCream', 4);
  },

  pottery(c) {
    const { m, race } = c;
    const s = STYLES[race];
    s.shell(c, 0, 9, 5, race === DWARF ? 6 : 8);
    s.door(c, 3, 3, 4);
    oven(m, 9, 1, 3, 'roofRed');
    m.rect(11, 6, 2, 3, 'roofRed', 1);
    c.smoke = [12, 10];
    for (const [x, y] of [[-2, 0], [0, 0], [15, 0], [8, 0]] as const) pot(m, x, y, (x + c.seed) % 3 === 0 ? 'thatch' : 'roofRed');
  },

  vineyard(c) {
    const { m, race } = c;
    const s = STYLES[race];
    s.shell(c, 14, 9, 5, race === DWARF ? 6 : 8);
    s.door(c, 17, 3, 4);
    // Rows of vines on sticks.
    for (let row = 0; row < 3; row++) {
      const y = 10 - row * 5;
      for (let x = -1; x < 12; x += 4) m.rect(x, y, 1, 4, 'timber', 3);
      for (let x = -1; x < 12; x++) {
        const k = (x * 7 + row * 5 + c.seed) & 7;
        m.dot(x, y + 2, 'leafRoof', k > 4 ? 4 : 2);
        m.dot(x, y + 3, 'leafRoof', k > 2 ? 3 : 2);
        if (k === 1 || k === 6) m.rect(x, y + 1, 1, 1, 'berry', 3);
      }
    }
    barrel(m, 12, 0);
    barrel(m, 21, 0);
  },

  tannery(c) {
    const { m, race } = c;
    const s = STYLES[race];
    s.shell(c, 6, 10, 5, race === DWARF ? 6 : 8);
    s.door(c, 10, 3, 4);
    rack(m, -2, 0, 'leather');
    rack(m, 3, 0, 'hide');
    // A pit of bark and water.
    m.rect(13, 0, 5, 2, 'plank', 2);
    m.rect(14, 1, 3, 1, 'leather', 0);
  },

  bank(c) {
    const { m, race, cloth } = c;
    if (race === ORC) {
      STYLES[race].shell(c, 1, 14, 6, 8);
      m.rect(5, 0, 5, 5, 'iron', 1);
      skull(m, 6, 6);
    } else {
      // A stone front with pillars and barred windows.
      m.wall(0, 0, 16, 9, race === ELF ? 'marble' : 'masonry', ashlar);
      for (const x of [1, 5, 10, 14]) {
        m.rect(x, 0, 1, 8, race === ELF ? 'silverLeaf' : 'marble', 4);
        m.dot(x, 0, 'marble', 2);
      }
      m.spire(-1, 9, 18, 6, 4, ramp(race === DWARF ? 'slate' : race === ELF ? 'silverLeaf' : 'roofRed'), tiles, 1);
      m.door(6, 0, 4, 6, 'iron', true);
      for (const x of [3, 12]) {
        m.window(x, 3, 1, 3);
      }
      // A golden coin over the door.
      m.rect(7, 10, 2, 2, 'gold', 3);
      m.dot(7, 11, 'gold', 4);
    }
    banner(m, 2, 2, 2, 5, cloth);
    crate(m, 16, 0);
    lantern(m, 10, 4);
  },
};
