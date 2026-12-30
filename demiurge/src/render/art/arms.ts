import type { RaceKey, RampId } from '../../engine/config';
import { grip, type ToolArt } from './gear';

const SWORD = grip(1, 5, '.5.', '.4.', '.4.', '.3.', 'DCD', '.B.');
const CUT = grip(0, 1, 'D.....', 'B34445', 'D.....');
const AXE = grip(2, 5, '34B43', '44B44', '3.B.3', '..B..', '..C..', '..C..');
const HEW = grip(0, 2, '...343', '...44.', 'CCBBBB', '...44.', '...343');
const CLUB = grip(1, 5, '.4C4.', '4CDC.', '.CDC4', '4BC..', '.B...', '.B...');
const SMASH = grip(0, 1, '...4.4', 'BBCDDC', '..BCCC', '...4.4');
const LONGBOW = grip(2, 4, 'DC...', '.DC..', '..DC.', '..4D.', '..4D.', '..4D.', '..DC.', '.DC..', 'DC...');
const DRAWN = grip(1, 4, 'DC...', '.DC..', '..DC.', '...D.', '334D5', '...D.', '..DC.', '.DC..', 'DC...');

/** What the soldiers of each people fight with. */
export const WEAPON_ART: Record<RaceKey, ToolArt> = {
  human: { handle: 'leather', holds: [SWORD, SWORD, CUT, SWORD] },
  elf: { ramp: 'bone', handle: 'gold', slung: true, holds: [LONGBOW, LONGBOW, LONGBOW, DRAWN] },
  dwarf: { handle: 'bark', holds: [AXE, AXE, HEW, AXE] },
  orc: { handle: 'bark', holds: [CLUB, CLUB, SMASH, CLUB] },
};

const PIKE = grip(0, 9, '5', '4', '4', 'D', 'C', 'D', 'C', 'C', 'C', 'C', 'B', 'B', 'B');
const THRUST = grip(4, 0, 'BBCCCCDCDC445');
const GUN = grip(1, 6, '.4', '.3', '.3', '.4', '.3', 'C3', 'CD', 'BC', 'B.');
const LEVEL = grip(2, 1, '......1...', '.CD3343345', 'BBC.......');
/** What the ages give to everybody alike: a long pike, or a lance for those who ride; and a gun. */
export const PIKE_ART: ToolArt = { handle: 'timber', holds: [PIKE, PIKE, THRUST, PIKE] };
export const GUN_ART: ToolArt = { handle: 'timber', holds: [GUN, GUN, GUN, LEVEL] };

/** Banner on the back of the one who leads a band. */
const TOTEM = grip(2, 10, '3...3', '.454.', '.x4x.', '..4..', 'CD2DC', '.D2C.', '.C2D.', '..2..', '..2..', '..2..', '..1..');
const DISC = grip(2, 10, '.343.', '34543', '.343.', 'CD2DC', 'CD2DC', 'BC2CB', '.B2B.', '..2..', '..2..', '..2..', '..1..');
const held = (hold: typeof TOTEM): ToolArt['holds'] => [hold, hold, hold, hold];
export const STANDARD_ART: Record<RaceKey, ToolArt> = {
  human: { ramp: 'gold', handle: 'info', slung: true, holds: held(DISC) },
  elf: { ramp: 'gold', handle: 'success', slung: true, holds: held(DISC) },
  dwarf: { ramp: 'gold', handle: 'info', slung: true, holds: held(DISC) },
  orc: { ramp: 'bone', handle: 'danger', slung: true, holds: held(TOTEM) },
};

/** Crowns over the head of a ruler, whatever their age: '1'-'5' gold, 'A'-'E' jewels. */
export const CROWN_ART: Record<RaceKey, { readonly ramp: RampId; readonly jewels: RampId; readonly grip: ReturnType<typeof grip> }> = {
  human: { ramp: 'gold', jewels: 'danger', grip: grip(0, 1, '5.5.5', '4D4D4') },
  elf: { ramp: 'gold', jewels: 'success', grip: grip(0, 2, '..D..', '4.C.4', '.454.') },
  dwarf: { ramp: 'gold', jewels: 'info', grip: grip(-1, 1, '5.55.5', '44DD44') },
  orc: { ramp: 'bone', jewels: 'iron', grip: grip(-2, 1, '5.5.5', 'CDCDC') },
};

/** What a hero wears on the back, at rest and in the wind. The grip lies between the shoulders. */
export const CAPE_ART = [
  grip(3, 0, '..44', '.443', '.443', '3443', '3433', '3332', '232.'),
  grip(4, 0, '...44', '..443', '.4443', '34433', '3433.', '332..', '.2...'),
] as const;

/** Helmets over the head of a grown person: '1'-'5' the metal of the age. The grip is the upper left corner of the head. */
export const HELMET_ART: Record<RaceKey, Pick<ToolArt, 'handle'> & { readonly rows: ReturnType<typeof grip> }> = {
  human: { handle: 'leather', rows: grip(0, 0, '.3443.', '344443', '2.....') },
  elf: { handle: 'success', rows: grip(0, 2, 'D.....', 'DC....', '.3443.', '.4554.') },
  dwarf: { handle: 'gold', rows: grip(0, 1, '...D...', '..3443.', '.344443', '.3.....') },
  orc: { handle: 'bone', rows: grip(0, 1, '.D.....D.', '.CD343DC.', '..34443..') },
};
