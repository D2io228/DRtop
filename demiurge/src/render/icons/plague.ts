import type { AsciiFrame } from '../ascii';

/** The mask of a plague doctor. */
export const plague: AsciiFrame = {
  primary: 'success',
  secondary: 'bone',
  swap: 'furDark',
  rows: [
    '................',
    '....kkkkkkk.....',
    '...klllllllk....',
    '..klmmmmmmmlk...',
    '.kkkkkkkkkkkkk..',
    '....CDDDDDC.....',
    '...CDDkkDDDC....',
    '...CDk45kDDDC...',
    '...CDk34kDDDDC..',
    '...CDDkkDDDDDDC.',
    '...BCDDDDCCCDDDC',
    '....BCDDCB..BCDD',
    '....BBCCB.....BC',
    '...kkBBBkk......',
    '..klmkkkmlk.....',
    '..kkkkkkkkk.....',
  ],
};

/** A hand out of the ground. */
export const undead: AsciiFrame = {
  primary: 'soil',
  secondary: 'skinDead',
  swap: 'success',
  rows: [
    '................',
    '......D..D......',
    '...D..D..D.D....',
    '...DC.DC.DCD....',
    '...DC.DC.DCDC...',
    '...CDCDCCDCDC...',
    '....CDDDDDDDC...',
    '.D..CDDDDDDDB...',
    '.CD.CDDEDDDCB...',
    '..CDDDDDDDCB....',
    '...CDDDDDCB.....',
    '....BCDDDB......',
    '....BCDDCB..4...',
    '.4.34BDDB434....',
    '4343434443343434',
    '3323332333233323',
  ],
};
