import type { AsciiFrame } from '../ascii';

/** Houses, cities and what they are made of. */

export const house: AsciiFrame = {
  primary: 'roofRed',
  secondary: 'plaster',
  swap: 'timber',
  rows: [
    '................',
    '..........33....',
    '......55..32....',
    '.....5444.32....',
    '....5443444.....',
    '...544344444....',
    '..54434443444...',
    '.5443444344432..',
    '.3344443444322..',
    '..DDDDDDDDDD....',
    '..DEDxxDDklD....',
    '..DDDwxDDklC....',
    '..DDDDDDDklC....',
    '..CDDDDDDklC....',
    '..kkkkkkkkkk....',
    '................',
  ],
};

export const crown: AsciiFrame = {
  primary: 'gold',
  secondary: 'danger',
  rows: [
    '................',
    '................',
    '.......44.......',
    '..4....43....4..',
    '..34..4433..43..',
    '..343.4433.433..',
    '..34433443433...',
    '..3444334433332.',
    '..3444433333322.',
    '..344443333332..',
    '..333333333322..',
    '..34DD3443DD32..',
    '..333333333322..',
    '..222222222222..',
    '................',
    '................',
  ],
};

export const book: AsciiFrame = {
  primary: 'bone',
  secondary: 'danger',
  swap: 'gold',
  rows: [
    '................',
    '................',
    '..4444....4443..',
    '.C44444..444433C',
    '.C4DDD4444DDD43C',
    '.C4444434444443C',
    '.C4DDD4344DDD43C',
    '.C4444434444443C',
    '.C4DDD4344DDD43C',
    '.C4444434444443C',
    '.C4444434444443C',
    '.C3333323333333C',
    '.CCCCCCCkCCCCCCC',
    '..BBBBB.k.BBBBB.',
    '........k.......',
    '................',
  ],
};
