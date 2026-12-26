import { RACES, type RaceKey } from '../../engine/config';
import type { Dab } from '../ascii';
import { ramp, type Ramp } from '../Palette';
import { compose, figureOf, PAD, PERSON_FRAMES, WORK } from './people';
import { FRAME, flip, lean, squash, turn } from './poses';

type Rows = readonly string[];

/** What is left of a head: a bare skull, or thin hair over dead skin. */
const HAIR = /[hHJ]/g;
const CLOTH = /[cCdlLg]/g;

/**
 * Takes the living apart. Flesh: cloth hangs in rags and shows what is under it. Bones: a skull,
 * ribs with the night between them, and legs like sticks.
 *   r,R bone · k the dark inside · x eyes that burn
 */
function decay(part: 'head' | 'torso' | 'legs', rows: Rows, bones: boolean): Rows {
  if (!bones) {
    if (part === 'head') return rows.map((row, y) => (y === 0 ? row.replace(/H/g, 's') : row.replace(/J/g, 't')));
    return rows.map((row, y) => row.replace(CLOTH, (char, x: number) => ((x * 5 + y * 3) % 7 === 0 ? (part === 'legs' ? 's' : 'k') : (x + y * 2) % 5 === 0 ? 't' : char)));
  }
  // Skull: hair is gone, the eye lies in a dark hollow, and the jaw is narrower than the head.
  if (part === 'head') return rows.map((row, y) => {
    const bare = row.replace(HAIR, (char) => (char === 'h' ? 'r' : 'R')).replace(/[sSt]/g, 'R').replace(/[Cw]/g, '.').replace(/Rx/g, 'kx');
    return y === rows.length - 1 ? bare.replace(/R(?=R)/g, 'r').replace(/[rR](?=\.*$)/, 'k') : bare;
  });
  // Ribs with nothing between them, on one long spine.
  if (part === 'torso') return rows.map((row, y) => {
    const [from, to] = [row.search(/[^.]/), row.replace(/\.+$/, '').length - 1];
    const spine = Math.floor((from + to) / 2);
    return [...row].map((char, x) => (char === '.' ? '.' : y % 2 === 0 ? (x === from || x === to ? 'r' : 'R') : x === spine ? 'r' : 'k')).join('');
  });
  return rows.map((row) => row.replace(/[^.]+/g, (bones) => `${'k'.repeat(Math.max(0, bones.length - 1))}r`));
}

/** All frames of somebody who has died before, in the order of the living: they walk bent, with both arms before them. */
export function risenFrames(race: RaceKey, female: boolean, bones: boolean): Rows[] {
  const living = figureOf(race, 0, female);
  const legs = (rows: Rows): Rows => decay('legs', rows, bones);
  const f = { ...living, bare: true as const, head: decay('head', living.head, bones), torso: decay('torso', living.torso, bones) };
  const above = PAD + f.head.length + f.torso.length;
  const flesh = (rows: Rows): Rows => (bones ? rows.map((row) => row.replace(/[sS]/g, 'R').replace(/t/g, 'r')) : rows);
  const pose = (stand: Rows, front: Parameters<typeof compose>[2], back: Parameters<typeof compose>[3]): Rows => flesh(compose(f, legs(stand), front, back));
  const idle = lean(pose(f.stand, 'out', 'out'), above);
  const walk = [pose(f.wide, 'out', 'out'), pose(f.close, 'out', 'fore'), pose(f.wide, 'fore', 'out'), pose(f.close, 'out', 'out')].map((rows) => lean(rows, above));
  const side = turn(pose(f.stand, 'down', 'down'));
  const frames: Rows[] = Array.from({ length: PERSON_FRAMES }, () => idle);
  frames[FRAME.breathe] = squash(idle, above);
  for (let k = 0; k < 4; k++) frames[FRAME.walk + k] = frames[FRAME.run + k] = walk[k];
  frames[FRAME.sleep] = lean(pose(f.stand, 'up', 'up'), above);
  frames[FRAME.tipped] = side;
  frames[FRAME.upside] = flip(idle);
  frames[FRAME.fallen] = flip(side);
  frames[WORK.raise] = lean(pose(f.stand, 'up', 'out'), above);
  frames[WORK.strike] = lean(pose(f.wide, 'low', 'low'), above);
  return frames;
}

/** Cold skin, rags without a color, and a green light where the eyes were. */
export function risenPalette(race: number): (char: string) => Dab | null {
  const of = (from: Ramp, step: number): Dab => ({ color: from.pixels[step], outline: from.pixels[0] });
  const [skin, rags, hair, bone, light] = [ramp(RACES[race].key === 'orc' ? 'skinMire' : 'skinDead'), ramp('furDark'), ramp('furGrey'), ramp('bone'), ramp('success')];
  const table: Record<string, Dab> = {
    t: of(skin, 1), s: of(skin, 2), S: of(skin, 3), h: of(hair, 0), H: of(hair, 1), J: of(hair, 2),
    d: of(rags, 1), c: of(rags, 2), C: of(rags, 3), l: of(rags, 0), L: of(rags, 1), b: of(rags, 0), g: of(rags, 2),
    r: of(bone, 2), R: of(bone, 3), k: { color: rags.pixels[0], outline: rags.pixels[0] }, w: of(bone, 4),
    x: { color: light.pixels[4], outline: skin.pixels[0] },
  };
  return (char) => {
    if (char === '.') return null;
    const dab = table[char];
    if (!dab) throw new Error(`The dead do not know the character '${char}'`);
    return dab;
  };
}
