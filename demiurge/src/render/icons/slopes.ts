import type { AsciiFrame } from '../ascii';

/** A mountainside that has let go: bare earth where it broke, clods on their way down. */
export const slide: AsciiFrame = {
  primary: 'rock',
  secondary: 'soil',
  swap: 'grassland',
  rows: [
    '................',
    '..mm............',
    '.mlllm..........',
    '.5444xx.........',
    '.54433DEx.......',
    '.544332DDx.EE...',
    '.5443322CDxED...',
    '.44433222CD.C.E.',
    '.444332221CDx.DC',
    '.4433322211CD...',
    '.44333222111CEE.',
    '.433322221.1DDCB',
    '.433322211mlCCDB',
    '.33322221mllkCBB',
    '.3322221mlllkkkk',
    '................',
  ],
};
