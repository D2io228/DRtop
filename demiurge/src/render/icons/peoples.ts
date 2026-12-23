import type { AsciiFrame } from '../ascii';

/** Faces of the four races: spawn powers, population list, Inspector, toasts. */

export const human: AsciiFrame = {
  primary: 'skinTan',
  secondary: 'hairBrown',
  swap: 'danger',
  rows: [
    '.....CCCCCC.....',
    '...CCDDDDDDCC...',
    '..CDDDEEEDDDDC..',
    '..CDDDDDDDDDDC..',
    '.CDDCCCDDCCDDDC.',
    '.CDC44444444CDC.',
    '.CC4444444444CC.',
    '.B4CCC4444CCC4B.',
    '.44wx444444xw44.',
    '.34xx444444xx43.',
    '..444445544444..',
    '..344445544443..',
    '...3445115443...',
    '....34444443....',
    '..kllm3333mllk..',
    '.kllmmm33mmmllk.',
  ],
};

export const elf: AsciiFrame = {
  primary: 'skinElf',
  secondary: 'hairSilver',
  swap: 'swampLeaf',
  rows: [
    '......CCCC......',
    '....CDDDDDDC....',
    '...CDDEEEDDDC...',
    '...DDEDDDDEDD...',
    '..CDDklmmlkDDC..',
    '4.CD44444444DC.4',
    '45CD44444444DC54',
    '.45C444444444C4.',
    '..4Cwm4444mwD4..',
    '...Dxm4444mxD...',
    '..CD44455444DC..',
    '..CD44455444DC..',
    '..CDC445544CDC..',
    '..CDDC4444CDDC..',
    '..CDCkl44lkCDC..',
    '..CCkllmmllkCC..',
  ],
};

export const dwarf: AsciiFrame = {
  primary: 'skinDwarf',
  secondary: 'hairRed',
  swap: 'peaks',
  rows: [
    '.....lmmmml.....',
    '...llmmmmmmll...',
    '..klmmmwwmmmlk..',
    '..kllmmmmmmllk..',
    '..kkkkkkkkkkkk..',
    '..CCC444444CCC..',
    '..DD4wx44xw4DD..',
    '..CD4xx55xx4DC..',
    '..CDD445544DDC..',
    '.CDDDDEDDEDDDDC.',
    '.CDEDDD11DDDEDC.',
    '.CDDEDDDDDDEDDC.',
    '.CCDDEDDDDEDDCC.',
    '..CCDDEDDEDDCC..',
    '...CCDDEEDDCC...',
    '.....CCDDCC.....',
  ],
};

export const orc: AsciiFrame = {
  primary: 'skinOrc',
  secondary: 'hairBlack',
  swap: 'leather',
  rows: [
    '......CDDC......',
    '.....CDDDDC.....',
    '....33DEED33....',
    '...3444DD4443...',
    '..344444444443..',
    '3.344444444443.3',
    '4333BBB44BBB3334',
    '.443wx4444xw344.',
    '..34xx4444xx43..',
    '..344443344443..',
    '..344433334443..',
    '..34w444444w43..',
    '..34w111111w43..',
    '...3444444443...',
    '.kll33444433llk.',
    'klllmm3333mmlllk',
  ],
};
