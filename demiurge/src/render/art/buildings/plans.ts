import { BUILDING, BUILDINGS, type BuildingKey } from '../../../engine/config';
import { hash2 } from '../../../engine/Rng';
import { PHASE } from '../../../world/Building';
import { ramp, type Ramp } from '../../Palette';
import { halls } from './halls';
import { Mason, type BuildingImage } from './Mason';
import {
  anvil, banner, barrel, crate, fence, forge, hay, lantern, logPile, pole, sack, skull, stakes, stall, stones, target, weapons,
} from './props';
import { STYLES, type Site } from './styles';
import { boards, logs, plain } from './textures';
import { drawGate, drawWall, tower } from './ramparts';
import { halfBuilt, ruin, scaffold, stakeOut, wear } from './works';

type Plan = (c: Site) => void;

const HUMAN = 0;
const ELF = 1;
const DWARF = 2;
const ORC = 3;

/** Every kind of building: the shell in the style of its people, and what tells its purpose. */
const PLANS: Record<Exclude<BuildingKey, 'wall' | 'gate'>, Plan> = {
  hearth({ m, race }) {
    // A ring of stones, crossed logs and a pot; the fire itself is alive and drawn on the map.
    for (const [x, y] of [[3, 5], [5, 3], [8, 3], [11, 4], [12, 6], [4, 8], [7, 9], [10, 9]] as const) {
      m.rect(x, y, 2, 1, 'masonry', 3);
      m.dot(x + 1, y, 'masonry', 1);
    }
    for (let k = 0; k < 6; k++) {
      m.dot(5 + k, 4 + (k >> 1), 'bark', 2);
      m.dot(10 - k, 4 + (k >> 1), 'bark', 1);
    }
    m.rect(6, 5, 4, 2, 'ember', 1);
    m.dot(7, 5, 'glow', 3);
    m.shines('fire', 6, 5, 4, 2);
    m.rect(-1, 1, 5, 2, 'bark', 2);
    m.rect(-1, 2, 5, 1, 'bark', 3);
    m.rect(13, 11, 4, 2, 'bark', 2);
    m.rect(13, 12, 4, 1, 'bark', 3);
    if (race === ORC) skull(m, 13, 2);
    else if (race === DWARF) barrel(m, 14, 2);
    else sack(m, 14, 3);
  },

  house(c) {
    const { race, seed, look } = c;
    const s = STYLES[race];
    const wide = race === ORC ? 14 : 13 + (seed & 1);
    const x = (16 - wide) >> 1;
    const wall = race === DWARF ? 6 : 6;
    s.shell(c, x, wide, wall, race === DWARF ? 7 : 9);
    const left = (seed >> 1) & 1;
    if (race === HUMAN) s.chimney(c, left ? x + wide - 4 : x + 1, wall + 7);
    else if (race === DWARF) s.chimney(c, left ? x + wide - 5 : x + 1, wall + 4 + look * 2);
    else s.chimney(c, 7, wall + 9);
    if (race === ORC) {
      s.door(c, 6, 4, 5);
      return;
    }
    const door = race === DWARF ? 6 : left ? x + 2 : x + wide - 5;
    s.door(c, door, 3, 4);
    if (race === DWARF) {
      s.window(c, x + 1, 2);
      s.window(c, x + wide - 2, 2);
      return;
    }
    s.window(c, left ? x + wide - 5 : x + 2, 2);
    if (wide > 13 && race === HUMAN) s.window(c, 7, 2);
  },

  hall: (c) => halls[c.race](c),

  farm(c) {
    const { m, race } = c;
    const s = STYLES[race];
    if (race === HUMAN) {
      // A barn: tall front, crossed boards on the gate.
      m.wall(3, 0, 11, 7, 'timber', boards);
      m.spire(2, 6, 13, 8, 5, ramp(c.look === 2 ? 'roofRed' : 'thatch'), plain, 0.7);
      m.door(6, 0, 5, 5, 'plank');
      for (let k = 0; k < 5; k++) {
        m.dot(6 + k, k, 'plank', 3);
        m.dot(10 - k, k, 'plank', 2);
      }
      m.window(7, 8, 3, 2);
    } else {
      s.shell(c, 3, 11, 5, race === DWARF ? 6 : 8);
      s.door(c, 7, 3, 4);
    }
    hay(m, race === ORC ? -2 : -1, 0);
    hay(m, 13, 0);
    if (c.seed & 1) hay(m, 0, 3);
    sack(m, 14, 4);
  },

  lumber(c) {
    const { m, race } = c;
    if (race === ORC || race === ELF) STYLES[race].shell(c, 1, 9, 4, 7);
    else {
      // An open shed: posts, a dark inside and a roof.
      m.rect(1, 0, 10, 6, 'night', 1);
      for (const x of [1, 5, 10]) m.rect(x, 0, 1, 6, 'timber', 3);
      m.roof(0, 5, 12, 6, 2, ramp(race === DWARF ? 'slate' : 'timber'), logs);
      logPile(m, 2, 0, 1);
      lantern(m, 8, 3);
    }
    logPile(m, 9, 0, 3);
    // An axe in a chopping block.
    m.rect(-2, 0, 3, 2, 'plank', 3);
    m.dot(-2, 0, 'bark', 1);
    for (let k = 0; k < 4; k++) m.dot(-1 + k * 0.4, 2 + k, 'timber', 3);
    m.rect(-2, 2, 2, 1, 'iron', 4);
  },

  quarry(c) {
    const { m, race } = c;
    m.balls([4, 4, 5, 11, 5, 5.6, 8, 8, 5], 'rock', 1.4, 0);
    // A cut face with fresh blocks before it.
    m.rect(5, 1, 7, 6, 'peaks', 2);
    m.rect(5, 6, 7, 1, 'peaks', 4);
    for (let y = 1; y < 6; y += 2) for (let x = 5; x < 12; x++) if ((x + y) % 4 !== 0) m.dot(x, y, 'peaks', 1);
    stones(m, 10, 0, 'peaks', 2);
    m.rect(-1, 0, 4, 3, 'peaks', 3);
    m.rect(-1, 2, 4, 1, 'peaks', 4);
    // The arm of a crane.
    const id = STYLES[race].wood;
    pole(m, 3, 0, 14, id);
    for (let k = 0; k < 7; k++) m.dot(3 + k, 13 - (k >> 2), id, 3);
    for (let y = 8; y < 12; y++) m.dot(9, y, 'linen', 2);
    m.rect(8, 6, 3, 2, 'peaks', 4);
  },

  mine(c) {
    const { m, race, look, cloth } = c;
    m.balls([4, 4, 6, 12, 4, 6, 8, 9, 6.5], 'rock', 1.6, 0);
    if (race === ELF) m.balls([2, 9, 3, 13, 10, 3], 'leafRoof', 0.8, 5);
    // Framed entrance, a lamp, rails and a cart.
    m.rect(4, 0, 8, 7, 'night', 0);
    const frame: 'timber' | 'peaks' | 'livingWood' = race === DWARF ? 'peaks' : race === ELF ? 'livingWood' : 'timber';
    m.rect(3, 0, 2, 8, frame, 3);
    m.rect(11, 0, 2, 8, frame, 2);
    m.rect(2, 7, 12, 2, frame, 3);
    m.rect(2, 8, 12, 1, race === DWARF && look > 0 ? 'gold' : frame, 4);
    m.dot(10, 5, 'glow', 4);
    m.dot(10, 6, 'glow', 2);
    m.shines('lamp', 10, 5, 1, 2);
    for (let y = -2; y < 2; y++) {
      m.dot(6, y, 'iron', 3);
      m.dot(9, y, 'iron', 3);
      if (y % 2 === 0) m.rect(5, y, 6, 1, 'timber', 1);
    }
    m.rect(12, 0, 5, 3, 'iron', 2);
    m.rect(12, 2, 5, 1, 'iron', 4);
    m.rect(13, 3, 3, 1, 'copperOre', 3);
    m.dot(14, 4, 'gems', 3);
    if (race === ORC) skull(m, 6, 9);
    else if (race === DWARF) banner(m, 6, 9, 4, 4, cloth);
  },

  store(c) {
    const { m, race, look } = c;
    const s = STYLES[race];
    if (race === HUMAN || race === DWARF) s.shell(c, 2, 20, 7, 9);
    else {
      s.shell(c, 1, 12, 5, 9);
      s.shell(c, 11, 12, 5, 9);
    }
    const x = race === ORC ? 5 : race === ELF ? 5 : 9;
    s.door(c, x, race === ORC ? 4 : 5, 5);
    if (race === HUMAN) {
      for (let k = 0; k < 5; k++) m.dot(x + k, 2, 'plank', 2);
      if (look > 0) s.window(c, 4, 3);
    }
    crate(m, 17, 0);
    crate(m, 20, 0);
    if (c.seed & 1) crate(m, 18, 4);
    barrel(m, 0, 0);
    sack(m, 3, 0);
  },

  smithy(c) {
    const { m, race } = c;
    const s = STYLES[race];
    s.shell(c, 0, 11, 6, race === DWARF ? 7 : 8);
    s.chimney(c, race === ORC ? 5 : 1, race === ORC ? 14 : 14);
    if (race !== ORC) c.m.wall(1, 7, 4, 9, 'masonry', plain);
    if (race !== ORC) {
      m.rect(1, 15, 4, 1, 'masonry', 4);
      c.smoke = [3, 17];
    }
    forge(m, 2, 0);
    m.rect(9, 0, 1, 5, s.wood, 3);
    anvil(m, 10, 0);
    // Finished work on the wall.
    m.dot(14, 5, 'iron', 4);
    m.dot(14, 4, 'iron', 3);
    m.rect(13, 3, 3, 1, 'timber', 2);
  },

  barracks(c) {
    const { m, race, cloth } = c;
    const s = STYLES[race];
    if (race === ORC) {
      s.shell(c, 5, 13, 6, 9);
      s.door(c, 9, 5, 5);
      stakes(m, -1, 0, 6, 5);
      stakes(m, 19, 0, 6, 5);
    } else {
      s.shell(c, 1, 17, 7, race === DWARF ? 8 : 9);
      s.door(c, 7, 4, 5);
      banner(m, 3, 2, 3, 6, cloth);
      banner(m, 13, 2, 3, 6, cloth);
      target(m, 19, 0);
    }
    for (const x of race === ORC ? [6, 16] : [5, 12]) m.torch(x, 3);
    if (race !== ORC) weapons(m, 17, 1 - 1, cloth);
    else weapons(m, 16, 0, cloth);
  },

  temple(c) {
    const { m, race, look, cloth } = c;
    const s = STYLES[race];
    if (race === HUMAN) {
      s.shell(c, 2, 14, 9, 9);
      // A bell tower beside the nave.
      m.wall(15, 0, 7, 17, look === 0 ? 'timber' : look === 1 ? 'plaster' : 'marble', look === 0 ? boards : plain);
      m.spire(14, 16, 9, 9, 1, ramp(look === 2 ? 'roofRed' : look === 1 ? 'timber' : 'thatch'), plain);
      m.rect(17, 11, 3, 4, 'night', 1);
      m.dot(18, 12, 'gold', 4);
      m.shines('pane', 17, 11, 3, 4);
      m.dot(18, 25, 'gold', 4);
      m.rect(18, 26, 1, 5, 'gold', 3);
      c.flag = [18, 31];
      s.door(c, 7, 4, 5);
      m.dot(8, 9, 'gold', 3);
      m.dot(9, 9, 'gold', 4);
      s.window(c, 3, 3);
      s.window(c, 12, 3);
      banner(m, 17, 4, 3, 5, cloth);
    } else if (race === ELF) {
      // A circle of trees grown together over a spring.
      for (const [x, h] of [[2, 11], [7, 13], [15, 13], [20, 11]] as const) m.wall(x, 0, 2, h, look === 2 ? 'birchBark' : 'livingWood', plain);
      m.balls([4, 13, 5, 12, 17, 6.5, 19, 13, 5], look === 2 ? 'silverLeaf' : 'leafRoof', 0.9, 8);
      m.balls([12, 3, 4], 'shallow', 0.3, 1);
      m.rect(9, 1, 6, 1, 'marble', 3);
      m.dot(12, 5, 'foam', 4);
      for (const x of [5, 12, 18]) {
        m.dot(x, 9, 'glow', 4);
        m.shines('lamp', x, 9);
      }
      m.rect(12, 23, 1, 6, 'gold', 3);
      c.flag = [12, 29];
    } else if (race === DWARF) {
      m.wall(0, 0, 24, 3, 'peaks', plain);
      m.rect(0, 2, 24, 1, 'peaks', 4);
      for (const x of [2, 7, 14, 19]) {
        m.rect(x, 3, 3, 9, 'rock', 2);
        m.rect(x, 3, 1, 9, 'rock', 4);
        m.rect(x, 11, 3, 1, look > 0 ? 'gold' : 'rock', 3);
      }
      m.rect(10, 3, 4, 7, 'night', 0);
      m.dot(12, 5, 'glow', 4);
      m.dot(11, 5, 'glow', 3);
      m.shines('door', 10, 3, 4, 5);
      m.shines('lamp', 11, 5, 2, 1);
      m.roof(0, 12, 24, 9, 6, ramp('slate'), plain);
      m.rect(10, 14, 4, 4, 'gold', look > 0 ? 3 : 1);
      m.rect(11, 15, 2, 2, 'gems', 3);
      m.rect(12, 20, 1, 7, 'gold', 3);
      c.flag = [12, 27];
    } else {
      // Great ribs around a totem.
      for (const side of [0, 1]) {
        for (let k = 0; k < 15; k++) {
          const bend = Math.round(((k / 14) ** 2) * 7);
          for (const base of [0, 4]) {
            const x = side === 0 ? base + bend : 23 - base - bend;
            m.rect(x, k, 1, 1, 'bone', side === 0 ? 4 : 2);
            m.dot(x + (side === 0 ? 1 : -1), k, 'bone', 3);
          }
        }
      }
      m.rect(10, 0, 4, 14, 'timber', 2);
      m.rect(10, 0, 1, 14, 'timber', 4);
      banner(m, 10, 5, 4, 5, cloth);
      skull(m, 10, 14);
      m.rect(12, 18, 1, 7, 'bone', 3);
      c.flag = [12, 25];
      m.rect(9, 1, 6, 2, 'glow', 1);
      m.dot(11, 3, 'glow', 4);
      m.shines('fire', 9, 1, 6, 2);
    }
  },

  market(c) {
    const { m, race, cloth } = c;
    const pale = ramp(race === ORC ? 'hide' : race === DWARF ? 'gold' : 'linen');
    stall(m, 1, 6, 9, cloth, ['berry', 'gold', 'oakLeaf'], pale);
    stall(m, 13, 6, 9, pale, ['furFawn', 'danger', 'info'], cloth);
    stall(m, 6, 0, 10, cloth, ['gold', 'oakLeaf', 'berry', 'thatch'], pale);
    barrel(m, 0, 0);
    crate(m, 19, 0);
    if (race === ORC) skull(m, 10, 12);
    for (const [x, y] of [[4, 9], [18, 9], [11, 3]] as const) lantern(m, x, y);
  },

  dock(c) {
    const { m, race } = c;
    const id = race === DWARF ? 'peaks' : 'plank';
    // Boards on piles, drawn from above.
    m.rect(1, 0, 14, 5, id, 2);
    for (let y = 0; y < 5; y++) for (let x = 1; x < 15; x++) if (x % 3 === 0) m.dot(x, y, id, 1);
    m.rect(1, 4, 14, 1, id, 4);
    for (const x of [1, 14]) m.rect(x, -2, 1, 3, 'timber', 1);
    STYLES[race].shell(c, 4, 9, 4 + 3, 6);
    STYLES[race].door(c, 7, 3, 5);
    barrel(m, 0, 4);
    // Nets and fish hung to dry.
    pole(m, 14, 3, 8, 'timber');
    for (let k = 0; k < 3; k++) m.dot(15, 9 - k * 2, 'scaleBlue', 4);
    fence(m, -1, 0, 4, 'timber');
    lantern(m, 13, 9);
  },

  tower(c) {
    c.flag = tower(c.m, c.race, c.look, c.cloth);
  },
};

