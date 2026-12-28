import { CLIMATE, CLIMES_OF_GOD } from './climate';
import { DISASTERS } from './disasters';
import { PLAGUES_OF_GOD } from './plague';
import { REVELATIONS } from './faiths';
import { KINGDOMS } from './kingdoms';
import { LIFE } from './life';
import { NATURE } from './nature';
import { SLIDE_POWER } from './slide';
import { PEOPLES } from './peoples';
import { TERRAIN } from './terrain';
import { TOOLS } from './tools';
import { WIND_POWER } from './wind';
import type { PowerCategory, PowerDef } from './types';

/** Every power there is, in the order of their keys. Interface and hotkeys are made from this list. */
export const POWERS: readonly PowerDef[] = [...TERRAIN, ...NATURE, CLIMATE, SLIDE_POWER, WIND_POWER, ...LIFE, ...PEOPLES, ...REVELATIONS, ...KINGDOMS, ...DISASTERS, ...CLIMES_OF_GOD, ...PLAGUES_OF_GOD, ...TOOLS];

const BY_ID = new Map(POWERS.map((power) => [power.id, power]));

export const powersOf = (category: PowerCategory): readonly PowerDef[] => POWERS.filter((p) => p.category === category);

export function powerById(id: string): PowerDef {
  const power = BY_ID.get(id);
  if (!power) throw new Error(`Unknown power ${id}`);
  return power;
}
