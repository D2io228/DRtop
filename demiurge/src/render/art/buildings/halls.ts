import { ramp } from '../../Palette';
import { banner, pole, skull, stakes } from './props';
import { sprinkle, STYLES, type Site } from './styles';
import { ashlar, blocks, boards, grain, hides, leaves, plain, plastered, shingles, straw, tiles } from './textures';

/** The seat of a settlement, one design per people. */

function human(c: Site): void {
  const { m, look, cloth } = c;
  const s = STYLES[0];
  s.shell(c, 0, 24, 8, 11);
  // A tall gable over the gate.
  const wall = look === 0 ? 'timber' : look === 1 ? 'plaster' : 'masonry';
  m.wall(7, 0, 10, 13, wall, look === 0 ? boards : look === 1 ? plastered : blocks);
  const roof = ramp(look === 0 ? 'thatch' : look === 1 ? 'timber' : 'roofRed');
  m.spire(6, 12, 12, 9, 1, roof, look === 0 ? straw : look === 1 ? shingles : tiles);
  m.spire(8, 12, 8, 6, 1, ramp(wall), plain);
  if (look === 1) for (let y = 0; y < 13; y++) {
    m.dot(7, y, 'timber', 3);
    m.dot(16, y, 'timber', 2);
  }
  s.door(c, 10, 4, 6);
  m.window(11, 13, 2, 3, true);
  banner(m, 8, 7, 2, 5, cloth);
  banner(m, 14, 7, 2, 5, cloth);
  s.window(c, 2, 3);
  s.window(c, 19, 3);
  s.chimney(c, 20, 16);
  for (const x of [7, 16]) m.torch(x, 4);
  if (look === 2) {
    // Two corner towers.
    for (const x of [-1, 20]) {
      m.wall(x, 0, 5, 14, 'masonry', blocks);
      m.spire(x - 1, 13, 7, 8, 1, ramp('roofRed'), tiles);
      m.window(x + 2, 8, 1, 3);
    }
  }
  pole(m, 12, 20, 9);
  c.flag = [12, 28];
}

function elf(c: Site): void {
  const { m, look, cloth, seed } = c;
  const bark = look === 2 ? 'birchBark' : 'livingWood';
  // A great old tree with rooms in it.
  m.wall(3, 0, 18, 9, bark, grain);
  m.spire(6, 0, 12, 20, 7, ramp(bark), grain, 0.7);
  for (const [x, h] of [[1, 2], [2, 4], [21, 4], [22, 2]] as const) for (let y = 0; y < h; y++) m.dot(x, y, bark, x < 12 ? 3 : 1);
  if (look === 2) {
    m.spire(-1, 8, 11, 12, 1, ramp('silverLeaf'), leaves, 1.4);
    m.spire(14, 8, 11, 12, 1, ramp('silverLeaf'), leaves, 1.4);
    m.spire(5, 15, 14, 14, 1, ramp('silverLeaf'), leaves, 1.4);
    m.dot(11, 29, 'gold', 4);
  } else {
    m.balls([3, 13, 5.5, 20, 13, 5.5, 8, 19, 6, 16, 19, 6, 12, 23, 5.5], 'leafRoof', 1, 8);
    sprinkle(m, 0, 10, 24, 17, 'blossom', seed, 9);
  }
  STYLES[1].door(c, 10, 4, 6);
  for (const x of [5, 17]) m.window(x, 4, 2, 3, true);
  m.window(11, 10, 2, 2, true);
  banner(m, 8, 2, 1, 6, cloth);
  banner(m, 15, 2, 1, 6, cloth);
  const crown = look === 2 ? 29 : 27;
  pole(m, 12, crown, 7, 'livingWood');
  c.flag = [12, crown + 6];
  c.smoke = [17, 24];
}

function dwarf(c: Site): void {
  const { m, look, cloth } = c;
  // A gate cut into a hill of stone.
  if (look === 0) m.balls([4, 6, 7, 20, 6, 7, 12, 11, 9], 'rock', 1.6, 0);
  m.wall(0, 0, 24, 11, 'rock', ashlar);
  for (let s = 0; s < 4; s++) {
    const cut = 1 + s * 2;
    m.wall(cut, 10 + s * 3, 24 - cut * 2, 4, 'slate', ashlar);
    for (let x = cut; x < 24 - cut; x++) m.dot(x, 13 + s * 3, look === 2 ? 'gold' : 'slate', look === 2 && x % 3 !== 0 ? 2 : 4);
  }
  for (const x of [2, 18]) {
    m.rect(x, 0, 4, 12, 'peaks', 2);
    m.rect(x, 0, 1, 12, 'peaks', 4);
    m.rect(x, 11, 4, 2, look > 0 ? 'gold' : 'peaks', 3);
  }
  STYLES[2].door(c, 9, 6, 8);
  // Light from the forge inside.
  m.rect(10, 0, 4, 2, 'glow', 1);
  m.dot(11, 0, 'glow', 3);
  m.shines('forge', 10, 0, 4, 2);
  banner(m, 6, 3, 2, 7, cloth);
  banner(m, 16, 3, 2, 7, cloth);
  STYLES[2].chimney(c, 17, 22);
  pole(m, 12, 22, 9, 'iron');
  c.flag = [12, 30];
}

function orc(c: Site): void {
  const { m, look, cloth } = c;
  const skin = ramp(look === 2 ? 'hideRed' : 'hide');
  m.spire(-1, 0, 13, 13, 2, skin, hides, 0.7);
  m.spire(12, 0, 13, 13, 2, skin, hides, 0.7);
  for (let k = 0; k < 5; k++) {
    m.dot(9 - k * 0.5, 20 + k, 'timber', 3);
    m.dot(14 + k * 0.5, 20 + k, 'timber', 2);
  }
  m.spire(3, 0, 18, 21, 3, skin, hides, look === 0 ? 0.9 : 0.65);
  for (let x = 3; x < 21; x++) for (let y = 9; y < 12; y++) if (m.has(x, y)) m.put(x, y, cloth, y === 11 ? 4 : x < 12 ? 3 : 2);
  STYLES[3].door(c, 9, 6, 7);
  // Tusks beside the entrance.
  for (const side of [0, 1]) for (let k = 0; k < 9; k++) {
    const bend = Math.round((k / 8) ** 2 * 3);
    m.rect(side === 0 ? 6 + bend : 17 - bend, k, 1, 1, look === 2 ? 'iron' : 'bone', side === 0 ? 4 : 2);
  }
  skull(m, 10, 13);
  for (const x of [4, 19]) m.torch(x, 2);
  stakes(m, -3, 0, 5, 5);
  stakes(m, 22, 0, 5, 5);
  pole(m, 12, 20, 11);
  c.flag = [12, 30];
  c.smoke = [15, 22];
}

export const halls = [human, elf, dwarf, orc] as const;
