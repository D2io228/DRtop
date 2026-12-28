import { air } from './air';
import { seas } from './seas';
import { things } from './things';

/** World of forces: wind, water, waves, loose bodies, slopes and storms. */
export const forces = { ...air, ...seas, ...things };
