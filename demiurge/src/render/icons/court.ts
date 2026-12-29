import type { AsciiFrame } from '../ascii';

/** A sealed letter: news from far away. */
export const envoy: AsciiFrame = {
  primary: 'linen',
  secondary: 'danger',
  rows: [
    '................',
    '................',
    '................',
    '.44444444444444.',
    '.43444444444434.',
    '.44344444444344.',
    '.44434444443444.',
    '.44443444434444.',
    '.444443DD344444.',
    '.44444DEDD44444.',
    '.44444DDDC44444.',
    '.444444CC444444.',
    '.33333333333333.',
    '................',
    '................',
    '................',
  ],
};

/** An eye behind a keyhole: somebody who listens at doors. */
export const eye: AsciiFrame = {
  primary: 'gold',
  secondary: 'night',
  rows: [
    '................',
    '....33444433....',
    '...3444444443...',
    '..344BBBBBB443..',
    '..34BBwwwwBB43..',
    '..34BwwAAwwB43..',
    '..34BwAAAAwB43..',
    '..34BwwAAwwB43..',
    '..34BBwwwwBB43..',
    '..344BBBBBB443..',
    '..3444BBBB4443..',
    '..3444BBBB4443..',
    '..2333BBBB3332..',
    '...2333333332...',
    '....22222222....',
    '................',
  ],
};

/** Three stacks of coins: what merchants own together. */
export const coins: AsciiFrame = {
  primary: 'gold',
  secondary: 'copperOre',
  rows: [
    '................',
    '................',
    '......4554......',
    '.....455554.....',
    '.....344443.....',
    '.....455554.....',
    '.....344443.....',
    '.....455554.....',
    '..DEE344443DEED.',
    '.DEEEE4555DEEEED',
    '.CDDDD3444CDDDDC',
    '.DEEEE4555DEEEED',
    '.CDDDD3444CDDDDC',
    '..CCCC2333.CCCC.',
    '................',
    '................',
  ],
};
