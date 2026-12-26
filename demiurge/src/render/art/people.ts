import { FIRST_RACE, RACES, type RaceKey, type RampId } from '../../engine/config';
import { bakeChars, type Dab, type PixelImage } from '../ascii';
import { HIGHLIGHT_PIXEL, INK_PIXEL, kingdomRamp, mixRamp, ramp, type Ramp } from '../Palette';
import { FRAME, FRAMES, flip, lean, squash, turn } from './poses';

/** Frames only people have, after the common ones: tool raised, tool brought down, arm stretched out. */
export const WORK = { raise: FRAMES, strike: FRAMES + 1, aim: FRAMES + 2 } as const;
export const PERSON_FRAMES = FRAMES + 3;
/** Grown, young, grey. */
export const AGES = 3;

type Rows = readonly string[];

/**
 * Bodies facing right, without arms.
 *   s,S,t skin · h,H,J hair · c,C,d cloth in the color of the kingdom · l,L leather · b boots · g gold
 *   x eye · w tusk
 */
interface Figure {
  readonly head: Rows;
  readonly torso: Rows;
  readonly stand: Rows;
  /** Legs far apart and close together. */
  readonly wide: Rows;
  readonly close: Rows;
  /** Columns of the shoulders and the row of the torso they are in. */
  readonly front: number;
  readonly back: number;
  /** Bare arms instead of sleeves. */
  readonly bare?: true;
}

const FIGURES: Record<RaceKey, { male: Figure; female: Figure; child: Figure }> = {
  human: {
    male: {
      head: ['.hHHh.', 'hHHHss', 'hHssxs', '.hsss.'],
      torso: ['.dcCc.', '.dcCc.', '.dlgc.'],
      stand: ['.l.L..', '.b.b..'], wide: ['.l..L.', 'b...b.'], close: ['..lL..', '..bb..'],
      front: 5, back: 0,
    },
    female: {
      head: ['.hHHh.', 'hHJHss', 'hHssxs', 'hHsss.'],
      torso: ['hHcCc.', '.dcCc.', 'dcccCc'],
      stand: ['.d.c..', '.b.b..'], wide: ['.dccc.', 'b...b.'], close: ['.dcc..', '..bb..'],
      front: 5, back: 0,
    },
    child: {
      head: ['.hHh..', 'hHsss.', 'hssxs.'],
      torso: ['.dcC..'],
      stand: ['.lLL..', '.b.b..'], wide: ['.lLL..', 'b...b.'], close: ['.lLL..', '..b...'],
      front: 4, back: 0,
    },
  },
  elf: {
    male: {
      head: ['.hJJh.', 'sHJss.', 'hssxs.', 'hHsss.'],
      torso: ['hdCc..', '.dCc..', '.dgc..', '.dcc..'],
      stand: ['.l.L..', '.l.L..', '.b.b..'], wide: ['.l.L..', '.l..L.', 'b...b.'], close: ['..lL..', '..lL..', '..bb..'],
      front: 4, back: 0,
    },
    female: {
      head: ['.hJJh.', 'sHJss.', 'hssxs.', 'hHsss.'],
      torso: ['hHCc..', 'hHCc..', 'hdgc..', '.dcCc.'],
      stand: ['.dcCc.', '.dccc.', '.b..b.'], wide: ['.dcCc.', 'dccccc', 'b...b.'], close: ['.dcCc.', '.dcc..', '..bb..'],
      front: 4, back: 0,
    },
    child: {
      head: ['.hJh..', 'sHss..', 'hsxs..'],
      torso: ['.dC...', '.dcc..'],
      stand: ['.lLL..', '.b.b..'], wide: ['.lLL..', 'b...b.'], close: ['.lLL..', '..b...'],
      front: 4, back: 0,
    },
  },
  dwarf: {
    male: {
      head: ['..hHHh.', '.hHHsss', '.hHssxs', '.ChJJJJ'],
      torso: ['dcChJJJ', 'dccCHJC', '.dlLgl.'],
      stand: ['.bb.bb.'], wide: ['bb...bb'], close: ['..bbb..'],
      front: 7, back: 0,
    },
    female: {
      head: ['..hHHh.', '.hHJsss', '.hHssxs', '.HJssss'],
      torso: ['dHJCCCc', 'dHccCCc', '.dcccCc'],
      stand: ['.bb.bb.'], wide: ['bb...bb'], close: ['..bbb..'],
      front: 7, back: 0,
    },
    child: {
      head: ['..hHh..', '.hHsss.', '.hsxss.'],
      torso: ['.ddcc..'],
      stand: ['.b..b..'], wide: ['b...b..'], close: ['..bb...'],
      front: 5, back: 0,
    },
  },
  orc: {
    male: {
      head: ['...hhH...', '..hsSSss.', '..tssxsS.', '..tswssw.'],
      torso: ['.SSdcCsS.', 'tSsdccCsS', 'ts.lLLl.s', '...dccC..'],
      stand: ['..tt.ss..', '..bb.bb..'], wide: ['.tt...ss.', '.bb...bb.'], close: ['...tss...', '...bbb...'],
      front: 8, back: 0, bare: true,
    },
    female: {
      head: ['...hHH...', '..hHsSs..', '..hHssxs.', '..h.tsws.'],
      torso: ['.hSdcCs..', '.tsdcCsS.', '.t.lLLc..', '..dccCCc.'],
      stand: ['..dcccc..', '..bb.bb..'], wide: ['..dccccc.', '.bb...bb.'], close: ['...dccc..', '...bbb...'],
      front: 7, back: 1, bare: true,
    },
    child: {
      head: ['...hH....', '..hsSs...', '..tsxs...'],
      torso: ['..tdcs...', '..ddcc...'],
      stand: ['..t..s...'], wide: ['.t...s...'], close: ['...ts....'],
      front: 6, back: 1, bare: true,
    },
  },
};

