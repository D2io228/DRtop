import type { AsciiFrame } from '../ascii';

/** Two clasped hands over a seal: agreements between kingdoms. */
export const pact: AsciiFrame = {
  primary: 'linen',
  secondary: 'danger',
  rows: [
    '................',
    '..44444444444...',
    '.4344444444434..',
    '.33.4444444433..',
    '....4322234444..',
    '....4444444444..',
    '....4322222344..',
    '....4444444444..',
    '....43222344....',
    '....4444444.DD..',
    '....444444.DEDC.',
    '....33444.CDDDCB',
    '.33333344..CDCB.',
    '.3444444...CBCB.',
    '..333333...C..B.',
    '................',
  ],
};

/** Two hearts, one behind the other: a wedding. */
export const heart: AsciiFrame = {
  primary: 'danger',
  secondary: 'gold',
  rows: [
    '................',
    '................',
    '................',
    '........DD..DD..',
    '.......DEEDDEDC.',
    '..333.33DDDDDDC.',
    '.35443443DDDDDC.',
    '.354444443DDDC..',
    '.344444443DDC...',
    '.344444442CC....',
    '..3444442.C.....',
    '...34442........',
    '....342.........',
    '.....2..........',
    '................',
    '................',
  ],
};

/** A wreath of leaves: a name that has been earned. */
export const laurel: AsciiFrame = {
  primary: 'gold',
  secondary: 'grassland',
  rows: [
    '................',
    '...DD......DD...',
    '..DEC......CED..',
    '..DC........CD..',
    '.DD....33....DD.',
    '.EDC..3443..CDE.',
    '.DC.33344333.CD.',
    '.DD..344443..DD.',
    '.CED..3443..DEC.',
    '..DC.334433.CD..',
    '..CDD.3..3.DDC..',
    '...CEDC..CDEC...',
    '....CDDCCDDC....',
    '......CBBC......',
    '.......BB.......',
    '................',
  ],
};
