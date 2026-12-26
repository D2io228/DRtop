import type { RampId } from '../../../engine/config';
import { hash01 } from '../../../engine/Rng';
import { PHASE } from '../../../world/Building';
import { ramp, type Ramp } from '../../Palette';
import type { BuildingImage } from './Mason';
import { moved } from './lights';
import { Mason } from './Mason';
import { banner, pole, skull, stakes } from './props';
import { ashlar, blocks, boards, grain, hides, leaves, logs, plain, shingles, straw, tiles } from './textures';

/** Sides on which a piece goes on: as in `World` of the walls, north, east, south, west. */
export const JOINT = { north: 1, east: 2, south: 4, west: 8 } as const;
const HUMAN = 0;
const ELF = 1;
const DWARF = 2;

/** One pixel of a surface: ramp and step. */
type Paint = readonly [id: RampId, step: number];

/** What a wall is made of, seen as columns that rise from the ground. */
interface Stuff {
  /** Half the thickness in pixels. */
  readonly half: number;
  /** Height at a place; `along` runs along the wall, `off` from its middle outward. */
  high(along: number, off: number): number;
  /** The front of a column, and its top as seen from above. */
  front(along: number, z: number, high: number): Paint;
  top(along: number, off: number): Paint;
}

const roll = (a: number, b: number, salt: number): number => hash01(a, b, salt);
/** Battlements: two pixels up, two down, along the outer edges. */
const merlon = (along: number, off: number, half: number): boolean => Math.abs(off) >= half - 1 && (along & 3) < 2;

/** Logs side by side, sharpened at the top. */
const palisade = (wood: RampId, tip: RampId, high: number, ragged: number): Stuff => ({
  half: 1,
  high: (along) => high + ((along & 1) === 0 ? 1 : 0) + Math.floor(roll(along >> 1, 3, 811) * ragged),
  front: (along, z, h) => (z >= h - 2 ? [tip, (along & 1) === 0 ? 4 : 3] : z === 4 ? ['linen', 2] : [wood, (along & 1) === 0 ? 3 : 1]),
  top: (along, off) => ((along & 1) === 0 ? [tip, off < 0 ? 4 : 3] : [wood, off < 0 ? 1 : 0]),
});

const masonry = (id: RampId, cap: RampId, high: number, crown: boolean, band: RampId | null): Stuff => ({
  half: 2,
  high: (along, off) => high + (crown && merlon(along, off, 2) ? 2 : 0),
  front: (along, z, h) => {
    if (band && z === high - 2) return [band, along % 3 === 0 ? 4 : 3];
    if (z >= h - 1) return [cap, 4];
    const course = Math.floor(z / 3);
    const joint = z % 3 === 0 || (along + (course & 1) * 3) % 6 === 0;
    return [id, joint ? 1 : roll((along + (course & 1) * 3) / 6 | 0, course, 823) > 0.55 ? 3 : 2];
  },
  top: (along, off) => (crown && merlon(along, off, 2) ? [cap, 4] : [cap, off < 0 ? 2 : 3]),
});

/** A wall with a little roof over the walk of the guards. */
const roofed = (id: RampId, roof: RampId, high: number): Stuff => ({
  half: 2,
  high: (_along, off) => high + 2 - Math.abs(off + 0.5),
  front: (along, z) => {
    if (z >= high) return [roof, (along & 1) === 0 ? 2 : 3];
    if (z === high - 1) return ['timber', 1];
    if ((along & 7) === 4 && z > high - 6 && z < high - 2) return ['night', 1];
    const course = z >> 1;
    return [id, z % 2 === 0 && roll(along >> 2, course, 829) > 0.3 ? 2 : (along + (course & 1) * 2) % 4 === 0 ? 1 : 3];
  },
  top: (along, off) => [roof, off >= 0 ? (along & 1) + 3 : (along & 1) + 1],
});

