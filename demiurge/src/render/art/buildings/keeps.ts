import type { BuildingKey, RampId } from '../../../engine/config';
import { ramp } from '../../Palette';
import type { Mason } from './Mason';
import { barrel, banner, crate, forge, lantern, skull, stakes, weapons } from './props';
import { STYLES, type Site } from './styles';
import { ashlar, blocks, boards, logs, plain, tiles } from './textures';

const HUMAN = 0;
const ELF = 1;
const DWARF = 2;
const ORC = 3;

type KeepKey = Extract<BuildingKey, 'castle' | 'arsenal' | 'fortress'>;

const stoneOf = (race: number): RampId => (race === ELF ? 'marble' : race === DWARF ? 'peaks' : race === ORC ? 'hideRed' : 'masonry');
const roofOf = (race: number): RampId => (race === ELF ? 'silverLeaf' : race === DWARF ? 'slate' : race === ORC ? 'hide' : 'roofRed');

/** Teeth along the top of a wall, with the light on the left of each. */
function teeth(m: Mason, x: number, y: number, w: number, id: RampId): void {
  m.rect(x, y, w, 1, id, 3);
  for (let k = 0; k < w; k += 3) {
    m.rect(x + k, y + 1, 2, 2, id, 3);
    m.rect(x + k, y + 1, 1, 2, id, 4);
  }
}

/** A tower with a crown of teeth, or with a pointed roof. */
function turret(m: Mason, race: number, x: number, w: number, h: number, pointed: boolean): void {
  const id = stoneOf(race);
  m.wall(x, 0, w, h, id, race === ORC ? logs : race === DWARF ? ashlar : blocks);
  m.rect(x - 1, h, w + 2, 2, id, 3);
  m.rect(x - 1, h + 1, w + 2, 1, id, 4);
  m.rect(x + (w >> 1), h - 6, 1, 3, 'night', 1);
  if (pointed) m.spire(x - 1, h + 2, w + 2, race === ELF ? 10 : 7, 2, ramp(roofOf(race)), race === ORC ? plain : tiles);
  else teeth(m, x - 1, h + 2, w + 2, id);
}

/** Houses that are built for war. */
export const keeps: Record<KeepKey, (c: Site) => void> = {
  castle(c) {
    const { m, race, cloth } = c;
    const id = stoneOf(race);
    // The keep behind, two towers at its sides, and a gate between them.
    m.wall(7, 0, 17, 19, id, race === ORC ? boards : ashlar);
    for (const x of [10, 15, 20]) m.window(x, 13, 2, 3, true);
    if (race === HUMAN || race === ELF) m.roof(6, 19, 19, 7, 5, ramp(roofOf(race)), tiles);
    else teeth(m, 6, 19, 19, id);
    turret(m, race, 1, 6, race === DWARF ? 15 : 18, race !== DWARF);
    turret(m, race, 24, 6, race === DWARF ? 15 : 18, race !== DWARF);
    m.wall(6, 0, 19, 9, id, race === ORC ? logs : blocks);
    teeth(m, 6, 9, 19, id);
    m.rect(12, 0, 7, 7, 'night', 1);
    m.rect(13, 7, 5, 1, id, 4);
    for (const x of [13, 15, 17]) m.rect(x, 2, 1, 5, 'steel', 3);
    m.rect(12, 4, 7, 1, 'steel', 3);
    banner(m, 8, 2, 3, 6, cloth);
    banner(m, 20, 2, 3, 6, cloth);
    if (race === ORC) {
      skull(m, 14, 9);
      stakes(m, -1, 0, 2, 6);
      stakes(m, 30, 0, 2, 6);
    } else {
      lantern(m, 11, 5);
      lantern(m, 19, 5);
    }
  },

  arsenal(c) {
    const { m, race, cloth } = c;
    const s = STYLES[race];
    s.shell(c, 0, 14, 7, race === DWARF ? 6 : 7);
    // Broad doors, so that a gun on its wheels gets through, and racks along the wall.
    m.rect(2, 0, 6, 6, 'night', 1);
    m.rect(2, 6, 6, 1, 'plank', 4);
    m.rect(3, 1, 4, 1, 'steel', 3);
    m.rect(3, 3, 4, 1, 'steel', 4);
    m.window(10, 3, 2, 2, true);
    weapons(m, 14, 0, cloth);
    // Kegs under a lean-to, far from the fire.
    m.rect(16, 7, 7, 1, 'plank', 4);
    m.rect(16, 6, 7, 1, 'plank', 2);
    m.rect(22, 0, 1, 6, 'timber', 3);
    barrel(m, 18, 0);
    if (c.look > 0) {
      forge(m, 9, 0);
      for (const [x, y] of [[19, 4], [20, 4], [21, 4], [20, 5]] as const) m.dot(x, y, 'iron', 3);
    } else crate(m, 9, 0);
    if (race === ORC) skull(m, 4, 8);
  },

  fortress(c) {
    const { m, race, cloth } = c;
    const id = race === HUMAN && c.look === 0 ? 'timber' : stoneOf(race);
    const made = id === 'timber' || race === ORC ? logs : blocks;
    // Low and broad: walls that lean, a gate, and a round tower in the middle from which one sees far.
    m.wall(7, 6, 9, 14, id, made);
    teeth(m, 6, 20, 11, id);
    for (const y of [11, 15]) m.rect(11, y, 1, 3, 'night', 1);
    m.wall(0, 0, 23, 8, id, made);
    m.rect(-1, 0, 25, 3, id, 2);
    m.rect(-1, 3, 25, 1, id, 4);
    teeth(m, 0, 8, 23, id);
    m.rect(9, 0, 5, 6, 'night', 1);
    m.rect(9, 0, 5, 5, 'plank', 2);
    m.rect(11, 0, 1, 5, 'plank', 4);
    m.rect(9, 3, 5, 1, 'iron', 3);
    for (const x of [3, 18]) m.rect(x, 5, 2, 1, 'night', 1);
    m.rect(11, 23, 1, 7, 'timber', 3);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 6 - (y === 1 || y === 2 ? 1 : 0); x++) m.put(12 + x, 26 + y, cloth, x % 2 === 0 ? 4 : 3);
    banner(m, 4, 1, 2, 4, cloth);
    banner(m, 17, 1, 2, 4, cloth);
    if (race === ORC) stakes(m, 0, 11, 3, 4);
    // Fires on the wall that are seen from far away.
    m.torch(1, 11);
    m.torch(21, 11);
  },
};