/** `age` 0 grown, 1 young, 2 grey. */
export const figureOf = (race: RaceKey, age: number, female: boolean): Figure => FIGURES[race][age === 1 ? 'child' : female ? 'female' : 'male'];

/** Room for lifted arms on every side. */
export const PAD = 2;
/** Where a hand is, relative to the shoulder: from the sleeve to the fingers. */
type Reach = readonly [upper: readonly [number, number], hand: readonly [number, number]];
const ARM = {
  down: [[0, 0], [0, 1]],
  fore: [[0, 0], [1, 1]],
  behind: [[0, 0], [-1, 1]],
  bent: [[0, 0], [0, -1]],
  up: [[0, -1], [1, -2]],
  low: [[0, 0], [1, 1]],
  out: [[0, 0], [1, 0]],
} as const satisfies Record<string, Reach>;
type Pose = keyof typeof ARM;

export function compose(figure: Figure, legs: Rows, front: Pose, back: Pose): Rows {
  const w = figure.head[0].length + PAD * 2;
  const rows: string[][] = [];
  for (let k = 0; k < PAD; k++) rows.push(Array.from({ length: w }, () => '.'));
  for (const part of [figure.head, figure.torso, legs]) for (const row of part) rows.push([...`..${row}..`]);
  const top = PAD + figure.head.length;
  const draw = (column: number, pose: Pose, far: boolean): void => {
    const [upper, hand] = ARM[pose];
    const sleeve = figure.bare ? (far ? 't' : 'S') : far ? 'd' : 'C';
    const fingers = far ? 't' : 's';
    const y = Math.min(top + upper[1], rows.length - 1);
    if (rows[y][PAD + column + upper[0]] === '.' || !far) rows[y][PAD + column + upper[0]] = sleeve;
    const hy = Math.min(top + hand[1], rows.length - 1);
    if (rows[hy][PAD + column + hand[0]] === '.' || !far) rows[hy][PAD + column + hand[0]] = fingers;
  };
  draw(figure.back, back, true);
  draw(figure.front, front, false);
  return rows.map((row) => row.join(''));
}

const shut = (rows: Rows): Rows => rows.map((row) => row.replace(/x/g, 't'));