/** A living hedge, thicker and brighter where it is old. */
const hedge = (leaf: RampId, stem: RampId, high: number, flower: RampId): Stuff => ({
  half: 2,
  high: (along, off) => high + Math.round(roll(along, off, 839) * 2.2) - (Math.abs(off + 0.5) > 1 ? 1 : 0),
  front: (along, z) => (z < 3 && (along & 3) === 1 ? [stem, 2] : roll(along, z, 853) > 0.94 ? [flower, 3] : [leaf, z < 2 ? 1 : 1 + Math.floor(roll(along, z, 857) * 2.6)]),
  top: (along, off) => (roll(along, off, 859) > 0.9 ? [flower, 4] : [leaf, 2 + Math.floor(roll(along, off, 863) * 2.8)]),
});

/** Boulders with stakes rammed in between. */
const spiked = (stake: RampId, tip: RampId, high: number): Stuff => ({
  half: 2,
  high: (along, off) => (Math.abs(off + 0.5) > 1 ? 3 + Math.floor(roll(along, off, 881) * 2) : (along & 3) === 1 ? high + Math.floor(roll(along >> 2, 1, 877) * 3) : (along & 3) === 2 ? high - 1 : 4 + Math.floor(roll(along, off, 881) * 2)),
  front: (along, z, h) => (z < 4 ? ['rock', roll(along >> 1, z >> 1, 883) > 0.6 ? 3 : z === 0 ? 1 : 2] : z >= h - 2 ? [tip, 4] : [stake, (along & 3) === 1 ? 3 : 1]),
  top: (along, off) => (Math.abs(off + 0.5) < 1 && ((along & 3) === 1 || (along & 3) === 2) ? [tip, (along & 3) === 1 ? 4 : 2] : ['rock', roll(along, off, 887) > 0.5 ? 3 : 2]),
});

/** By race and look. */
const STUFF: ReadonlyArray<readonly [Stuff, Stuff, Stuff]> = [
  [palisade('timber', 'plank', 8, 1.6), masonry('masonry', 'peaks', 8, true, null), roofed('masonry', 'roofRed', 9)],
  [hedge('oakLeaf', 'livingWood', 6, 'blossom'), hedge('leafRoof', 'birchBark', 8, 'glow'), masonry('marble', 'silverLeaf', 8, true, 'gold')],
  [palisade('timber', 'peaks', 7, 0), masonry('rock', 'slate', 9, true, null), masonry('rock', 'slate', 10, true, 'gold')],
  [palisade('bark', 'bone', 8, 3.4), spiked('bark', 'bone', 9), spiked('hideRed', 'iron', 11)],
];

const HALF_TILE = 4;

/** Heights over one tile of ground, 0 = nothing there. */
function lift(stuff: Stuff, joints: number, x: number, d: number, phase: number, seed: number): { h: number; along: number; off: number } | null {
  const { half } = stuff;
  const nearX = x >= HALF_TILE - half && x < HALF_TILE + half;
  const nearD = d >= HALF_TILE - half && d < HALF_TILE + half;
  const east = nearD && (x >= HALF_TILE ? (joints & JOINT.east) !== 0 : (joints & JOINT.west) !== 0);
  const north = nearX && (d >= HALF_TILE ? (joints & JOINT.north) !== 0 : (joints & JOINT.south) !== 0);
  if (!east && !north && !(nearX && nearD)) return null;
  // At a corner the run from west to east decides.
  const flat = east || (!north && nearX && nearD);
  const along = flat ? x : d;
  const off = (flat ? d : x) - HALF_TILE;
  let h = stuff.high(along, off);
  const chip = roll(x >> 1, seed, 907);
  if (phase === PHASE.low) h = Math.round(h * 0.4 + chip * 1.4);
  else if (phase === PHASE.high) h = Math.round(h * 0.72 + chip * 1.4);
  else if (phase === PHASE.worn) h = chip < 0.4 ? Math.round(h * (0.4 + chip)) : h;
  else if (phase === PHASE.ruin) h = Math.round(1 + chip * h * 0.45);
  return { h, along, off };
}

