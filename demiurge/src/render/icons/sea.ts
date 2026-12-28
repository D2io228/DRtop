import type { AsciiFrame } from '../ascii';

/** What swims. */

export const boat: AsciiFrame = {
  primary: 'wool',
  secondary: 'timber',
  swap: 'shallow',
  rows: [
    '................',
    '.......E........',
    '.......D55......',
    '.....4.D444.....',
    '....44.D4443....',
    '....44.D44443...',
    '...444.D44443...',
    '...443.D44432...',
    '..4433.D44332...',
    '.......D........',
    '.E.....D......E.',
    '.EEDDDDDDDDDDDD.',
    '..DDDCCDDDCCDC..',
    '..lCCCCCCCCCCl..',
    '.lklllkkllkklkl.',
    '................',
  ],
};

/** A wall of water that is about to fall over, with a white crest. */
export const greatWave: AsciiFrame = {
  primary: 'shallow',
  secondary: 'foam',
  rows: [
    '................',
    '.....EEEE.......',
    '...EEDDEEEE.....',
    '..E5544DDDEE....',
    '..544333CCDEE...',
    '.544332..CCDE...',
    '.54332....CD.E..',
    '544332.....D....',
    '543322......E...',
    '543322..........',
    '5433221.........',
    '54332211......12',
    '5443322211111223',
    '.443332222222233',
    '..44333333333344',
    '................',
  ],
};
