import { TRAITS, type TraitKey } from './rulers';

/**
 * What a trait does to the one who has it, as shares on top of the average of their people: `force` of blows, `toil` =
 * pace and love of work, `frail` = harm taken, `heart` = courage (points of nerve), `life` = years to live, `wits` =
 * what they learn, `social` = how soon they miss company, `luck` = chance to get away from certain death.
 */
export const GIFTS = ['force', 'toil', 'frail', 'heart', 'life', 'wits', 'social', 'luck'] as const;
export type GiftKey = (typeof GIFTS)[number];

const OF: Partial<Record<TraitKey, Partial<Record<GiftKey, number>>>> = {
  brave: { heart: 0.35 },
  craven: { heart: -0.4 },
  kind: { social: 0.2 },
  cruel: { force: 0.08, social: -0.15 },
  honest: { toil: 0.04, social: 0.05 },
  sly: { wits: 0.12, toil: -0.03 },
  generous: { social: 0.15 },
  greedy: { toil: 0.08, social: -0.1 },
  proud: { heart: 0.12, social: -0.05 },
  humble: { toil: 0.05, heart: -0.05 },
  clever: { wits: 0.4, toil: 0.03 },
  simple: { wits: -0.3 },
  calm: { heart: 0.08, frail: -0.04 },
  wrathful: { force: 0.12, heart: 0.12, frail: 0.05 },
  cheerful: { social: 0.35 },
  grim: { social: -0.4, heart: 0.05 },
  diligent: { toil: 0.2 },
  lazy: { toil: -0.22 },
  strong: { force: 0.25, toil: 0.06, frail: -0.1 },
  weak: { force: -0.2, toil: -0.04, frail: 0.08 },
  hardy: { life: 0.12, frail: -0.12 },
  sickly: { life: -0.22, frail: 0.25, toil: -0.08 },
  charismatic: { social: 0.25 },
  awkward: { social: -0.2 },
  ambitious: { toil: 0.1, heart: 0.08 },
  content: { life: 0.05, social: 0.1 },
  pious: { heart: 0.1, social: 0.1 },
  doubting: { wits: 0.15, social: -0.05 },
  lucky: { luck: 0.35 },
  hapless: { frail: 0.12 },
  paranoid: { heart: -0.15, social: -0.35 },
  trusting: { social: 0.25, frail: 0.04 },
};
/** By number of the trait, every gift with a number. */
export const TRAIT_GIFTS: ReadonlyArray<Readonly<Record<GiftKey, number>>> = TRAITS.map(({ key }) => ({
  force: 0, toil: 0, frail: 0, heart: 0, life: 0, wits: 0, social: 0, luck: 0, ...OF[key],
}));

export const PERSON = {
  /** Traits of one person: at least two, the chances of a third and a fourth, and never more than this. */
  traits: 2,
  third: 0.7,
  fourth: 0.25,
  most: 4,
  /** Chance that a child has a trait of one parent, and that it turns into its opposite. */
  inherit: 0.45,
  mutate: 0.06,
  /** People counted to find out what is common among a race. */
  census: 1500,
  /** Score of work a share of toil adds. */
  zeal: 0.3,
  /** Health left to somebody who got away. */
  escape: 0.12,
  /** So many of the dead are remembered; beyond that the oldest are forgotten. */
  remember: 24_000,
} as const;
