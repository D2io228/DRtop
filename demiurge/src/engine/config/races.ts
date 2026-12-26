import type { SpeciesDef } from './fauna';
import { SPECIES_COUNT } from './fauna';
import type { RampId } from './palette';

/** A people. Bodies follow the same rules as animals; what makes them a people is in `src/civ`. */
export interface RaceDef extends SpeciesDef {
  key: 'human' | 'elf' | 'dwarf' | 'orc';
  /** Skin and hair; `variant` of a person counts through both. */
  skins: readonly RampId[];
  hairs: readonly RampId[];
}

const ALL = [true, true, true, true] as const;
/** What all peoples have in common. They hunt, so game is shy of them. */
const FOLK = {
  count: 0, group: [1, 1], social: 0, aquatic: false, accel: 11, turn: 11, litter: [1, 1], mating: ALL,
  diet: { berries: true, prey: ['rabbit', 'sheep', 'deer'] },
} as const;

/** Index + FIRST_RACE = species stored in the creature pool. Order is part of the save format: only append. */
export const RACES: readonly RaceDef[] = [
  {
    ...FOLK, key: 'human', ramp: 'skinTan', habitat: ['grassland', 'forest', 'beach', 'savanna', 'hills', 'soil'],
    walk: 1.6, run: 3.4, vision: 9, cooldown: 1, maturity: 12, life: [58, 80],
    hungerYears: 2, stamina: 8, health: 60, bite: 9, meat: 1.2, stride: 0.9, mass: 1.1,
    skins: ['skinFair', 'skinTan', 'skinBrown'], hairs: ['hairBrown', 'hairBlack', 'hairBlond', 'hairRed'],
  },
  {
    ...FOLK, key: 'elf', ramp: 'skinElf', habitat: ['forest', 'jungle', 'taiga', 'swamp', 'grassland', 'soil'],
    walk: 1.75, run: 4, vision: 12, cooldown: 2.8, maturity: 17, life: [260, 340],
    hungerYears: 2.4, stamina: 11, health: 50, bite: 8, meat: 1, stride: 1, mass: 0.9,
    skins: ['skinElf', 'skinDusk'], hairs: ['hairSilver', 'hairBlond', 'hairMoss', 'hairBlack'],
  },
  {
    ...FOLK, key: 'dwarf', ramp: 'skinDwarf', habitat: ['hills', 'mountains', 'taiga', 'tundra', 'snow', 'crater', 'soil', 'basalt'],
    walk: 1.35, run: 2.8, vision: 8, cooldown: 1.2, maturity: 14, life: [110, 150],
    hungerYears: 2.1, stamina: 12, health: 85, bite: 11, meat: 1.2, stride: 0.75, mass: 1.4,
    skins: ['skinDwarf', 'skinFair'], hairs: ['hairRed', 'hairBrown', 'hairBlack', 'hairSilver'],
  },
  {
    ...FOLK, key: 'orc', ramp: 'skinOrc', habitat: ['savanna', 'desert', 'tundra', 'swamp', 'hills', 'grassland', 'soil'],
    walk: 1.6, run: 3.6, vision: 9, cooldown: 0.6, maturity: 10, life: [38, 55],
    hungerYears: 1.6, stamina: 9, health: 90, bite: 14, meat: 1.6, stride: 0.95, mass: 1.6,
    skins: ['skinOrc', 'skinMire', 'skinStone'], hairs: ['hairBlack', 'hairBrown', 'hairRed'],
  },
];
export type RaceKey = RaceDef['key'];

/** Kinds of creatures in the pool: first the animals, then the peoples. */
export const FIRST_RACE = SPECIES_COUNT;
/** The one after the last race: those who have left it, and still walk. */
export const UNDEAD = FIRST_RACE + RACES.length;
export const KIND_COUNT = UNDEAD + 1;
export const isPerson = (kind: number): boolean => kind >= FIRST_RACE && kind < UNDEAD;

/** Whoever has risen from the grave. No hunger, no sleep, no fear; slower than anybody who runs from them. */
export const UNDEAD_DEF: SpeciesDef & { key: 'undead' } = {
  key: 'undead', ramp: 'skinDead', count: 0, group: [1, 1], social: 0, aquatic: false,
  habitat: ['grassland', 'forest', 'beach', 'savanna', 'hills', 'soil', 'swamp', 'taiga', 'tundra', 'jungle', 'desert', 'snow', 'mountains', 'crater', 'basalt'],
  walk: 1.2, run: 2.05, accel: 6, turn: 7, vision: 9, litter: [0, 0], cooldown: 1, maturity: 0, life: [2.2, 3.6], mating: [false, false, false, false],
  hungerYears: 1, stamina: 1, health: 60, bite: 10, meat: 0, diet: { people: true }, stride: 0.7, mass: 1.1,
};

/** Life without a settlement: a band that takes what the land gives. */
export const NOMADS = {
  /** Hunger at which one looks for food; at which one is content. */
  hungry: 0.42,
  /** Seconds of picking per mouthful, and hunger stilled by roots, berries, grain from the field of an enemy, and a share of a carcass. */
  pick: 1.1,
  roots: 0.28,
  berries: 0.6,
  grain: 0.6,
  meat: 0.3,
  /** Grass a tile needs to hide something to eat, and what a mouthful costs. */
  rootsFrom: 70,
  rootsCost: 18,
  /** Tiles searched for food, and distance from which others are company. */
  search: 14,
  company: 14,
  /** Stay within this many tiles of the others. */
  together: 5,
} as const;

export const COURAGE = {
  /** Health below which everybody runs, and the numbers that give heart. */
  least: 0.4,
  alone: 0.35,
  friend: 0.22,
  /** Seconds between two blows, reach, and the push of one. */
  blowEvery: 0.6,
  reach: 0.8,
  knock: 2.5,
  /** Wolves and bears leave people alone below this hunger, and above it think twice: as if they were this many tiles farther away. */
  desperate: 0.78,
  wary: 7,
  /** An animal that is after somebody else is left alone beyond this distance. */
  ease: 2.2,
  /** Nobody runs after a beast farther than this. */
  chase: 6,
  /** Fire and voices keep hunters this many tiles away from a settlement. */
  hearth: 13,
  /** So people run home from a beast, if home is at most this far and the beast is not in the way. */
  homeward: 60,
  /** With a beast this close nobody gets away any more: grown people turn round and fight. */
  cornered: 1.4,
} as const;

/** People plan their rest: they tire this much more slowly than animals. */
export const ENDURANCE = 0.55;

/** Share of the life after which hair turns grey. */
export const GREY_FROM = 0.78;