/** Lays the columns of a piece of wall from the back to the front. Only rows `from`..`to` of the ground. */
function raise(m: Mason, stuff: Stuff, joints: number, phase: number, seed: number, from = 0, to = 7, x0 = 0): void {
  for (let d = to; d >= from; d--) {
    for (let x = 0; x < 8; x++) {
      const c = lift(stuff, joints, x, d, phase, seed);
      if (!c || c.h <= 0) continue;
      for (let z = 0; z < c.h; z++) {
        const [id, step] = stuff.front(c.along, z, c.h);
        m.dot(x0 + x, d + z, id, step);
      }
      const [id, step] = stuff.top(c.along, c.off);
      m.dot(x0 + x, d + c.h, id, step);
    }
  }
}

/** Pegs and a cord where a wall will run. */
function mark(m: Mason, joints: number): void {
  const soil = ramp('soil');
  for (let d = 0; d < 8; d++) {
    for (let x = 0; x < 8; x++) {
      const c = lift(STUFF[0][1], joints, x, d, PHASE.whole, 0);
      if (c && roll(x, d, 911) > 0.25) m.put(x, d, soil, roll(x, d, 919) < 0.2 ? 1 : 2);
    }
  }
  if (joints & (JOINT.east | JOINT.west)) for (let x = joints & JOINT.west ? 0 : 3; x < (joints & JOINT.east ? 8 : 5); x++) m.dot(x, 5, 'linen', x % 3 === 0 ? 2 : 3);
  if (joints & (JOINT.north | JOINT.south)) for (let d = joints & JOINT.south ? 0 : 3; d < (joints & JOINT.north ? 8 : 5); d++) m.dot(4, d, 'linen', d % 3 === 0 ? 2 : 3);
  m.rect(4, 2, 1, 5, 'timber', 3);
  m.dot(4, 6, 'timber', 4);
}

/** Cuts off everything that would lie on top of the next piece: outlines and shadows toward a joint. */
function trim(m: Mason, image: BuildingImage, joints: number, from = 0, to = 8): BuildingImage {
  const { w, h, pixels, ax, ay, tops } = image;
  for (let py = 0; py < h; py++) {
    const y = ay - 1 - py;
    for (let px = 0; px < w; px++) {
      const x = px - ax;
      const beyond = (x < from && (joints & JOINT.west) !== 0) || (x >= to && (joints & JOINT.east) !== 0) || (y < 0 && (joints & JOINT.south) !== 0);
      const north = (joints & JOINT.north) !== 0;
      if (beyond || (north && y >= 8 && !m.has(x, y))) pixels[py * w + px] = 0;
      // The wall goes on to the north: this is not its top.
      if (pixels[py * w + px] === 0 || (north && y >= 7)) tops[py * w + px] = 0;
    }
  }
  return image;
}

export function drawWall(race: number, look: number, joints: number, phase: number, seed: number): BuildingImage {
  const m = new Mason(8, 8, seed);
  if (phase === PHASE.staked) mark(m, joints);
  else {
    raise(m, STUFF[race][look], joints, phase, seed);
    const top = lift(STUFF[race][look], joints, HALF_TILE, HALF_TILE, phase, seed);
    // A place for a torch on the walk of the guards.
    if (top) m.shines('torch', HALF_TILE, HALF_TILE + top.h);
  }
  return trim(m, m.finish(phase !== PHASE.staked), joints);
}

