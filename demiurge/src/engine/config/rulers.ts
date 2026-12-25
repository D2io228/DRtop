import type { JobKey } from './civ';
import { RACES, type RaceKey } from './races';

/**
 * What makes one ruler different from another. Every trait has an opposite, and nobody has both.
 * `war` = how readily they draw the sword; `trust` = how well they keep their word; `trade` = how much they like
 * a deal; `charm` = what others think of them; `mood` = what they think of others; `rule` = what their own
 * cities think of them (points of opinion or loyalty); `wit` = share by which their kingdom learns faster;
 * `lead` = share by which an army under them fights better; `pride` = how badly they take a slight;
 * `mercy` = above 0 they spare a city, below it they burn it.
 */
interface TraitDef {
  key: string;
  war?: number;
  trust?: number;
  trade?: number;
  charm?: number;
  mood?: number;
  rule?: number;
  wit?: number;
  lead?: number;
  pride?: number;
  mercy?: number;
}

/** In pairs of opposites, and at the end those nobody is born with. What they do to anybody else is in `persons.ts`. */
export const TRAITS = [
  { key: 'brave', war: 0.25, lead: 0.2 },
  { key: 'craven', war: -0.35, lead: -0.2, pride: -0.2 },
  { key: 'kind', charm: 6, mood: 4, rule: 8, mercy: 0.5 },
  { key: 'cruel', war: 0.1, charm: -8, mood: -4, rule: -8, mercy: -0.7 },
  { key: 'honest', trust: 0.4, charm: 4 },
  { key: 'sly', trust: -0.5, charm: -3, war: 0.05 },
  { key: 'generous', trade: 0.2, charm: 5, rule: 5 },
  { key: 'greedy', trade: 0.15, war: 0.15, charm: -3, rule: -5 },
  { key: 'proud', pride: 0.5, war: 0.1 },
  { key: 'humble', pride: -0.4, charm: 3, rule: 3 },
  { key: 'clever', wit: 0.25, rule: 4 },
  { key: 'simple', wit: -0.2, rule: -3 },
  { key: 'calm', war: -0.15, mood: 3, rule: 3 },
  { key: 'wrathful', war: 0.25, mood: -6, charm: -3, rule: -2, mercy: -0.2 },
  { key: 'cheerful', trade: 0.15, charm: 5, mood: 6 },
  { key: 'grim', mood: -4, lead: 0.1 },
  { key: 'diligent', wit: 0.05, rule: 5 },
  { key: 'lazy', war: -0.1, wit: -0.05, rule: -6 },
  { key: 'strong', charm: 3, lead: 0.1 },
  { key: 'weak', charm: -2, lead: -0.1 },
  { key: 'hardy', rule: 3 },
  { key: 'sickly', charm: -2, rule: -3 },
  { key: 'charismatic', charm: 9, rule: 7 },
  { key: 'awkward', charm: -5, rule: -3 },
  { key: 'ambitious', war: 0.3, pride: 0.3, mood: -2 },
  { key: 'content', war: -0.2, pride: -0.2, mood: 3 },
  { key: 'pious', mood: 2, rule: 4, mercy: 0.2 },
  { key: 'doubting', wit: 0.1, rule: -2 },
  { key: 'lucky', lead: 0.1, rule: 2 },
  { key: 'hapless', lead: -0.1, rule: -2 },
  { key: 'paranoid', war: 0.1, trust: -0.3, mood: -8, rule: -4 },
  { key: 'trusting', trust: 0.1, mood: 6 },
  { key: 'mad', war: 0.6, trust: -0.6, trade: -0.4, charm: -18, mood: -18, rule: -12, wit: -0.2, lead: -0.3, pride: 0.6, mercy: -0.8 },
  { key: 'heroic', war: 0.15, charm: 8, rule: 8, lead: 0.2 },
] as const satisfies readonly TraitDef[];
export type TraitKey = (typeof TRAITS)[number]['key'];
/** Traits before this one come in pairs. */
export const INBORN = 32;
export type TraitEffect = Exclude<keyof TraitDef, 'key'>;
/** The same with every field present. */
export const TRAIT_DEFS: ReadonlyArray<Required<TraitDef>> = TRAITS.map((trait) => ({
  war: 0, trust: 0, trade: 0, charm: 0, mood: 0, rule: 0, wit: 0, lead: 0, pride: 0, mercy: 0, ...trait,
}));

/** How much more often a trait is found among a people; 1 = as often as among everybody else. */
const LEANINGS: Record<RaceKey, Partial<Record<TraitKey, number>>> = {
  human: { cheerful: 1.6, greedy: 1.4, generous: 1.3, ambitious: 1.5, charismatic: 1.3 },
  elf: { clever: 1.9, calm: 1.8, proud: 1.5, wrathful: 0.5, simple: 0.5, strong: 0.6, lucky: 1.3 },
  dwarf: { honest: 1.8, greedy: 1.7, proud: 1.5, diligent: 1.6, grim: 1.4, lazy: 0.5, hardy: 1.6, sickly: 0.6, paranoid: 1.3 },
  orc: { brave: 1.8, wrathful: 1.9, cruel: 1.6, craven: 0.4, calm: 0.5, kind: 0.6, strong: 1.8, weak: 0.5, ambitious: 1.3 },
};
/** By number of the race, one weight per trait. */
export const TRAIT_ODDS: ReadonlyArray<readonly number[]> = RACES.map(({ key }) => TRAITS.map((trait) => LEANINGS[key][trait.key] ?? 1));

export const RULER = {
  /** Years a throne stays empty. */
  mourning: 0.15,
  /** Share of the adult age from which a child may be crowned. */
  heirFrom: 0.7,
  /** Pride from which a brother or sister does not forgive being passed over. */
  hurt: 0.2,
  /** Share of a life after which nobody is chosen any more. */
  oldest: 0.72,
  /** Points of a claim: a child of the last ruler, each older brother or sister less, a year of life, somebody felled in a fight, the honored trade, a point of charm, a friend who speaks for them. */
  claim: { child: 60, younger: 9, year: 0.35, kill: 4, honored: 12, charm: 0.8, friend: 2.5 },
  /** Whose word counts among a people when there is no heir. */
  honors: { human: 'trader', elf: 'scholar', dwarf: 'smith', orc: 'soldier' } as const satisfies Record<RaceKey, JobKey>,
  /** Seconds in the hall, and seconds a ruler listens to somebody. */
  court: [5, 9],
  visit: [2.5, 5],
  /** Share of the rounds that lead to the hall. */
  courts: 0.4,
} as const;

/** How somebody came to the throne. Order is part of the save format: only append. */
export const CLAIMS = ['founder', 'child', 'council', 'rival', 'rebel', 'revolt'] as const;
export type ClaimKey = (typeof CLAIMS)[number];
