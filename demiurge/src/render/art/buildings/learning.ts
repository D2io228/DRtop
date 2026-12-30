import type { BuildingKey, RampId } from '../../../engine/config';
import { ramp } from '../../Palette';
import type { Mason } from './Mason';
import { banner, fence, lantern, skull, stakes, stones } from './props';
import { STYLES, type Site } from './styles';
import { ashlar, blocks, boards, plain, tiles } from './textures';

const ELF = 1;
const DWARF = 2;
const ORC = 3;

type LearnedKey = Extract<BuildingKey, 'school' | 'library' | 'academy' | 'university' | 'shrine' | 'monastery' | 'cathedral' | 'press'>;

const stoneOf = (race: number): RampId => (race === ELF ? 'marble' : race === DWARF ? 'peaks' : race === ORC ? 'hideRed' : 'masonry');
const roofOf = (race: number): RampId => (race === ELF ? 'silverLeaf' : race === DWARF ? 'slate' : race === ORC ? 'hide' : 'roofRed');
const wallOf = (race: number): typeof ashlar => (race === ORC ? boards : ashlar);
const tileOf = (race: number): typeof tiles => (race === ORC ? plain : tiles);

/** An open book: two white pages and a dark back. */
function book(m: Mason, x: number, y: number): void {
  m.rect(x, y, 7, 1, 'leather', 2);
  m.rect(x, y + 1, 3, 3, 'bone', 4);
  m.rect(x + 4, y + 1, 3, 3, 'bone', 3);
  m.rect(x + 3, y + 1, 1, 2, 'leather', 1);
  for (const dx of [0, 1, 4, 5]) m.dot(x + dx, y + 2, 'bone', 2);
}

/** A tall window with a pointed top, lit at night. */
function arch(m: Mason, x: number, y: number, h: number, id: RampId = 'scaleBlue'): void {
  m.rect(x, y, 2, h, 'night', 1);
  m.rect(x, y, 1, h, id, 3);
  m.rect(x + 1, y, 1, h - 1, id, 2);
  m.shines('pane', x, y, 2, h);
}

/** A bell in its frame. */
function bell(m: Mason, x: number, y: number): void {
  m.rect(x, y, 5, 5, 'night', 1);
  m.rect(x, y, 1, 5, 'timber', 3);
  m.rect(x + 4, y, 1, 5, 'timber', 2);
  m.rect(x + 1, y + 1, 3, 1, 'gold', 3);
  m.rect(x + 1, y + 2, 2, 2, 'gold', 4);
  m.dot(x + 2, y, 'gold', 2);
}

/** Pillars before a dark hall. */
function pillars(m: Mason, xs: readonly number[], y: number, h: number, id: RampId): void {
  for (const x of xs) {
    m.rect(x, y, 2, h, id, 4);
    m.rect(x + 1, y, 1, h, id, 3);
    m.rect(x, y + h - 1, 2, 1, id, 4);
  }
}

/** The sign of a faith on a roof: a rod of gold with a ring. */
function sign(m: Mason, x: number, y: number): void {
  m.rect(x, y, 1, 2, 'gold', 2);
  for (const [dx, dy, step] of [[0, 2, 3], [-1, 3, 4], [1, 3, 2], [-1, 4, 4], [1, 4, 3], [0, 5, 4]] as const) m.dot(x + dx, y + dy, 'gold', step);
}

