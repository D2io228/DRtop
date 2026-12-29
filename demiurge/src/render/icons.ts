import * as animalIcons from './icons/animals';
import * as courtIcons from './icons/court';
import * as climateIcons from './icons/climate';
import * as fateIcons from './icons/fates';
import * as faithIcons from './icons/faiths';
import * as giftIcons from './icons/gifts';
import * as interfaceIcons from './icons/interface';
import * as plagueIcons from './icons/plague';
import * as natureIcons from './icons/nature';
import * as peopleIcons from './icons/peoples';
import * as seaIcons from './icons/sea';
import * as seasonIcons from './icons/seasons';
import * as terrainIcons from './icons/terrain';
import * as toolIcons from './icons/tools';
import * as realmIcons from './icons/realm';
import * as townIcons from './icons/town';
import * as thingIcons from './icons/things';
import * as tradeIcons from './icons/trade';
import * as slopeIcons from './icons/slopes';
import * as upheavalIcons from './icons/upheaval';
import * as windIcons from './icons/wind';
import type { AsciiFrame } from './ascii';

export const ICONS = {
  ...interfaceIcons, ...seasonIcons, ...climateIcons, ...terrainIcons, ...natureIcons, ...toolIcons, ...animalIcons, ...peopleIcons, ...townIcons, ...tradeIcons, ...seaIcons, ...realmIcons, ...courtIcons, ...giftIcons, ...fateIcons, ...faithIcons, ...plagueIcons, ...upheavalIcons, ...windIcons, ...thingIcons, ...slopeIcons,
} satisfies Record<string, AsciiFrame>;
export type IconId = keyof typeof ICONS;
export const ICON_SIZE = 16;