/** All frames of a figure as character maps, facing right. */
export function personFrames(race: RaceKey, age: number, female: boolean): Rows[] {
  const f = figureOf(race, age, female);
  const above = PAD + f.head.length + f.torso.length;
  const idle = compose(f, f.stand, 'down', 'down');
  const walk = [
    compose(f, f.wide, 'fore', 'behind'), compose(f, f.close, 'down', 'down'),
    compose(f, f.wide, 'down', 'down'), compose(f, f.close, 'down', 'down'),
  ];
  const asleep = shut(idle);
  const side = turn(asleep);
  const frames: Rows[] = [];
  frames[FRAME.idle] = idle;
  frames[FRAME.breathe] = squash(idle, above);
  for (let k = 0; k < 4; k++) {
    frames[FRAME.walk + k] = walk[k];
    frames[FRAME.run + k] = lean(walk[k], above);
  }
  frames[FRAME.eat] = compose(f, f.stand, 'fore', 'down');
  frames[FRAME.eat + 1] = compose(f, f.stand, 'bent', 'down');
  frames[FRAME.sleep] = side;
  frames[FRAME.tipped] = turn(idle);
  frames[FRAME.upside] = flip(idle);
  frames[FRAME.fallen] = flip(side);
  frames[WORK.raise] = compose(f, f.stand, 'up', 'down');
  frames[WORK.strike] = compose(f, f.wide, 'low', 'behind');
  frames[WORK.aim] = compose(f, f.stand, 'out', 'bent');
  return frames;
}

/** Share of the color of sickness in the skin of somebody who has a fever. */
const PALLOR = 0.8;
/** Undyed cloth of those without a kingdom. */
const LINEN = 'linen';

/** Skin and hair of a variant; `color` 0 = undyed, n = kingdom color n - 1; `sick` = with a fever. */
export function paletteOf(kind: number, variant: number, age: number, color: number, sick: boolean): (char: string) => Dab | null {
  const race = RACES[kind - FIRST_RACE];
  const healthy = ramp(race.skins[variant % race.skins.length]);
  const skin = sick ? mixRamp(healthy, ramp('skinSick'), PALLOR) : healthy;
  const hair = ramp(age === 2 ? 'hairSilver' : race.hairs[Math.floor(variant / race.skins.length) % race.hairs.length]);
  const cloth = color === 0 ? ramp(LINEN) : kingdomRamp(color - 1);
  const of = (from: Ramp, step: number): Dab => ({ color: from.pixels[step], outline: from.pixels[0] });
  const plain = (id: RampId, step: number): Dab => of(ramp(id), step);
  const table: Record<string, Dab> = {
    t: of(skin, 1), s: of(skin, 2), S: of(skin, 3),
    h: of(hair, 1), H: of(hair, 2), J: of(hair, 3),
    d: of(cloth, 1), c: of(cloth, 2), C: of(cloth, 3),
    l: plain('leather', 1), L: plain('leather', 2), b: plain('leather', 0), g: plain('gold', 3),
    x: { color: INK_PIXEL, outline: skin.pixels[0] }, w: { color: HIGHLIGHT_PIXEL, outline: skin.pixels[0] },
  };
  return (char) => {
    if (char === '.') return null;
    const dab = table[char];
    if (!dab) throw new Error(`Figures do not know the character '${char}'`);
    return dab;
  };
}

/** Pixels of the hand, of the back between the shoulders and of the upper left corner of the head, counted from the feet, facing right. */
export interface Joints {
  readonly hand: readonly [number, number];
  readonly back: readonly [number, number];
  readonly head: readonly [number, number];
}

const HANDS: Partial<Record<number, Pose>> = { [WORK.raise]: 'up', [WORK.strike]: 'low', [WORK.aim]: 'out', [FRAME.eat]: 'fore', [FRAME.eat + 1]: 'bent' };

export function jointsOf(race: RaceKey, age: number, female: boolean, frame: number): Joints {
  const { male } = FIGURES[race];
  const f = figureOf(race, age, female);
  const reach = ARM[HANDS[frame] ?? 'down'][1];
  const middle = Math.floor(male.head[0].length / 2);
  const shoulder = -f.torso.length - f.stand.length;
  const running = frame >= FRAME.run && frame < FRAME.run + 4;
  const crown = shoulder - f.head.length + (frame === FRAME.breathe ? 1 : 0);
  return { hand: [f.front + reach[0] - middle, shoulder + reach[1]], back: [f.back - middle, shoulder], head: [(running ? 1 : 0) - middle, crown] };
}

export function bakePerson(rows: Rows, dabs: (char: string) => Dab | null): PixelImage {
  return bakeChars(rows, 1, dabs);
}

/** Column of the feet's middle in the standing frames, counted from the left edge of the baked image. */
export const personAnchor = (race: RaceKey): number => FIGURES[race].male.head[0].length / 2 + PAD + 1;
