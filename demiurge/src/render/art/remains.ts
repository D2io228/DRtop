import { bakeChars, type Dab, type PixelImage } from '../ascii';
import { ramp, type Ramp } from '../Palette';

/**
 * What a battle leaves in the grass: '1'-'5' earth, 'A'-'E' steel, 'a'-'e' stone, 'p'-'t' wood,
 * 'k'-'m' the color of a kingdom, 'x' darkness.
 */
const ART: ReadonlyArray<readonly string[]> = [
  // A round shield, flat on the ground.
  ['..CDDDC..', '.DmmmmlC.', 'DmmlEllkC', 'ClmlDklkB', '.BlkkkkB.', '..BBBBB..'],
  // The same with a notch, leaning on a stone.
  ['...CDDC..', '..DmmmlC.', '.DmlExxC.', '.ClmlkxB.', 'dCllkkB..', 'cbBBBBa..'],
  // A broken spear.
  ['..........DE', '.....p..rCD.', '....s.qr....', '..rs........', 'qr..........'],
  // A helmet.
  ['..DE..', '.CDED.', 'BCDDDC', 'BCxCxC', '.Bx.x.'],
  // A sword that was not taken home.
  ['..r..', '..q..', 'BDEDB', '..E..', '..D..', '..D..', '..C..', '.231.'],
  // Two arrows in the ground.
  ['e.......', '.r...e..', '.r..r...', '..r.r...', '..r..r..', '..2..21.'],
  // A torn banner on a leaning pole.
  ['.D.........', '.rmmm.l....', '.rmmmmmll..', '..rmmmlml..', '..rllmll.k.', '..rkl.lk...', '...r.k.....', '...r.......', '...r.......', '....q......', '...231.....'],
];
/** A mound with stones around it, and a sword at its head: here lie those who did not go home. */
const MOUND = [
  '.......r.......',
  '.....CDEDC.....',
  '.......E.......',
  '.......D.......',
  '....34.D443....',
  '..23443C34432..',
  '.d3343343343de.',
  'cdb23332333cdcb',
  '.ba1cd112cdaba.',
  '....ab...ab....',
];

export const REMAINS = ART.length;

const RAMPS: ReadonlyArray<readonly [chars: string, ramp: Ramp]> = [
  ['12345', ramp('soil')], ['ABCDE', ramp('steel')], ['abcde', ramp('rock')], ['pqrst', ramp('timber')],
];

function bake(rows: readonly string[], cloth: Ramp): PixelImage {
  return bakeChars(rows, 1, (char): Dab | null => {
    if (char === '.') return null;
    if (char === 'x') return { color: ramp('night').pixels[0], outline: ramp('steel').pixels[0] };
    const own = 'klm'.indexOf(char);
    if (own >= 0) return { color: cloth.pixels[own + 1], outline: cloth.pixels[0] };
    for (const [chars, { pixels }] of RAMPS) {
      const step = chars.indexOf(char);
      if (step >= 0) return { color: pixels[step], outline: pixels[0] };
    }
    throw new Error(`Remains use '${char}'`);
  });
}

export const drawRemains = (kind: number, cloth: Ramp): PixelImage => bake(ART[kind], cloth);
export const drawMound = (): PixelImage => bake(MOUND, ramp('linen'));
