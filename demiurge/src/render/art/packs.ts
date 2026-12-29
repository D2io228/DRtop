import { GOODS, type RampId } from '../../engine/config';
import { bakeChars, type Dab, type PixelImage } from '../ascii';
import { INK_PIXEL, ramp, type Ramp } from '../Palette';
import { squash } from './poses';

type Rows = readonly string[];

/** An animal that carries: '1'-'5' its coat, 'A'-'E' mane, tail, muzzle and horns, 'n'-'p' the wood of a cart. */
interface Beast {
  readonly secondary: RampId;
  readonly coats: readonly [RampId, RampId, RampId];
  readonly body: Rows;
  readonly stand: Rows;
  readonly walk: readonly [Rows, Rows, Rows, Rows];
  /** Column and row of the body where the load lies. */
  readonly back: readonly [x: number, y: number];
}

/** Mules for people who like to get there, oxen for people who like to get there with everything. */
export const BEAST = { mule: 0, ox: 1, horse: 2, cart: 3 } as const;
const BEASTS: readonly Beast[] = [
  {
    secondary: 'skinDark',
    coats: ['furBrown', 'furFawn', 'furGrey'],
    body: [
      '..........4..4',
      '..........34.3',
      '.........C444.',
      '........CB4x44',
      '........B34443',
      '.34444444433AA',
      'C3444444443...',
      'B3334444433...',
      'B.2333333.2...',
    ],
    stand: ['..3.1....3.1..', '..2.1....2.1..', '..C.B....C.B..'],
    walk: [
      ['..3..1...3..1.', '.2...1..2...1.', 'C....B.C....B.'],
      ['..3.1....3.1..', '..2.1....2.1..', '..C..B...C..B.'],
      ['...31.....31..', '...21.....21..', '...CB.....CB..'],
      ['..1..3...1..3.', '..1..2...1..2.', '.B...C..B...C.'],
    ],
    back: [2, 2],
  },
  {
    secondary: 'bone',
    coats: ['furDark', 'furBrown', 'furWolf'],
    body: [
      '..........D...D',
      '..........DC.CD',
      '........4444CC.',
      '..34444454444x.',
      '.34444444444444',
      '334444444443345',
      '3.3444444332.43',
      '2.23333333.....',
    ],
    stand: ['..3..1...3..1..', '..2..1...2..1..'],
    walk: [
      ['.33..1..33..1..', '.2....1.2....1.'],
      ['..3..1...3..1..', '..2..1...2..1..'],
      ['...3.1....3.1..', '...21.....21...'],
      ['..1..3...1..3..', '.1....2.1....2.'],
    ],
    back: [2, 3],
  },
  {
    secondary: 'furDark',
    coats: ['furBrown', 'furGrey', 'furFawn'],
    body: ['..........4..4.', '.........D4444.', '........DD44x44', '........DC44.33', '.34444444444...', 'D3444444443....', 'D3333444433....', 'D.23333332.....'],
    stand: ['..3.1....3.1...', '..2.1....2.1...', '..B.A....B.A...'],
    walk: [
      ['..3..1...3..1..', '.2...1..2...1..', 'B....A.B....A..'],
      ['..3.1....3.1...', '..2.1....2.1...', '..B..A...B..A..'],
      ['...31.....31...', '...21.....21...', '...BA.....BA...'],
      ['..1..3...1..3..', '..1..2...1..2..', '.A...B..A...B..'],
    ],
    back: [2, 4],
  },
  // A horse between the shafts of a cart; the load lies on the cart.
  {
    secondary: 'furDark',
    coats: ['furBrown', 'furGrey', 'furFawn'],
    body: [
      '.......................4..4.', '......................D4444.', '.....................DD44x44', '.....................DC44.33', '..............34444444444...',
      'oo..........oD3444444443....', 'ooooooooooooooooooooooo3....', 'npppppppppppn.23333332......',
    ],
    stand: ['.nnon...nnon...3.1....3.1...', '.onno...onno...2.1....2.1...', '..nn.....nn....B.A....B.A...'],
    walk: [
      ['.nonn...nonn...3..1...3..1..', '.nnon...nnon..2...1..2...1..', '..nn.....nn..B....A.B....A..'],
      ['.nnon...nnon...3.1....3.1...', '.onno...onno...2.1....2.1...', '..nn.....nn....B..A...B..A..'],
      ['.nonn...nonn....31.....31...', '.nnon...nnon....21.....21...', '..nn.....nn.....BA.....BA...'],
      ['.nnon...nnon...1..3...1..3..', '.onno...onno...1..2...1..2..', '..nn.....nn...A...B..A...B..'],
    ],
    back: [2, 2],
  },
];

