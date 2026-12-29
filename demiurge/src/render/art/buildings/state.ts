import type { BuildingKey, RampId } from '../../../engine/config';
import { ramp } from '../../Palette';
import type { Mason } from './Mason';
import { banner, crate, lantern, skull, stakes, weapons } from './props';
import { STYLES, type Site } from './styles';
import { ashlar, blocks, boards, plain, tiles } from './textures';

const ELF = 1;
const DWARF = 2;
const ORC = 3;

type StateKey = Extract<BuildingKey, 'court' | 'treasury' | 'governor'>;

const stoneOf = (race: number): RampId => (race === ELF ? 'marble' : race === DWARF ? 'peaks' : race === ORC ? 'hideRed' : 'masonry');
const roofOf = (race: number): RampId => (race === ELF ? 'silverLeaf' : race === DWARF ? 'slate' : race === ORC ? 'hide' : 'roofRed');

/** A pair of scales: what a court is known by. */
function scales(m: Mason, x: number, y: number): void {
  m.rect(x, y + 3, 5, 1, 'gold', 4);
  m.rect(x + 2, y, 1, 5, 'gold', 3);
  m.dot(x, y + 2, 'gold', 2);
  m.dot(x + 4, y + 2, 'gold', 2);
  m.rect(x - 1, y + 1, 2, 1, 'gold', 4);
  m.rect(x + 4, y + 1, 2, 1, 'gold', 4);
}

/** The houses from which a state is ruled. */
export const state: Record<StateKey, (c: Site) => void> = {
  court(c) {
    const { m, race, cloth } = c;
    const id = stoneOf(race);
    // Broad steps, a row of pillars, and a gable with the scales.
    m.rect(-1, 0, 21, 1, id, 2);
    m.rect(0, 1, 19, 1, id, 4);
    m.wall(1, 2, 17, 9, id, race === ORC ? boards : ashlar);
    m.rect(7, 2, 5, 6, 'night', 1);
    m.rect(8, 2, 3, 5, 'timber', 3);
    m.dot(9, 4, 'gold', 4);
    for (const x of [2, 5, 13, 16]) {
      m.rect(x, 2, 2, 9, race === ORC ? 'timber' : id, 4);
      m.rect(x + 1, 2, 1, 9, race === ORC ? 'timber' : id, 3);
      m.rect(x, 10, 2, 1, id, 4);
    }
    m.roof(-1, 11, 21, 7, 5, ramp(roofOf(race)), race === ORC ? plain : tiles);
    m.rect(5, 11, 9, 1, id, 4);
    scales(m, 7, 12);
    if (race === ORC) {
      stakes(m, -2, 0, 2, 5);
      skull(m, 9, 18);
    } else {
      banner(m, 3, 5, 2, 5, cloth);
      banner(m, 15, 5, 2, 5, cloth);
    }
  },

  treasury(c) {
    const { m, race, cloth } = c;
    const id = stoneOf(race);
    // Thick walls, hardly a window, and an iron door.
    m.wall(0, 0, 14, 10, id, race === ORC ? boards : blocks);
    m.rect(-1, 0, 2, 8, id, 2);
    m.rect(13, 0, 2, 8, id, 2);
    m.rect(-1, 8, 2, 1, id, 4);
    m.rect(13, 8, 2, 1, id, 4);
    m.rect(4, 0, 6, 7, 'night', 1);
    m.rect(5, 0, 4, 6, 'steel', 2);
    m.rect(5, 3, 4, 1, 'steel', 4);
    m.dot(6, 2, 'gold', 4);
    m.dot(7, 2, 'gold', 4);
    for (const x of [2, 11]) m.rect(x, 5, 1, 3, 'night', 1);
    m.roof(-1, 10, 16, 5, 4, ramp(roofOf(race)), race === ORC ? plain : tiles);
    m.rect(5, 11, 4, 3, 'gold', 3);
    m.rect(6, 12, 2, 1, 'gold', 4);
    // What came in today.
    crate(m, 15, 0);
    m.rect(16, 4, 2, 1, 'gold', 4);
    m.dot(15, 4, 'gold', 3);
    banner(m, 0, 5, 1, 4, cloth);
  },

  governor(c) {
    const { m, race, cloth } = c;
    const s = STYLES[race];
    // A stately house with a tower from which the flag of the realm flies.
    s.shell(c, 5, 14, 7, race === DWARF ? 6 : 8);
    s.door(c, 10, 4, 5);
    m.window(6, 3, 3, 3, true);
    m.window(15, 3, 3, 3, true);
    const id = stoneOf(race);
    m.wall(0, 0, 6, 14, id, race === ORC ? boards : ashlar);
    m.window(2, 9, 2, 3, true);
    m.window(2, 3, 2, 2);
    m.roof(-1, 14, 8, 6, 1, ramp(roofOf(race)), race === ORC ? plain : tiles);
    m.rect(3, 20, 1, 5, 'timber', 3);
    for (let y = 0; y < 3; y++) for (let x = 0; x < 5 - (y === 1 ? 1 : 0); x++) m.put(4 + x, 22 + y, cloth, x % 2 === 0 ? 4 : 3);
    lantern(m, 9, 5);
    weapons(m, 19, 0, cloth);
  },
};
