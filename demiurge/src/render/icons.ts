import * as animalIcons from './icons/animals';
import * as interfaceIcons from './icons/interface';
import * as natureIcons from './icons/nature';
import * as peopleIcons from './icons/peoples';
import * as seasonIcons from './icons/seasons';
import * as terrainIcons from './icons/terrain';
import * as toolIcons from './icons/tools';
import * as townIcons from './icons/town';
import type { AsciiFrame } from './ascii';

export const ICONS = {
  ...interfaceIcons, ...seasonIcons, ...terrainIcons, ...natureIcons, ...toolIcons, ...animalIcons, ...peopleIcons, ...townIcons,
} satisfies Record<string, AsciiFrame>;
export type IconId = keyof typeof ICONS;
export const ICON_SIZE = 16;