/** Frames: standing, breathing, four steps. */
export const PACE = { stand: 0, breathe: 1, walk: 2 } as const;
export const BEAST_FRAMES = 6;

/** What is tied on, as wide as a back: '1'-'5' goods, 'A'-'E' wrapping, 'k'-'m' a cloth in the color of the kingdom, 'r','s' rope. */
const LOADS = {
  sacks: ['..3443..', '.234443.', '.CDDCDC.', 'BCDrDDCB', 'BCCrCDCk', 'ABCrBCBk', 'l.BB.BBl'],
  logs: ['.344344.', '23333344', 'r122r123', 's344s434', 'r233r233', 's122s12k', 'klllllmk'],
  crates: ['.4..4.4.', '.343443.', 'DEDDEDDC', 'CrCDrCDB', 'CrBCrBCk', 'BsABsABk', 'lllmmlll'],
  bare: ['........', '........', '..DDDC..', '.lCrCBl.', 'llllmmlk', 'kllllmlk', '.k.kk.k.'],
} as const satisfies Record<string, Rows>;
type LoadShape = keyof typeof LOADS;
const SHAPES: Partial<Record<(typeof GOODS)[number]['key'], LoadShape>> = { wood: 'logs', stone: 'crates', tools: 'crates', weapons: 'crates', fish: 'crates' };

export interface StableImage extends PixelImage {
  readonly ax: number;
  readonly ay: number;
}

function dabs(primary: Ramp, secondary: Ramp, cloth: Ramp): (char: string) => Dab | null {
  const rope = ramp('thatch').pixels;
  const wagon = ramp('plank').pixels;
  return (char) => {
    if (char === '.') return null;
    if (char === 'x') return { color: INK_PIXEL, outline: primary.pixels[0] };
    if (char === 'n' || char === 'o' || char === 'p') return { color: wagon[char === 'n' ? 1 : char === 'o' ? 3 : 2], outline: wagon[0] };
    if (char === 'r' || char === 's') return { color: rope[char === 'r' ? 1 : 2], outline: rope[0] };
    for (const [chars, { pixels }] of [['12345', primary], ['ABCDE', secondary]] as const) {
      const step = chars.indexOf(char);
      if (step >= 0) return { color: pixels[step], outline: pixels[0] };
    }
    const step = 'klm'.indexOf(char);
    if (step < 0) throw new Error(`Packs use '${char}'`);
    return { color: cloth.pixels[step + 1], outline: cloth.pixels[0] };
  };
}

/** The animal alone, in one of its frames. */
export function drawBeast(kind: number, coat: number, frame: number): StableImage {
  const { body, stand, walk, coats, secondary } = BEASTS[kind];
  const still = [...body, ...stand];
  const rows = frame === PACE.stand ? still : frame === PACE.breathe ? squash(still, body.length) : [...body, ...walk[frame - PACE.walk]];
  const image = bakeChars(rows, 1, dabs(ramp(coats[coat]), ramp(secondary), ramp('linen')));
  return { ...image, ax: image.w >> 1, ay: image.h - 1 };
}

/** What it carries, around the same foot as the animal; `good` below 0 = empty packs. */
export function drawPack(kind: number, good: number, cloth: Ramp): StableImage {
  const { body, stand, back: [x, y] } = BEASTS[kind];
  const shape = good < 0 ? 'bare' : SHAPES[GOODS[good].key] ?? 'sacks';
  const image = bakeChars(LOADS[shape], 1, dabs(ramp(good < 0 ? 'linen' : GOODS[good].ramp), ramp(shape === 'crates' ? 'plank' : 'linen'), cloth));
  const width = body[0].length + 2;
  // The top of a load stands three rows above the back.
  return { ...image, ax: (width >> 1) - x, ay: body.length + stand.length + 1 - (y - 3) };
}

/** Which animal goes with which people, or with a VEHICLE. */
export const beastOf = (raceKey: string, vehicle = 0): number => (vehicle > 0 ? BEAST.ox + vehicle : raceKey === 'orc' || raceKey === 'dwarf' ? BEAST.ox : BEAST.mule);
export const BEAST_KINDS = BEASTS.length;
export const BEAST_COATS = 3;