/** The shell of a tower: `wide` pixels, a crown of battlements or a roof. */
export function tower(m: Mason, race: number, look: number, cloth: Ramp): readonly [number, number] {
  const [x, w] = [-1, 10];
  if (race === HUMAN && look === 0) {
    for (const px of [0, 7]) m.rect(px, 0, 1, 13, 'timber', px === 0 ? 3 : 2);
    for (let k = 0; k < 6; k++) m.dot(1 + k, 2 + k, 'timber', 1);
    m.wall(x, 9, w, 5, 'plank', boards);
    m.rect(x, 14, w, 2, 'night', 1);
    m.roof(x - 1, 16, w + 2, 5, 3, ramp('thatch'), straw);
    m.shines('fire', 3, 14, 3, 2);
    pole(m, 4, 20, 5);
    return [4, 24];
  }
  if (race === HUMAN) {
    m.wall(x, 0, w, 15, 'masonry', blocks);
    m.window(4, 8, 1, 3);
    banner(m, 3, 2, 3, 5, cloth);
    m.wall(x - 1, 14, w + 2, 3, 'masonry', blocks);
    m.torch(1, 9);
    if (look === 1) {
      for (let k = 0; k < w + 2; k++) if (k % 4 < 2) m.rect(x - 1 + k, 17, 1, 2, 'peaks', k % 4 === 0 ? 4 : 3);
      pole(m, 4, 17, 8);
      return [4, 24];
    }
    m.spire(x - 1, 17, w + 2, 10, 1, ramp('roofRed'), tiles);
    m.dot(4, 27, 'gold', 4);
    pole(m, 4, 27, 5);
    return [4, 31];
  }
  if (race === ELF) {
    const bark = look === 2 ? 'marble' : 'livingWood';
    m.wall(1, 0, 6, 16, bark, look === 2 ? plain : grain);
    for (const [px, h] of [[0, 3], [7, 2]] as const) for (let y = 0; y < h; y++) m.dot(px, y, bark, px === 0 ? 3 : 1);
    m.window(3, 10, 2, 3, true);
    banner(m, 3, 3, 2, 5, cloth);
    if (look === 2) {
      m.rect(0, 15, 8, 1, 'gold', 3);
      m.spire(x, 16, w, 12, 1, ramp('silverLeaf'), leaves, 1.5);
      m.dot(4, 28, 'gold', 4);
      pole(m, 4, 28, 4, 'birchBark');
      return [4, 31];
    }
    m.balls(look === 0 ? [1, 18, 3.6, 7, 18, 3.6, 4, 21, 4] : [0, 18, 4, 8, 18, 4, 4, 22, 4.6], 'leafRoof', 0.9, 14);
    pole(m, 4, look === 0 ? 23 : 25, 5, 'livingWood');
    return [4, look === 0 ? 27 : 29];
  }
  if (race === DWARF) {
    m.wall(x - 1, 0, w + 2, 3, 'rock', ashlar);
    m.wall(x, 2, w, 13, look === 0 ? 'masonry' : 'rock', look === 0 ? blocks : ashlar);
    m.window(3, 7, 2, 3, true);
    m.wall(x - 1, 14, w + 2, 3, look === 0 ? 'timber' : 'slate', look === 0 ? logs : ashlar);
    if (look > 0) m.wall(x + 1, 17, w - 2, 3, 'slate', ashlar);
    m.torch(7, 7);
    if (look === 2) for (let k = 0; k < w + 2; k++) m.dot(x - 1 + k, 16, 'gold', k % 3 === 0 ? 4 : 2);
    banner(m, 0, 4, 2, 6, cloth);
    const roof = look === 0 ? 17 : 20;
    pole(m, 4, roof, 6, 'iron');
    return [4, roof + 5];
  }
  // A totem of the clan on a platform of stakes.
  const skin = ramp(look === 2 ? 'hideRed' : 'hide');
  m.wall(x, 0, w, 9, 'bark', logs);
  if (look > 0) m.wall(x, 0, w, 4, 'rock', ashlar);
  stakes(m, x - 1, 7, w + 2, 5);
  m.spire(1, 9, 7, 9, 2, skin, hides, 0.8);
  for (let px = 1; px < 8; px++) if (m.has(px, 12)) m.put(px, 12, cloth, px < 4 ? 4 : 2);
  skull(m, 2, 15);
  for (const px of [0, 7]) m.torch(px, 3);
  for (const side of [0, 1]) for (let k = 0; k < 4; k++) m.dot(side === 0 ? 1 - (k >> 1) : 7 + (k >> 1), 17 + k, look === 2 ? 'iron' : 'bone', side === 0 ? 4 : 2);
  pole(m, 4, 19, 6);
  return [4, 24];
}

/** Planks with iron bands, from post to post. */
const DOOR: Stuff = {
  half: 1,
  high: () => 9,
  front: (along, z, h) => (z === 2 || z === 6 ? ['steel', 2] : z === h - 1 ? ['plank', 4] : ['timber', along % 3 === 0 ? 1 : 3]),
  top: (along) => ['plank', along % 3 === 0 ? 2 : 4],
};

