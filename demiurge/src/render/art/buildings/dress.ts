import { CUSTOMS, type RampId } from '../../../engine/config';
import type { Texture } from './Mason';
import { blocks, boards, leaves, logs, plastered, shingles, straw } from './textures';

/** What the walls and the roof of a house are made of, whatever its shape. */
export interface Dress {
  readonly wall: readonly [RampId, Texture];
  readonly roof: readonly [RampId, Texture];
}
const DRESSES: Readonly<Record<(typeof CUSTOMS)[0]['choices'][number]['key'], Dress | null>> = {
  // As their forebears did: every people in its own way.
  wood: null,
  clay: { wall: ['beach', plastered], roof: ['hide', boards] },
  turf: { wall: ['bark', logs], roof: ['hills', leaves] },
  reed: { wall: ['driftwood', boards], roof: ['thatch', straw] },
  stone: { wall: ['rock', blocks], roof: ['slate', shingles] },
};
/** By choice of the custom `house`. */
export const DRESS_OF: ReadonlyArray<Dress | null> = CUSTOMS[0].choices.map(({ key }) => DRESSES[key]);
