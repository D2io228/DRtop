import type { AsciiFrame } from '../ascii';

/** A thermometer beside the sun. */
export const climate: AsciiFrame = {
  primary: 'gold',
  secondary: 'danger',
  rows: [
    '................',
    '....ww......4...',
    '...w..w..4..4..4',
    '...w..w...4...4.',
    '...w..w....555..',
    '...wDDw.44.5544.',
    '...wDDw....544..',
    '...wDDw...4...4.',
    '...wDDw..4..4..4',
    '...wDDw.....4...',
    '..wDDDDw........',
    '..wDEEDw........',
    '..wDEDDw........',
    '..wCDDCw........',
    '...wwww.........',
    '................',
  ],
};

/** An iceberg: most of it under water. */
export const iceAge: AsciiFrame = {
  primary: 'snow',
  secondary: 'info',
  rows: [
    '................',
    '........4.......',
    '.......554......',
    '......5543......',
    '.....555432.4...',
    '....55554324431.',
    '...455543324432.',
    '..45554433244321',
    'DD4444433224332D',
    'CDDCCCCCCCCCCDDC',
    '.CCBCCCCCCCCBCC.',
    '..BBBBCCCCCBBB..',
    '...BABBCCCBBA...',
    '....AABBBBAA....',
    '......AABA......',
    '................',
  ],
};

/** The sun over cracked ground. */
export const heatwave: AsciiFrame = {
  primary: 'gold',
  secondary: 'desert',
  rows: [
    '................',
    '...4...44...4...',
    '....4......4....',
    '......5554......',
    '.4...555544...4.',
    '....55555444....',
    '.44.55554443.44.',
    '....55544433....',
    '.....444333.....',
    '................',
    '.EEEEDEEEEEDEEE.',
    '.DDDCDDDDDCDDDD.',
    '.DDCDDDDDCCDDDC.',
    '.CCBCCCCCBCCCBC.',
    '..CCBCCCBCCCBC..',
    '................',
  ],
};
