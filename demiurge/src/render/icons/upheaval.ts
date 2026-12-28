import type { AsciiFrame } from '../ascii';

/** Ground that tears open, with the fire of the deep in the crack. */
export const earthquake: AsciiFrame = {
  primary: 'soil',
  secondary: 'ember',
  swap: 'grassland',
  rows: [
    '................',
    '.......xx.......',
    '..mmmm.xx.mmmm..',
    '.mllllmxxmllllm.',
    '.lkkkkkxAxkkkkl.',
    '.4433332xx33344.',
    '.43332xx.xx3334.',
    '.4332xAxxx33334.',
    '.43332xBAxx3334.',
    '.3333332xCBx333.',
    '.333322xCDBx333.',
    '.32222xBDCx3222.',
    '.22222xCEDBx221.',
    '..1111xCECBx11..',
    '......xxxxxx....',
    '................',
  ],
};

export const volcano: AsciiFrame = {
  primary: 'basalt',
  secondary: 'ember',
  swap: 'ash',
  rows: [
    '......mm..mm....',
    '....mmmllmlkl...',
    '.....mlk.lk.....',
    '......D.EE......',
    '....D..EED.D....',
    '......DEED......',
    '.....4DEEC3.....',
    '.....54DD23.....',
    '....554DC323....',
    '....543CD223....',
    '...55433DC222...',
    '...543332CD22...',
    '..5543323CDC22..',
    '.554333322CB221.',
    '.44333322222211.',
    '................',
  ],
};

/** Land that was not there yesterday. */
export const island: AsciiFrame = {
  primary: 'basalt',
  secondary: 'beach',
  swap: 'shallow',
  rows: [
    '................',
    '................',
    '......55........',
    '.....5443.......',
    '....554332......',
    '....5443322.....',
    '...554433222....',
    '..DE5443322DD...',
    '.DEEDD33322DCD..',
    'mCDDDDDDDDDDCCm.',
    'lmmCCDDDDCCCmmll',
    'llmmmmmmmmmmmlll',
    'klllmmmllmmllllk',
    '.kkllllllllllkk.',
    '...kkkkkkkkkk...',
    '................',
  ],
};

/** Stone that was liquid: ropes and seams. */
export const basalt: AsciiFrame = {
  primary: 'basalt',
  secondary: 'ember',
  rows: [
    '................',
    '....55555.......',
    '..5544444555....',
    '.554433344445...',
    '.5433x33344445..',
    '.54333x334443x4.',
    '.443333xxCx3x33.',
    '.4344333x33x333.',
    '.33443x333x3332.',
    '.333xCx3332x322.',
    '.33x33333222x22.',
    '.2x3333322222x2.',
    '..222222222221..',
    '....11111111....',
    '................',
    '................',
  ],
};

/** Layers below a hill: grass, soil, rock, magma. */
export const section: AsciiFrame = {
  outline: false,
  primary: 'soil',
  secondary: 'grassland',
  swap: 'lava',
  rows: [
    '................',
    '................',
    '......DDC.......',
    '....DDCCCCD.....',
    '..DDCC2222CCDD..',
    '.DCC22333222CCD.',
    '.C2233444333222.',
    '.23344444443332.',
    '.33444433444433.',
    '.34433222334443.',
    '.43322mmm223344.',
    '.3222mm4mm22233.',
    '.222mm444mm2222.',
    '.11mmm444mmm111.',
    '................',
    '................',
  ],
};
