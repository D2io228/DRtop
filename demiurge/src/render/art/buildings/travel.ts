import type { BuildingKey, RampId } from '../../../engine/config';
import { ramp } from '../../Palette';
import type { Mason } from './Mason';
import { banner, barrel, crate, fence, hay, logPile, pole, skull } from './props';
import { STYLES, type Site } from './styles';
import { ashlar, blocks, boards, plain, tiles } from './textures';

const ELF = 1;
const DWARF = 2;
const ORC = 3;

type TravelKey = Extract<BuildingKey, 'stable' | 'wainwright' | 'inn' | 'post' | 'shipyard' | 'lighthouse'>;

const roofOf = (race: number): RampId => (race === ELF ? 'silverLeaf' : race === DWARF ? 'slate' : race === ORC ? 'hide' : 'thatch');
const stoneOf = (race: number): RampId => (race === ELF ? 'marble' : race === DWARF ? 'peaks' : race === ORC ? 'hideRed' : 'masonry');

/** A horse that looks out over the half door of its stall. */
function headOut(m: Mason, x: number, y: number, id: RampId): void {
  m.rect(x, y, 4, 6, 'night', 1);
  m.rect(x, y, 4, 2, 'plank', 3);
  m.rect(x, y + 1, 4, 1, 'plank', 4);
  m.rect(x + 1, y + 2, 2, 2, id, 3);
  m.dot(x + 1, y + 2, id, 4);
  m.dot(x + 1, y + 4, id, 2);
  m.dot(x + 2, y + 4, id, 4);
}

/** A wheel that leans on something. */
function wheel(m: Mason, x: number, y: number, r = 2): void {
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      const d = Math.hypot(dx, dy);
      if (d > r + 0.4) continue;
      if (d > r - 0.7) m.dot(x + dx, y + r + dy, 'plank', dy > 0 ? 4 : 2);
      else if (dx === 0 || dy === 0) m.dot(x + dx, y + r + dy, 'timber', 3);
    }
  }
}

