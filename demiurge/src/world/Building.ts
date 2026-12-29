import { STRUCTURE } from '../engine/config';

/** How far a building has come. */
export const STAND = { site: 0, whole: 1, ruin: 2 } as const;

/** One thing people have built. Its tiles carry its number in `World.building`. */
/** What can harm a building. */
export type Ruin = 'fire' | 'blast' | 'land' | 'erased' | 'time' | 'flood' | 'quake' | 'lava' | 'storm' | 'wave' | 'struck' | 'slide';

export interface Building {
  /** Place in `World.buildings`; 0 is never used, so that a tile without a building can say 0. */
  readonly id: number;
  /** Index into BUILDINGS, and race counted from 0. */
  readonly type: number;
  readonly race: number;
  /** 0 simple, 1 skilled, 2 grand. */
  look: number;
  /** 0 = undyed, otherwise the number of the kingdom's color + 1. */
  color: number;
  /** Which of several drawings; pieces of a wall keep their joints here. */
  variant: number;
  /** What its walls and roof are made of, by the custom of those who built it: choice of the custom `house`. */
  readonly make: number;
  /** North-west tile and size in tiles. */
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  /** The free tile before the entrance. */
  readonly door: number;
  /** The settlement it belongs to; 0 = nobody's. */
  city: number;
  /** Number of the family that owns it; 0 = the whole town. */
  owner: number;
  /** Part of the town it belongs to: number of QUARTERS. */
  quarter: number;
  stand: number;
  /** The look it is being rebuilt to, or -1. */
  next: number;
  /** Work done so far, 0..1, and what has been brought to the site. */
  progress: number;
  wood: number;
  stone: number;
  /** 0..1 */
  health: number;
  /** A gate nobody comes through. */
  shut: boolean;
  /** People inside right now, and those who live or work here. */
  inside: number;
  people: number;
  /** Tiles of its fields. */
  readonly land: number[];
  /** What has harmed it last, or brought it down; '' = nothing yet. */
  harm: Ruin | '';
  /** Tick when work was last done here, and when a ruin disappears. */
  busyAt: number;
  until: number;
}

/** Pictures of a building over its life. */
export const PHASE = { staked: 0, low: 1, high: 2, whole: 3, worn: 4, ruin: 5, renewed: 6, shut: 7, rammed: 8 } as const;

export function phaseOf(b: Building): number {
  if (b.stand === STAND.ruin) return PHASE.ruin;
  if (b.stand === STAND.site) return b.progress < STRUCTURE.phases[0] ? PHASE.staked : b.progress < STRUCTURE.phases[1] ? PHASE.low : PHASE.high;
  if (b.shut) return b.health < STRUCTURE.worn ? PHASE.rammed : PHASE.shut;
  return b.health < STRUCTURE.worn ? PHASE.worn : b.next >= 0 ? PHASE.renewed : PHASE.whole;
}