/** The two wings of a door in an arch, barred from inside. `rammed` = with holes that grow around the middle. */
function wings(m: Mason, look: number, rammed: boolean): void {
  for (let x = 3; x < 13; x++) {
    for (let y = 0; y < 11; y++) {
      const seam = x === 7 || x === 8;
      const away = Math.abs(x - 7.5) + Math.abs(y - 4) * 0.8;
      if (rammed && away < 1.5 + roll(x, y, 941) * 3) {
        m.dot(x, y, 'night', 1);
        continue;
      }
      if (y === 2 || y === 8) m.dot(x, y, 'steel', x % 4 === 1 ? 4 : 2);
      else if (look === 2 && !seam && (x + y) % 4 === 0) m.dot(x, y, 'gold', 2);
      else m.dot(x, y, 'timber', seam ? 0 : x % 2 === 0 ? 3 : 2);
    }
  }
  if (!rammed) m.rect(5, 5, 6, 1, 'plank', 4);
  else for (const [x, y] of [[4, 6], [10, 3], [11, 7]] as const) m.dot(x, y, 'plank', 4);
}

function lamp(m: Mason, x: number, y: number): void {
  m.dot(x, y, 'glow', 4);
  m.shines('lamp', x, y);
}

/** Posts, lintel and what goes on top of a gate two tiles wide. The opening stays free. */
function arch(m: Mason, race: number, look: number, cloth: Ramp): void {
  const post: RampId = race === HUMAN ? (look === 0 ? 'timber' : 'masonry') : race === ELF ? (look === 2 ? 'marble' : 'livingWood') : race === DWARF ? (look === 0 ? 'masonry' : 'peaks') : 'bark';
  const texture = race === ELF ? (look === 2 ? plain : grain) : look === 0 ? logs : race === DWARF ? ashlar : blocks;
  const above = 12;
  m.wall(0, 0, 3, above + 1, post, texture);
  m.wall(13, 0, 3, above + 1, post, texture);
  m.wall(0, above, 16, 4, post, texture);
  // The ceiling lies in the shade.
  for (let x = 3; x < 13; x++) m.dot(x, above - 1, 'night', 1);
  if (look > 0 && race !== DWARF) for (const x of [3, 12]) m.dot(x, above - 2, post, x === 3 ? 2 : 1);
  banner(m, 6, above - 3, 4, 5, cloth);
  if (race === HUMAN || race > DWARF) for (const x of [1, 14]) m.torch(x, 5);
  if (race === HUMAN) {
    if (look === 1) for (let x = 0; x < 16; x++) if (x % 4 < 2) m.rect(x, 16, 1, 2, 'peaks', x % 4 === 0 ? 4 : 3);
    if (look !== 1) m.roof(-1, 15, 18, 6, 3, ramp(look === 0 ? 'thatch' : 'roofRed'), look === 0 ? straw : tiles);
  } else if (race === ELF) {
    if (look === 2) {
      m.rect(0, 15, 16, 1, 'gold', 3);
      m.roof(0, 16, 16, 5, 5, ramp('silverLeaf'), shingles);
    } else m.balls([2, 16, 3.4, 8, 17.5, 4, 14, 16, 3.4], 'leafRoof', 0.9, 13);
    for (const x of [2, 13]) lamp(m, x, 8);
  } else if (race === DWARF) {
    m.wall(2, 16, 12, 3, look === 0 ? 'timber' : 'slate', look === 0 ? logs : ashlar);
    if (look === 2) for (let x = 0; x < 16; x++) m.dot(x, 15, 'gold', x % 3 === 0 ? 4 : 2);
    for (const x of [1, 14]) lamp(m, x, 8);
  } else {
    skull(m, 6, 16);
    for (const side of [0, 1]) for (let k = 0; k < 7; k++) m.dot(side === 0 ? 2 - (k >> 2) : 13 + (k >> 2), 15 + k, look === 2 ? 'iron' : 'bone', side === 0 ? 4 : 2);
  }
}

