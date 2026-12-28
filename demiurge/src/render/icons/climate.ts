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

/** A funnel with what it has picked up. */
export const tornado: AsciiFrame = {
  primary: 'cloud',
  secondary: 'soil',
  rows: [
    '..3444444443....',
    '.344444443333...',
    '2333333333322221',
    '.12222222222211.',
    '...344444333....',
    '.D.133333322..D.',
    '....11222211....',
    '.....44433......',
    '..E..23322...D..',
    '......1222......',
    '......443.......',
    '.D....132...E...',
    '......121.......',
    '..CDE.32.EDC....',
    '.CDDEEEEEEDDDC..',
    '...CCDDDDCCC....',
  ],
};

/** A drift against a house, and the wind that has piled it up. */
export const blizzard: AsciiFrame = {
  primary: 'snow',
  secondary: 'plank',
  rows: [
    '.33333333..3....',
    '3......333333...',
    '...........3..3.',
    '..444444443.33..',
    '.4......4444....',
    '.....CC....4....',
    '....CDDC..44..3.',
    '...CDDDDC.....3.',
    '..4444444433333.',
    '..BCCAACCB......',
    '33BC4AAC4B.444..',
    '..4444AC44443...',
    '.444443444444433',
    '4444333444443332',
    '4433222333333221',
    '.22211122222211.',
  ],
};

/** Clouds that wind around an eye. */
export const tempest: AsciiFrame = {
  primary: 'cloud',
  secondary: 'info',
  rows: [
    '................',
    '.....444444.....',
    '...4433333344...',
    '..43322222233.4.',
    '.4332.....2233.4',
    '.332..333...233.',
    '.32..34443...23.',
    '.32.344..44..23.',
    '.32.34....43.23.',
    '.32..4...443.23.',
    '.332.....33..33.',
    '4.3322..33..233.',
    '.4.332222222233.',
    '...44333333344..',
    '.....444444.....',
    '................',
  ],
};