/** Everything a building goes through before and after its good years. */
function age(m: Mason, phase: number, type: number, race: number): void {
  if (phase === PHASE.low || phase === PHASE.high) halfBuilt(m, phase === PHASE.high, type === BUILDING.hearth || type === BUILDING.market);
  if (phase === PHASE.renewed) scaffold(m);
  if (phase === PHASE.worn) wear(m);
  if (phase === PHASE.ruin) ruin(m, race === DWARF);
}

/** `look` 0..2, `cloth` in the color of the kingdom, `phase` from PHASE. */
export function drawBuilding(type: number, race: number, look: number, variant: number, cloth: Ramp, phase: number = PHASE.whole): BuildingImage & Pick<Site, 'smoke' | 'flag'> {
  const { key, w, h } = BUILDINGS[type];
  const stands = phase >= PHASE.whole && phase !== PHASE.ruin;
  if (key === 'wall' || key === 'gate') {
    const image = key === 'wall' ? drawWall(race, look, variant, phase, type) : drawGate(race, look, variant, phase, type, cloth, (m) => age(m, phase, type, race));
    return { ...image, lights: stands ? image.lights : [], smoke: null, flag: null };
  }
  const m = new Mason(w * 8, h * 8, variant);
  const site: Site = { m, race, look, cloth, seed: hash2(variant, type, 5), smoke: null, flag: null };
  if (phase === PHASE.staked) stakeOut(m);
  else PLANS[key](site);
  age(m, phase, type, race);
  // What is under construction or broken has no hearth to smoke.
  const alive = phase === PHASE.whole || phase === PHASE.renewed;
  const image = m.finish();
  return { ...image, lights: stands ? image.lights : [], smoke: alive ? site.smoke : null, flag: alive ? site.flag : null };
}
