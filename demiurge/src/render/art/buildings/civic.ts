import type { BuildingKey, RampId } from '../../../engine/config';
import { ramp } from '../../Palette';
import type { Mason } from './Mason';
import { banner, barrel, crate, fence, hay, lantern, pole, sack, skull } from './props';
import { STYLES, type Site } from './styles';
import { ashlar, blocks, boards, plain, tiles } from './textures';

const ELF = 1;
const DWARF = 2;
const ORC = 3;

type CivicKey = Extract<BuildingKey, 'well' | 'granary' | 'warehouse' | 'tavern' | 'shop' | 'manor' | 'palace' | 'bath' | 'hospital' | 'theatre' | 'sewer' | 'aqueduct' | 'reservoir' | 'manufactory'>;

const stoneOf = (race: number): RampId => (race === ELF ? 'marble' : race === DWARF ? 'peaks' : race === ORC ? 'hideRed' : 'masonry');
const roofOf = (race: number): RampId => (race === ELF ? 'silverLeaf' : race === DWARF ? 'slate' : race === ORC ? 'hide' : 'roofRed');

/** Pillars in a row, each with a lit left side. */
function pillars(m: Mason, xs: readonly number[], y: number, h: number, id: RampId): void {
  for (const x of xs) {
    m.rect(x, y, 2, h, id, 2);
    m.rect(x, y, 1, h, id, 4);
    m.rect(x - 1 + 1, y + h - 1, 2, 1, id, 4);
  }
}

/** Clipped bushes along a wall. */
function hedge(m: Mason, x: number, w: number): void {
  for (let k = 0; k < w; k++) {
    m.dot(x + k, 0, 'leafRoof', 1);
    m.dot(x + k, 1, 'leafRoof', k % 3 === 1 ? 4 : 3);
  }
}

/** A sign that hangs over a door. */
function sign(m: Mason, x: number, y: number, id: RampId): void {
  m.rect(x, y + 2, 3, 1, 'timber', 2);
  m.rect(x + 1, y, 2, 2, id, 3);
  m.dot(x + 1, y + 1, id, 4);
}

