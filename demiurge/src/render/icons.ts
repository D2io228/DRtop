import * as interfaceIcons from './icons/interface';
import * as seasonIcons from './icons/seasons';
import type { AsciiFrame } from './ascii';

export const ICONS = { ...interfaceIcons, ...seasonIcons } satisfies Record<string, AsciiFrame>;
export type IconId = keyof typeof ICONS;
export const ICON_SIZE = 16;