/** The post at one end of a gate that opens to the side, with a light on top. */
function post(m: Mason, race: number, look: number, d: number, high: number, cloth: Ramp | null): void {
  const stone = look > 0 && race !== ELF;
  const id: RampId = race === ELF ? (look === 2 ? 'marble' : 'livingWood') : stone ? (race === DWARF ? 'peaks' : 'masonry') : 'timber';
  m.wall(1, d, 6, high, id, stone ? blocks : race === ELF && look === 2 ? plain : grain);
  if (cloth) banner(m, 2, d + 4, 4, 6, cloth);
  m.dot(3, d + high, 'glow', 4);
  m.dot(4, d + high, 'glow', 3);
  m.dot(3, d + high + 1, 'ember', 3);
  m.shines('torch', 3, d + high, 2, 2);
}

/** One tile of a gate: half an arch two tiles wide, or a part of an opening three tiles long between two posts. */
export function drawGate(race: number, look: number, joints: number, phase: number, seed: number, cloth: Ramp, work: (m: Mason) => void): BuildingImage {
  const south = (joints & JOINT.south) !== 0;
  if (south || (joints & JOINT.north) !== 0) {
    const m = new Mason(8, 8, seed);
    const north = (joints & JOINT.north) !== 0;
    const wall = south ? JOINT.north : JOINT.south;
    const shut = phase === PHASE.shut || phase === PHASE.rammed;
    if (north && south && shut) {
      raise(m, DOOR, JOINT.north | JOINT.south, phase === PHASE.rammed ? PHASE.worn : PHASE.whole, seed);
      return trim(m, m.finish(true), JOINT.north | JOINT.south);
    }
    if (north && south) {
      // Nothing but the worn sill in the middle.
      for (const x of [3, 4]) for (let d = 0; d < 8; d++) if (roll(x, d, 929) > 0.45) m.dot(x, d, 'peaks', 1 + Math.floor(roll(x, d, 937) * 2));
      return trim(m, m.finish(false), JOINT.north | JOINT.south);
    }
    if (phase === PHASE.staked) mark(m, wall);
    else {
      const door = (from: number, to: number): void => raise(m, DOOR, JOINT.north | JOINT.south, phase === PHASE.rammed ? PHASE.worn : PHASE.whole, seed, from, to);
      if (shut && north) door(3, 7);
      raise(m, STUFF[race][look], wall, phase, seed, south ? 5 : 0, south ? 7 : 2);
      const standing = shut || phase === PHASE.whole || phase === PHASE.renewed || phase === PHASE.worn;
      if (standing) post(m, race, look, south ? 4 : 1, south ? 13 : 11, south ? cloth : null);
      if (shut && south) door(0, 3);
    }
    return trim(m, m.finish(phase !== PHASE.staked), shut ? JOINT.north | JOINT.south : wall);
  }
  const m = new Mason(16, 8, seed);
  const west = (joints & JOINT.east) !== 0;
  if (phase === PHASE.staked) for (const x of [1, 14]) m.rect(x, 1, 1, 5, 'timber', 3);
  else {
    arch(m, race, look, cloth);
    if (phase === PHASE.shut || phase === PHASE.rammed) wings(m, look, phase === PHASE.rammed);
    work(m);
  }
  const whole = m.finish(phase !== PHASE.staked);
  // Two tiles, two pictures: each half keeps its own side.
  const left = west ? 0 : whole.ax + 8;
  const right = west ? whole.ax + 8 : whole.w;
  const w = right - left;
  const pixels = new Uint32Array(w * whole.h);
  const tops = new Uint8Array(w * whole.h);
  for (let y = 0; y < whole.h; y++) {
    pixels.set(whole.pixels.subarray(y * whole.w + left, y * whole.w + right), y * w);
    tops.set(whole.tops.subarray(y * whole.w + left, y * whole.w + right), y * w);
  }
  const lights = whole.lights.filter((l) => (l.x < 8) === west);
  return { w, h: whole.h, pixels, tops, ax: west ? whole.ax : 0, ay: whole.ay, lights: west ? lights : moved(lights, 8) };
}