/** What everybody shares, and what a few can afford. */
export const civic: Record<CivicKey, (c: Site, variant: number) => void> = {
  well({ m, race }) {
    const id = stoneOf(race);
    m.rect(1, 0, 6, 3, id, 2);
    m.rect(1, 0, 6, 1, id, 1);
    m.rect(1, 3, 6, 1, id, 4);
    m.rect(2, 3, 4, 1, 'shallow', 2);
    m.dot(3, 3, 'foam', 4);
    m.rect(1, 4, 1, 4, 'timber', 3);
    m.rect(6, 4, 1, 4, 'timber', 2);
    m.roof(0, 7, 8, 3, 2, ramp(race === ELF ? 'leafRoof' : race === ORC ? 'hide' : 'timber'), boards);
  },

  granary(c) {
    const { m, race, look } = c;
    // On stone feet, so that mice stay outside.
    for (const x of [2, 7, 12]) m.rect(x, 0, 2, 2, 'rock', 2);
    m.wall(1, 2, 14, 7, look === 2 ? 'plank' : 'timber', boards);
    m.roof(0, 8, 16, 7, 3, ramp(race === ORC ? 'hide' : race === ELF ? 'leafRoof' : 'thatch'), plain);
    m.door(6, 2, 4, 5, 'timber');
    for (let k = 0; k < 3; k++) m.rect(7 - (k >> 1), k, 2, 1, 'plank', 3);
    sack(m, 12, 0);
    hay(m, -2, 0);
  },

  warehouse(c) {
    const { m, race, look, cloth } = c;
    const id: RampId = look === 2 || race === DWARF ? stoneOf(race) : 'timber';
    m.wall(0, 0, 19, 9, id, id === 'timber' ? boards : blocks);
    m.roof(-1, 8, 21, 8, 3, ramp(roofOf(race)), race === ORC ? plain : tiles);
    m.rect(3, 0, 6, 6, 'night', 1);
    m.rect(3, 6, 6, 1, 'plank', 4);
    crate(m, 4, 0);
    m.window(12, 4, 2, 2);
    m.window(15, 4, 2, 2);
    crate(m, 19, 0);
    crate(m, 20, 3);
    barrel(m, 10, 0);
    banner(m, 5, 8, 2, 4, cloth);
  },

  tavern(c) {
    const { m, race } = c;
    const s = STYLES[race];
    s.shell(c, 1, 13, 7, race === DWARF ? 7 : 9);
    s.door(c, 3, 4, 5);
    m.window(9, 3, 3, 3, true);
    s.chimney(c, 11, 11);
    sign(m, 13, 6, 'gold');
    barrel(m, 14, 0);
    // A bench before the door.
    m.rect(8, 1, 5, 1, 'plank', 4);
    m.dot(8, 0, 'timber', 1);
    m.dot(12, 0, 'timber', 1);
    lantern(m, 2, 5);
  },

  shop(c) {
    const { m, race, cloth } = c;
    const s = STYLES[race];
    s.shell(c, 1, 13, 6, race === DWARF ? 6 : 8);
    s.door(c, 2, 3, 5);
    // A counter under an awning.
    m.rect(7, 0, 7, 2, 'plank', 2);
    m.rect(7, 2, 7, 1, 'plank', 4);
    for (const [x, id] of [[8, 'berry'], [10, 'gold'], [12, 'info']] as const) m.dot(x, 3, id, 3);
    for (let x = 6; x < 15; x++) {
      const r = x % 2 === 0 ? cloth : ramp('linen');
      m.put(x, 6, r, 3);
      m.put(x, 5, r, 2);
    }
    sign(m, -1, 6, 'gold');
  },

  manor(c) {
    const { m, race, cloth } = c;
    const s = STYLES[race];
    // Two wings and a garden.
    s.shell(c, 1, 11, 10, race === DWARF ? 7 : 9);
    s.shell(c, 12, 9, 6, race === DWARF ? 6 : 8);
    s.door(c, 5, 4, 6);
    for (const x of [2, 9]) m.window(x, 6, 2, 3);
    m.window(15, 3, 3, 2);
    s.chimney(c, 8, 14);
    hedge(m, -1, 5);
    hedge(m, 10, 13);
    banner(m, 6, 7, 2, 4, cloth);
    m.dot(12, 2, 'blossom', 3);
    m.dot(18, 2, 'blossom', 4);
  },

  palace(c) {
    const { m, race, cloth } = c;
    const id = stoneOf(race);
    const top = ramp(roofOf(race));
    m.wall(2, 0, 28, 11, id, ashlar);
    m.roof(1, 10, 30, 7, 5, top, race === ORC ? plain : tiles);
    // Towers at both ends, and a middle that rises over everything.
    for (const x of [0, 26]) {
      m.wall(x, 0, 6, 17, id, blocks);
      m.spire(x - 1, 17, 8, race === DWARF ? 5 : 9, 1, top, tiles);
      m.window(x + 2, 11, 2, 3, true);
      m.window(x + 2, 5, 2, 2);
    }
    m.wall(11, 0, 10, 17, id, ashlar);
    m.spire(10, 17, 12, 9, 2, top, tiles, 0.8);
    m.door(13, 0, 6, 8, 'gold', race !== DWARF);
    m.window(14, 11, 4, 3, true);
    for (const x of [7, 22]) {
      m.window(x, 4, 2, 4);
      banner(m, x, 9, 2, 5, cloth);
    }
    pillars(m, [11, 19], 0, 9, race === ORC ? 'bone' : 'marble');
    m.rect(9, 0, 14, 1, 'marble', 4);
    if (race === ORC) for (const x of [6, 24]) skull(m, x, 2);
    lantern(m, 9, 3);
    lantern(m, 22, 3);
    m.rect(16, 26, 1, 5, 'gold', 3);
    c.flag = [16, 31];
  },

  bath({ m, race }) {
    const id = stoneOf(race);
    m.wall(0, 0, 14, 7, id, ashlar);
    m.balls([7, 8, 6.4], roofOf(race), 0.1, 6);
    m.rect(5, 0, 4, 5, 'night', 1);
    pillars(m, [2, 10], 0, 6, 'marble');
    // The open pool, and steam over it.
    m.rect(14, 0, 9, 5, id, 3);
    m.rect(15, 1, 7, 3, 'shallow', 2);
    m.rect(16, 2, 4, 1, 'shallow', 4);
    m.dot(20, 3, 'foam', 4);
    for (const [x, y] of [[17, 6], [18, 7], [20, 6], [20, 8]] as const) m.dot(x, y, 'cloud', 4);
  },

  hospital(c) {
    const { m, race } = c;
    const s = STYLES[race];
    s.shell(c, 0, 20, 7, race === DWARF ? 7 : 9);
    s.door(c, 8, 4, 5);
    for (const x of [2, 5, 14, 17]) m.window(x, 3, 1, 3);
    // Linen on the line, a white cloth with a red cross over the door.
    m.rect(8, 7, 4, 4, 'linen', 4);
    m.rect(9, 8, 2, 2, 'danger', 3);
    pole(m, 21, 0, 6);
    m.rect(20, 5, 4, 1, 'timber', 2);
    m.rect(20, 2, 1, 3, 'linen', 4);
    m.rect(22, 1, 2, 4, 'linen', 3);
    m.dot(1, 0, 'leafRoof', 4);
    m.dot(3, 0, 'blossom', 3);
  },

  theatre({ m, race, cloth }) {
    const id = stoneOf(race);
    // Rows of seats that rise in a half circle around the stage.
    for (let row = 0; row < 5; row++) {
      const x = 5 - row;
      m.rect(x, 5 + row * 3, 24 - x * 2, 2, id, 2);
      m.rect(x, 7 + row * 3, 24 - x * 2, 1, id, 4);
      for (let k = x + 1; k < 23 - x; k += 3) m.dot(k + (row % 2), 6 + row * 3, id, 1);
    }
    m.rect(2, 0, 20, 5, id, 1);
    m.rect(3, 0, 18, 4, 'plank', 3);
    m.rect(3, 0, 18, 1, 'plank', 1);
    pillars(m, [2, 7, 15, 20], 0, 8, race === ORC ? 'bone' : 'marble');
    m.rect(1, 8, 22, 1, 'marble', 4);
    banner(m, 9, 2, 2, 6, cloth);
    banner(m, 13, 2, 2, 6, cloth);
    lantern(m, 5, 3);
    lantern(m, 18, 3);
  },

  sewer({ m, race }) {
    const id = stoneOf(race);
    m.rect(0, 0, 8, 4, id, 2);
    m.rect(0, 4, 8, 1, id, 4);
    m.rect(1, 0, 6, 3, 'night', 0);
    for (const x of [2, 4]) m.rect(x, 0, 1, 3, 'iron', 3);
    m.rect(2, 0, 4, 1, 'swampLeaf', 1);
  },

  aqueduct({ m, race }) {
    const id = stoneOf(race);
    m.wall(-2, 0, 28, 15, id, blocks);
    for (const x of [0, 9, 18]) {
      m.rect(x + 1, 0, 5, 7, 'night', 1);
      m.rect(x + 2, 7, 3, 1, 'night', 1);
      m.rect(x + 1, 9, 5, 3, 'night', 1);
      m.dot(x + 1, 6, id, 4);
      m.dot(x + 5, 6, id, 1);
    }
    m.rect(-2, 13, 28, 1, 'shallow', 3);
    m.rect(-2, 14, 28, 1, id, 4);
    for (let x = 0; x < 24; x += 5) m.dot(x, 13, 'foam', 4);
  },

  /** A basin behind low walls, seen from above, with a sluice in front. */
  reservoir({ m, race }) {
    const id = stoneOf(race);
    m.rect(0, 0, 24, 15, id, 2);
    m.rect(0, 14, 24, 1, id, 4);
    m.rect(0, 3, 1, 11, id, 4);
    m.rect(23, 3, 1, 11, id, 1);
    m.rect(0, 0, 24, 3, id, 1);
    for (let x = 1; x < 24; x += 4) m.rect(x, 1, 3, 1, id, 2);
    m.rect(2, 4, 20, 9, 'shallow', 2);
    m.rect(2, 12, 20, 1, 'shallow', 0);
    m.rect(2, 4, 1, 8, 'shallow', 1);
    for (const [x, y] of [[5, 10], [12, 8], [17, 10], [8, 6], [15, 5]] as const) m.rect(x, y, 3, 1, 'shallow', 3);
    m.dot(6, 10, 'foam', 4);
    m.dot(18, 10, 'foam', 4);
    m.rect(10, 0, 4, 3, 'timber', 1);
    m.rect(11, 0, 2, 2, 'shallow', 3);
    m.rect(9, 3, 1, 3, 'timber', 3);
    m.rect(14, 3, 1, 3, 'timber', 2);
    m.rect(9, 6, 6, 1, 'timber', 4);
  },

  manufactory(c) {
    const { m, race, cloth } = c;
    const id: RampId = race === ELF ? 'livingWood' : stoneOf(race);
    m.wall(0, 0, 24, 11, id, id === 'livingWood' ? plain : blocks);
    for (let k = 0; k < 3; k++) m.roof(k * 8, 10, 8, 6, 2, ramp(roofOf(race)), race === ORC ? plain : tiles);
    for (const x of [2, 6, 16, 20]) {
      m.window(x, 6, 2, 2, true);
      m.window(x, 2, 2, 2);
    }
    m.door(9, 0, 6, 7, 'timber', true);
    m.wall(20, 10, 3, 12, 'masonry', blocks);
    m.rect(20, 21, 3, 1, 'masonry', 4);
    c.smoke = [21, 23];
    banner(m, 11, 7, 2, 4, cloth);
    crate(m, -2, 0);
    crate(m, 23, 0);
    fence(m, 24, 0, 2, 'timber');
  },
};