/** The buildings of the roads and the sea. */
export const travel: Record<TravelKey, (c: Site) => void> = {
  stable(c) {
    const { m, race, seed } = c;
    const wood: RampId = race === DWARF ? stoneOf(race) : STYLES[race].wood;
    m.wall(0, 5, 17, 8, wood, race === DWARF ? blocks : boards);
    m.roof(-1, 12, 19, 6, 2, ramp(roofOf(race)), race === ORC ? plain : tiles);
    const coats = ['furBrown', 'furGrey', 'furFawn'] as const;
    for (let k = 0; k < 3; k++) headOut(m, 1 + k * 6, 5, coats[(seed + k) % 3]);
    // The yard, where they are broken in.
    fence(m, -1, 0, 18, STYLES[race].wood);
    m.rect(-1, 1, 1, 4, STYLES[race].wood, 2);
    hay(m, 18, 5);
    hay(m, 20, 2);
    m.rect(18, 0, 5, 2, 'timber', 2);
    m.rect(19, 1, 3, 1, 'scaleBlue', 3);
    if (race === ORC) skull(m, 8, 13);
  },

  wainwright(c) {
    const { m, race } = c;
    const s = STYLES[race];
    s.shell(c, 0, 10, 5, race === DWARF ? 6 : 8);
    m.rect(2, 0, 5, 4, 'night', 1);
    m.rect(2, 4, 5, 1, 'plank', 4);
    wheel(m, 11, 0);
    // A cart without its wheels, on a trestle.
    m.rect(9, 6, 6, 2, 'plank', 3);
    m.rect(9, 8, 6, 1, 'plank', 4);
    pole(m, 10, 4, 2);
    pole(m, 14, 4, 2);
    wheel(m, 14, 0, 1);
    m.dot(4, 1, 'iron', 4);
  },

  inn(c) {
    const { m, race, cloth } = c;
    const id = race === DWARF ? stoneOf(race) : STYLES[race].wood;
    // Two floors, the upper one a little wider, and warm windows.
    m.wall(0, 0, 14, 6, stoneOf(race), ashlar);
    m.wall(-1, 6, 16, 5, id, race === DWARF ? blocks : boards);
    m.roof(-2, 11, 18, 6, 2, ramp(roofOf(race)), race === ORC ? plain : tiles);
    m.door(6, 0, 3, 5, 'plank');
    for (const x of [1, 4, 8, 11]) m.window(x, 7, 2, 2, true);
    m.window(2, 2, 2, 2, true);
    m.window(11, 2, 2, 2, true);
    // The sign over the door: a bed and a mug.
    pole(m, 15, 0, 9);
    m.rect(15, 8, 5, 1, 'timber', 3);
    for (let k = 0; k < 16; k++) m.put(17 + (k % 4), 4 + (k >> 2), cloth, k % 4 < 2 ? 3 : 2);
    m.rect(18, 5, 2, 2, 'gold', 4);
    barrel(m, 17, 0);
    if (race === ORC) skull(m, 6, 12);
  },

  post(c) {
    const { m, race, cloth, seed } = c;
    const id = race === DWARF ? stoneOf(race) : STYLES[race].wood;
    m.wall(0, 2, 9, 8, id, race === DWARF ? blocks : boards);
    m.roof(-1, 9, 11, 5, 2, ramp(roofOf(race)), race === ORC ? plain : tiles);
    m.door(3, 2, 3, 5, 'plank');
    // The horn of the riders above the door.
    m.rect(2, 8, 4, 1, 'gold', 4);
    m.dot(6, 9, 'gold', 4);
    m.dot(1, 8, 'gold', 2);
    // An open stall with horses under the saddle.
    m.rect(10, 2, 11, 7, 'night', 1);
    m.roof(9, 9, 13, 3, 1, ramp(roofOf(race)), race === ORC ? plain : tiles);
    const coats = ['furBrown', 'furFawn', 'furGrey'] as const;
    headOut(m, 11, 2, coats[seed % 3]);
    headOut(m, 16, 2, coats[(seed + 1) % 3]);
    pole(m, 9, 1, 8);
    pole(m, 15, 1, 8);
    pole(m, 21, 1, 8);
    banner(m, 3, 13, 3, 4, cloth);
    crate(m, 7, 0);
  },

  shipyard(c) {
    const { m, race, cloth } = c;
    const id = race === DWARF ? stoneOf(race) : STYLES[race].wood;
    // The house of the shipwright.
    m.wall(0, 4, 9, 8, id, race === DWARF ? blocks : boards);
    m.roof(-1, 11, 11, 6, 2, ramp(roofOf(race)), race === ORC ? plain : tiles);
    m.door(3, 4, 3, 5, 'plank');
    m.window(7, 7, 1, 2);
    // Ribs of a hull on the stocks.
    for (let k = 0; k < 12; k++) {
      const high = 3 + Math.round(((k - 5.5) / 5.5) ** 2 * 4);
      if (k % 2 === 0) m.rect(11 + k, 2, 1, high + 3, 'plank', 3);
      m.dot(11 + k, 2 + high + 2, 'plank', 4);
      m.dot(11 + k, 2, 'timber', 2);
      if (k > 1 && k < 10) m.rect(11 + k, 3, 1, 2, 'timber', k % 2 === 0 ? 4 : 3);
    }
    pole(m, 13, 0, 2);
    pole(m, 20, 0, 2);
    // A crane with a beam on its rope.
    pole(m, 10, 2, 14);
    m.rect(10, 15, 9, 1, 'timber', 4);
    m.rect(17, 11, 1, 4, 'thatch', 3);
    m.rect(15, 10, 5, 1, 'timber', 3);
    logPile(m, 0, 0);
    barrel(m, 9, 0);
    banner(m, 1, 9, 2, 4, cloth);
  },

  lighthouse(c) {
    const { m, race, cloth } = c;
    const id = stoneOf(race);
    m.wall(0, 0, 8, 6, id, ashlar);
    m.wall(1, 6, 6, 10, id, ashlar);
    m.rect(1, 9, 6, 2, race === ORC ? 'bone' : 'plaster', 4);
    m.rect(1, 13, 6, 2, race === ORC ? 'bone' : 'plaster', 4);
    m.door(3, 0, 2, 4, 'timber');
    m.window(3, 7, 2, 2);
    // The gallery, and the fire in its cage of glass.
    m.rect(0, 16, 8, 1, 'plank', 4);
    m.rect(1, 17, 6, 4, 'night', 1);
    m.rect(2, 17, 4, 3, 'glow', 3);
    m.rect(3, 18, 2, 3, 'glow', 4);
    m.shines('fire', 2, 17, 4, 4);
    m.spire(0, 21, 8, 5, 4, ramp(roofOf(race) === 'thatch' ? 'roofRed' : roofOf(race)), plain);
    banner(m, 6, 5, 2, 3, cloth);
    crate(m, 7, 0);
  },
};