/** Houses of books and of prayer. */
export const learning: Record<LearnedKey, (c: Site) => void> = {
  school(c) {
    const { m, race } = c;
    const s = STYLES[race];
    s.shell(c, 1, 14, 6, race === DWARF ? 6 : 8);
    s.door(c, 3, 3, 4);
    s.window(c, 8, 2);
    s.window(c, 12, 2);
    bell(m, 6, race === DWARF ? 12 : 14);
    m.rect(5, race === DWARF ? 17 : 19, 7, 1, s.wood, 4);
    // The slate on which they learn, still with yesterday's sums on it.
    m.rect(-3, 0, 1, 5, s.wood, 2);
    m.rect(-5, 2, 5, 4, 'slate', 1);
    m.dot(-4, 4, 'bone', 4);
    m.dot(-2, 4, 'bone', 3);
    m.dot(-3, 3, 'bone', 3);
  },

  library(c) {
    const { m, race, cloth } = c;
    const id = stoneOf(race);
    m.wall(0, 0, 16, 13, id, race === ORC ? boards : blocks);
    m.rect(-1, 0, 18, 1, id, 2);
    m.rect(6, 0, 4, 6, 'night', 1);
    m.rect(7, 0, 2, 5, 'timber', 3);
    for (const x of [2, 12]) arch(m, x, 3, 7);
    book(m, 5, 8);
    m.roof(-1, 13, 18, 6, 4, ramp(roofOf(race)), tileOf(race));
    m.rect(-1, 13, 18, 1, id, 4);
    banner(m, 4, 2, 1, 4, cloth);
    if (race === ORC) skull(m, 7, 19);
    else lantern(m, 16, 0);
  },

  press(c) {
    const { m, race, cloth } = c;
    const id = stoneOf(race);
    // A wide workshop with a great window, sheets hung up to dry, and the sign of the open book.
    m.rect(-1, 0, 25, 1, id, 2);
    m.wall(0, 1, 23, 11, race === ELF || race === ORC ? 'timber' : 'plaster', race === ORC ? boards : plain);
    m.rect(0, 1, 23, 2, id, 3);
    for (const x of [0, 7, 22]) m.rect(x, 1, 1, 11, 'timber', 2);
    m.rect(2, 1, 4, 7, 'night', 1);
    m.rect(3, 1, 2, 6, 'timber', 3);
    m.shines('door', 2, 1, 4, 7);
    // The press itself, seen through the window.
    m.rect(9, 3, 8, 7, 'night', 1);
    m.shines('pane', 9, 3, 8, 7);
    m.rect(10, 3, 1, 6, 'timber', 4);
    m.rect(15, 3, 1, 6, 'timber', 4);
    m.rect(10, 8, 6, 1, 'timber', 3);
    m.rect(12, 6, 2, 2, 'iron', 3);
    m.rect(11, 5, 4, 1, 'iron', 2);
    m.rect(11, 3, 4, 1, 'bone', 4);
    // Fresh sheets on a line.
    m.rect(18, 8, 4, 1, 'timber', 2);
    for (const x of [18, 20]) {
      m.rect(x, 5, 1, 3, 'bone', 4);
      m.dot(x, 6, 'bone', 1);
    }
    m.roof(-1, 12, 25, 6, 5, ramp(roofOf(race)), tileOf(race));
    m.rect(-1, 12, 25, 1, id, 4);
    book(m, 1, 13);
    banner(m, 18, 14, 2, 4, cloth);
    if (race === ORC) skull(m, 10, 18);
    else lantern(m, 7, 5);
  },

  academy(c) {
    const { m, race, cloth } = c;
    const id = stoneOf(race);
    m.rect(-1, 0, 25, 1, id, 2);
    m.rect(0, 1, 23, 1, id, 4);
    m.wall(1, 2, 21, 9, id, wallOf(race));
    m.rect(9, 2, 5, 7, 'night', 1);
    m.shines('door', 9, 2, 5, 7);
    pillars(m, [2, 6, 15, 19], 2, 9, race === ORC ? 'timber' : id);
    m.roof(-1, 11, 25, 6, 7, ramp(roofOf(race)), tileOf(race));
    m.rect(-1, 11, 25, 1, id, 4);
    book(m, 8, 12);
    // Under the dome they watch the sky.
    m.balls([11.5, 18, 4], 'copperOre', 0.2, 17);
    m.rect(11, 19, 1, 3, 'night', 1);
    banner(m, 4, 5, 2, 5, cloth);
    banner(m, 17, 5, 2, 5, cloth);
  },

  university(c) {
    const { m, race, look, cloth } = c;
    const id = stoneOf(race);
    // Two wings, a hall between them, and a tower that tells the hour.
    for (const x of [-1, 21]) {
      m.wall(x, 0, 12, 12, id, wallOf(race));
      for (const dx of [2, 5, 8]) arch(m, x + dx, 5, 5);
      for (const dx of [2, 8]) m.rect(x + dx, 1, 2, 2, 'night', 1);
      m.roof(x - 1, 12, 14, 7, 4, ramp(roofOf(race)), tileOf(race));
    }
    m.wall(9, 0, 14, 14, id, race === ORC ? boards : blocks);
    m.rect(8, 0, 16, 1, id, 2);
    m.rect(13, 0, 6, 7, 'night', 1);
    m.rect(14, 0, 4, 6, 'timber', 3);
    m.rect(16, 0, 1, 6, 'timber', 1);
    book(m, 12, 8);
    m.roof(8, 14, 16, 4, 5, ramp(roofOf(race)), tileOf(race));
    m.wall(13, 17, 6, 9, id, plain);
    m.rect(14, 19, 4, 4, 'bone', 4);
    m.dot(16, 21, 'night', 0);
    m.dot(16, 20, 'night', 1);
    m.dot(15, 21, 'night', 1);
    m.spire(12, 26, 8, 6, 1, ramp(look === 2 ? 'gold' : roofOf(race)), plain);
    c.flag = [16, 32];
    m.rect(16, 31, 1, 3, 'gold', 3);
    banner(m, 10, 5, 2, 7, cloth);
    banner(m, 20, 5, 2, 7, cloth);
    if (race === ORC) stakes(m, 11, 0, 2, 5);
  },

  shrine(c) {
    const { m, race } = c;
    const id = race === ELF ? 'livingWood' : stoneOf(race);
    // A niche with a light that somebody always tends to.
    stones(m, 0, 0, race === ORC ? 'rock' : id, 2);
    m.wall(1, 1, 6, 7, race === ORC ? 'timber' : id, race === ORC ? boards : plain);
    m.rect(2, 2, 4, 4, 'night', 1);
    m.dot(3, 2, 'bone', 4);
    m.dot(3, 3, 'glow', 4);
    m.dot(4, 2, 'bone', 3);
    m.shines('lamp', 2, 2, 4, 3);
    if (race === ELF) m.balls([4, 10, 4], 'leafRoof', 0.7, 7);
    else m.roof(0, 8, 8, 4, 2, ramp(roofOf(race)), tileOf(race));
    if (race === ORC) skull(m, 2, 11);
    else m.rect(4, 11, 1, 3, 'gold', 4);
    m.dot(7, 0, 'blossom', 3);
    m.dot(6, 0, 'blossom', 4);
  },

  monastery(c) {
    const { m, race } = c;
    const s = STYLES[race];
    const id = stoneOf(race);
    // The chapel, the long house with its cells, and a garden before it.
    s.shell(c, 7, 17, 7, 7);
    for (const x of [10, 13, 16, 19]) {
      m.rect(x, 3, 2, 3, 'night', 1);
      m.rect(x, 3, 1, 3, 'glow', 2);
      m.shines('pane', x, 3, 2, 3);
    }
    m.wall(-1, 0, 8, 13, id, race === ORC ? boards : blocks);
    arch(m, 2, 6, 5, 'gems');
    m.rect(1, 0, 4, 5, 'night', 1);
    m.rect(2, 0, 2, 4, 'timber', 3);
    m.spire(-2, 13, 10, 9, 1, ramp(roofOf(race)), plain);
    if (race === ORC) skull(m, 1, 20);
    else sign(m, 3, 21);
    fence(m, 8, 0, 14, s.wood);
    for (const [x, id2] of [[9, 'berry'], [12, 'oakLeaf'], [15, 'gold'], [18, 'blossom'], [21, 'oakLeaf']] as const) {
      m.dot(x, 1, 'oakLeaf', 2);
      m.dot(x, 2, id2, 4);
    }
  },

  cathedral(c) {
    const { m, race, look, cloth } = c;
    const id = race === ORC ? 'hideRed' : look === 0 ? stoneOf(race) : 'marble';
    const top = ramp(look === 2 ? 'copperOre' : roofOf(race));
    m.rect(-1, 0, 34, 1, id, 2);
    // The nave with its rose window between two towers.
    m.wall(7, 1, 18, 18, id, wallOf(race));
    m.roof(6, 19, 20, 9, 9, top, tileOf(race));
    m.rect(13, 1, 6, 8, 'night', 1);
    m.rect(14, 1, 4, 7, 'timber', 3);
    m.rect(16, 1, 1, 7, 'timber', 1);
    m.dot(15, 4, 'gold', 4);
    m.dot(17, 4, 'gold', 4);
    m.balls([16, 14, 3.6], 'gems', 0.1);
    for (const [x, y, step] of [[16, 14, 4], [14, 14, 2], [18, 14, 2], [16, 12, 2], [16, 16, 4]] as const) m.dot(x, y, 'gold', step);
    m.shines('pane', 12, 10, 8, 8);
    for (const x of [9, 21]) arch(m, x, 9, 7, 'gems');
    for (const x of [0, 24]) {
      m.wall(x, 0, 8, 25, id, race === ORC ? boards : blocks);
      arch(m, x + 3, 5, 7);
      m.rect(x + 2, 18, 4, 5, 'night', 1);
      m.rect(x + 3, 19, 2, 2, 'gold', 3);
      m.rect(x, 16, 8, 1, id, 4);
      m.spire(x - 1, 25, 10, 12, 1, top, plain);
      if (race === ORC) skull(m, x + 2, 36);
      else sign(m, x + 4, 36);
      banner(m, x + 3, 12, 2, 4, cloth);
    }
    c.flag = [16, 30];
    m.rect(16, 27, 1, 4, 'gold', 3);
  },
};
