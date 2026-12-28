import { ages } from './ages';
import { air } from './air';
import { maps } from './maps';
import { planet } from './planet';
import { seas } from './seas';
import { slopes } from './slopes';
import { tempest } from './tempest';
import { things } from './things';
import { watch } from './watch';
import { waves } from './waves';

/** World of forces: wind, water, waves, loose bodies, slopes and storms. */
export const forces = { ...air, ...seas, ...slopes, ...tempest, ...things, ...waves, ...watch, ...planet, ...maps, ...ages };
