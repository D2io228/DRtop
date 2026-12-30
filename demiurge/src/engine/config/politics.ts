import type { LawKey } from './houses';
import type { ValueKey } from './cultures';
import type { TemperKey } from './minds';
import type { ClaimKey } from './rulers';
import type { ClassKey } from './society';

/** Whose will counts in a state. Order is part of the save format: only append. */
export const ESTATES = ['crown', 'nobles', 'army', 'clergy', 'merchants', 'commons'] as const;
export type EstateKey = (typeof ESTATES)[number];
export const ESTATE = Object.fromEntries(ESTATES.map((key, n) => [key, n])) as Record<EstateKey, number>;
export const ESTATE_OF: Record<ClassKey, EstateKey> = {
  destitute: 'commons', peasants: 'commons', workers: 'commons', crafts: 'commons', merchants: 'merchants', soldiers: 'army',
  clergy: 'clergy', scholars: 'clergy', officials: 'crown', nobles: 'nobles', royal: 'crown',
};

/** Who sits together, and who holds an office. Order is part of the save format: only append. */
export const ORGANS = ['elders', 'council', 'senate', 'assembly', 'parliament', 'treasury', 'courts', 'governors', 'taxmen'] as const;
export type OrganKey = (typeof ORGANS)[number];
export const ORGAN = Object.fromEntries(ORGANS.map((key, n) => [key, n])) as Record<OrganKey, number>;

/** `say` = how much each estate has to say, by the order of ESTATES; `heir` = how the next ruler is found, null = as the people are used to. */
export interface FormDef {
  readonly key: string;
  readonly say: readonly [number, number, number, number, number, number];
  readonly heir: LawKey | null;
  /** Only laws of blood are good enough: a people that elects its rulers takes this one instead. */
  readonly blood: boolean;
  /** Years for which somebody rules, 0 = for life. */
  readonly term: number;
  readonly body: OrganKey;
  /** What people know before they can think of it: number of an age. */
  readonly era: number;
}

/** Forms of rule. Order is part of the save format: only append. */
export const FORMS = [
  { key: 'clans', say: [0.2, 0.15, 0.1, 0.1, 0.05, 0.4], heir: null, blood: false, term: 0, body: 'elders', era: 0 },
  { key: 'tribes', say: [0.25, 0.25, 0.2, 0.1, 0.05, 0.15], heir: null, blood: false, term: 0, body: 'elders', era: 0 },
  { key: 'chiefdom', say: [0.5, 0.15, 0.2, 0.05, 0.05, 0.05], heir: null, blood: false, term: 0, body: 'council', era: 0 },
  { key: 'cityState', say: [0.2, 0.15, 0.05, 0.1, 0.25, 0.25], heir: 'council', blood: false, term: 8, body: 'assembly', era: 3 },
  { key: 'hereditary', say: [0.55, 0.2, 0.1, 0.05, 0.05, 0.05], heir: null, blood: true, term: 0, body: 'council', era: 3 },
  { key: 'elective', say: [0.3, 0.4, 0.15, 0.1, 0.03, 0.02], heir: 'worthy', blood: false, term: 0, body: 'council', era: 3 },
  { key: 'feudal', say: [0.25, 0.5, 0.1, 0.1, 0.03, 0.02], heir: null, blood: true, term: 0, body: 'council', era: 4 },
  { key: 'aristocracy', say: [0.1, 0.65, 0.05, 0.05, 0.1, 0.05], heir: 'council', blood: false, term: 5, body: 'senate', era: 4 },
  { key: 'merchantRepublic', say: [0.1, 0.1, 0.05, 0.05, 0.55, 0.15], heir: 'council', blood: false, term: 4, body: 'senate', era: 4 },
  { key: 'theocracy', say: [0.2, 0.05, 0.05, 0.6, 0.03, 0.07], heir: 'council', blood: false, term: 0, body: 'council', era: 3 },
  { key: 'empire', say: [0.6, 0.1, 0.2, 0.05, 0.03, 0.02], heir: null, blood: true, term: 0, body: 'senate', era: 4 },
  { key: 'estates', say: [0.35, 0.2, 0.05, 0.1, 0.15, 0.15], heir: null, blood: true, term: 0, body: 'parliament', era: 7 },
  { key: 'absolute', say: [0.85, 0.05, 0.04, 0.03, 0.02, 0.01], heir: null, blood: true, term: 0, body: 'council', era: 7 },
  { key: 'confederation', say: [0.1, 0.3, 0.1, 0.1, 0.15, 0.25], heir: 'council', blood: false, term: 6, body: 'assembly', era: 3 },
] as const satisfies readonly FormDef[];
export type FormKey = (typeof FORMS)[number]['key'];
export const FORM = Object.fromEntries(FORMS.map(({ key }, n) => [key, n])) as Record<FormKey, number>;
export const FORM_DEFS: readonly FormDef[] = FORMS;

/** What a law can change. Everything is a factor around 1, `toll` a share of what trade earns. */
export const KNOBS = ['harvest', 'build', 'levy', 'guards', 'toll', 'crime', 'learn', 'reach', 'far', 'altar', 'spread'] as const;
export type KnobKey = (typeof KNOBS)[number];
export const KNOB = Object.fromEntries(KNOBS.map((key, n) => [key, n])) as Record<KnobKey, number>;
export const PLAIN: readonly number[] = KNOBS.map((key) => (key === 'toll' ? 0 : 1));

/** What an estate thinks of a law, −3..3, by the order of ESTATES; from which age it is known; what it changes. */
export interface StatuteDef {
  readonly key: string;
  readonly likes: readonly [number, number, number, number, number, number];
  readonly era?: number;
  readonly does?: Partial<Record<KnobKey, number>>;
  /** Which peoples would want it, and which rulers: points for all their heart. */
  readonly suits?: Partial<Record<ValueKey, number>>;
  readonly calls?: Partial<Record<TemperKey, number>>;
}

/** The first choice of each is what nobody ever had to write down. Order is part of the save format: only append. */
export const STATUTES = [
  { key: 'land', choices: [
    { key: 'common', likes: [0, -2, 0, 0, -1, 2], does: { harvest: 0.97 }, suits: { isolationist: 1.2, spiritual: 0.6 }, calls: { empathy: 0.6, tradition: 0.6 } },
    { key: 'private', likes: [0, 2, 0, 0, 2, -1], era: 3, does: { harvest: 1.06 }, suits: { mercantile: 1.6 }, calls: { enterprise: 0.8 } },
    { key: 'royal', likes: [2, -2, 0, -1, -1, -1], era: 3, does: { reach: 1.25 }, suits: { martial: 0.8 }, calls: { greed: 1, ambition: 0.6 } },
  ] },
  { key: 'heirs', choices: [
    { key: 'custom', likes: [0, 0, 0, 0, 0, 0] },
    { key: 'equal', likes: [-1, -1, 0, 0, 0, 2], era: 4, suits: { mercantile: 0.6 }, calls: { empathy: 1 } },
    { key: 'single', likes: [1, 2, 0, 0, 0, -1], era: 4, suits: { martial: 0.8 }, calls: { tradition: 0.6, ambition: 0.4 } },
  ] },
  { key: 'faith', choices: [
    { key: 'free', likes: [0, 0, 0, -1, 2, 1], suits: { mercantile: 0.8, scholarly: 1, spiritual: -1.4 }, calls: { intellect: 0.6, piety: -0.8 } },
    { key: 'state', likes: [1, 0, 0, 3, -1, 0], era: 3, does: { altar: 1.4, spread: 1.6 }, suits: { spiritual: 1.6 }, calls: { piety: 1.2 } },
    { key: 'persecution', likes: [0, -1, 1, 1, -2, -2], era: 4, does: { altar: 2.4, spread: 2.6 }, suits: { spiritual: 0.8, isolationist: 1 }, calls: { aggression: 0.8, piety: 0.8, empathy: -1 } },
  ] },
  { key: 'tax', choices: [
    { key: 'kind', likes: [-1, 1, 0, 0, 1, 0], does: { reach: 0.75 }, calls: { tradition: 0.8 } },
    { key: 'money', likes: [1, 0, 0, 0, -1, 0], era: 3 },
    { key: 'land', likes: [1, -3, 0, -1, 0, 2], era: 4, suits: { mercantile: 0.8 }, calls: { empathy: 0.8 } },
    { key: 'trade', likes: [1, 1, 0, 0, -3, 1], era: 4, does: { toll: 0.12 }, suits: { mercantile: -1, isolationist: 1 }, calls: { greed: 0.6 } },
  ] },
  { key: 'labor', choices: [
    { key: 'free', likes: [0, -1, 0, 0, 1, 2], suits: { mercantile: 0.8 }, calls: { empathy: 1 } },
    { key: 'corvee', likes: [1, 0, 0, 0, 0, -2], era: 3, does: { build: 1.3 }, suits: { expansionist: 0.8 }, calls: { ambition: 0.8 } },
    { key: 'serfdom', likes: [0, 3, 0, 0, -1, -3], era: 4, does: { harvest: 1.05, build: 1.1 }, suits: { martial: 1 }, calls: { empathy: -1.2, greed: 0.8 } },
  ] },
  { key: 'service', choices: [
    { key: 'volunteers', likes: [-1, 0, 1, 0, 1, 1], does: { levy: 0.85 }, suits: { martial: -1.2 }, calls: { empathy: 0.6 } },
    { key: 'draft', likes: [2, 0, 0, 0, -1, -2], era: 3, does: { levy: 1.35 }, suits: { martial: 1.2, isolationist: 0.4 }, calls: { aggression: 0.8 } },
    { key: 'professionals', likes: [2, -1, 3, 0, 0, 1], era: 6, does: { levy: 0.55, guards: 1.6 }, suits: { mercantile: 0.8, martial: 0.6 }, calls: { ambition: 0.6 } },
  ] },
  { key: 'trade', choices: [
    { key: 'free', likes: [0, 0, 0, 0, 3, 0], does: { toll: 0.03 }, suits: { mercantile: 1.6, isolationist: -1 }, calls: { enterprise: 0.8 } },
    { key: 'regulated', likes: [1, 0, 0, 0, -1, 1], era: 3, does: { toll: 0.09 }, suits: { isolationist: 0.6 }, calls: { tradition: 0.6 } },
    { key: 'monopoly', likes: [2, 1, 0, 0, -3, -1], era: 6, does: { toll: 0.2 }, suits: { mercantile: -1 }, calls: { greed: 1.2 } },
  ] },
  { key: 'justice', choices: [
    { key: 'custom', likes: [-1, 1, 0, 0, -1, 0], suits: { isolationist: 0.6 }, calls: { tradition: 0.8 } },
    { key: 'religious', likes: [0, 0, 0, 3, 0, 0], era: 3, does: { crime: 0.8 }, suits: { spiritual: 1.8 }, calls: { piety: 1 } },
    { key: 'written', likes: [1, -1, 0, -1, 2, 1], era: 4, does: { crime: 0.65 }, suits: { scholarly: 1.2 }, calls: { intellect: 0.8 } },
  ] },
  { key: 'power', choices: [
    { key: 'autonomous', likes: [-1, 1, 0, 0, 1, 1], does: { reach: 0.6, far: 0.5, levy: 0.85 }, suits: { isolationist: 1.2 }, calls: { loyalty: 0.4, empathy: 0.6, ambition: -0.8 } },
    { key: 'regional', likes: [0, 2, 0, 0, 0, 0], era: 3, does: { reach: 0.85, far: 0.8 }, suits: { martial: 0.6 }, calls: { tradition: 0.6 } },
    { key: 'central', likes: [2, -2, 1, 0, 0, -1], era: 4, does: { reach: 1.25, far: 1.3 }, suits: { expansionist: 0.8 }, calls: { ambition: 1 } },
  ] },
  { key: 'schooling', choices: [
    { key: 'family', likes: [0, 0, 0, 0, 0, 0], suits: { isolationist: 0.6 }, calls: { tradition: 0.6 } },
    { key: 'religious', likes: [0, 0, 0, 3, 0, 0], era: 3, does: { learn: 1.06, spread: 1.2 }, suits: { spiritual: 1.6 }, calls: { piety: 1 } },
    { key: 'town', likes: [0, 0, 0, -1, 2, 1], era: 4, does: { learn: 1.12 }, suits: { mercantile: 0.8, scholarly: 0.6 }, calls: { enterprise: 0.4 } },
    { key: 'state', likes: [2, 0, 0, -1, 1, 1], era: 6, does: { learn: 1.2 }, suits: { scholarly: 1.4 }, calls: { intellect: 1 } },
  ] },
] as const satisfies ReadonlyArray<{ readonly key: string; readonly choices: readonly StatuteDef[] }>;
export type StatuteKey = (typeof STATUTES)[number]['key'];
export const STATUTE = Object.fromEntries(STATUTES.map(({ key }, n) => [key, n])) as Record<StatuteKey, number>;
export const CHOICES: ReadonlyArray<readonly StatuteDef[]> = STATUTES.map(({ choices }) => choices);
/** Number of a choice within its law. */
export const choiceOf = (topic: StatuteKey, key: string): number => CHOICES[STATUTE[topic]].findIndex((one) => one.key === key);

export const POLITICS = {
  /** Ticks between two looks; every state has its turn after so many of them: twice a year. */
  every: 50,
  turns: 6,
  /** Power of an estate: per head by honor, per share of all money, per soldier, and what the crown has by itself. */
  power: { honor: 1, wealth: 90, soldier: 0.8, crown: 5, reign: 0.25 },
  /** Points of mood for each step of liking, for taxes above the usual, for a voice smaller than their weight, for bread and war; share of the way per year. */
  mood: { law: 3.2, tax: -18, voice: 60, hunger: -30, poor: -26, weary: -0.35, faith: 14, charm: 1.3, plenty: 10, unpaid: -25, pace: 0.7 },
  /** Loyalty of a town: points for each point of the mood of those who live there. */
  loyalty: 0.12,
  /** A form gives way when another one has been better by so many points, after so many years of it. */
  lead: 10,
  ripe: 3,
  /** Years after which a new form is settled: before that nobody thinks of another one. */
  settled: 6,
  /** Years between two laws, points a new law needs, points by which a ruler can force one through. */
  law: { every: 1.8, lead: 0.9, decree: 0.62, suits: 1.6, calls: 2 },
  /** Votes that are remembered; years for which nobody asks for a war again after it was refused. */
  kept: 12,
  told: 5,
  barred: 1.5,
} as const;

/** How rightful a crown is by the way it was won, 0..1. */
export const RIGHT: Record<ClaimKey, number> = {
  founder: 0.45, child: 0.45, council: 0.35, rival: 0.1, rebel: 0.15, revolt: 0.15, house: 0.38, worthiest: 0.38, elected: 0.4, strongest: 0.25, plot: 0, share: 0.38,
};

/** The chest of the state. Money is in worth of grain, as everywhere. */
export const TREASURY = {
  /** Usual yearly tax: per head in kind, share of a purse above a usual one, per building owned. */
  kind: 1.1,
  purse: 0.12,
  land: 5,
  /** Limits of the rate, and how fast a ruler changes it in a year. */
  rate: [0.4, 2.4],
  pace: 0.5,
  /** Share of all taxes that goes to the state; the rest stays in town. Share of it that is lost on the way for each tile. */
  share: 0.45,
  lost: 0.006,
  /** Rates above this one teach people to hide what they have: share for each point. */
  smuggle: [1, 0.35],
  /** Yearly pay: for a professional soldier, for an official, for the court; what the state gives for each scholar. */
  soldier: 7,
  official: 12,
  court: 24,
  scholar: 6,
  /** Years of spending a careful ruler wants to have in the chest; above twice as much the poorest towns get help. */
  reserve: 2,
  aid: 0.25,
} as const;

/** Money that a crown borrows from the rich houses of its land. */
export const CROWN_DEBT = {
  /** Loans at a time, share of a purse that a house risks, what the crown asks for (times what it lacks), and what is not worth the talk. */
  most: 3,
  share: 0.35,
  ahead: 2,
  least: 0.4,
  /** Name (0..1) below which nobody lends, and debts, in years of income, above which nobody does. */
  believes: 0.4,
  burden: 1.5,
  /** Years to pay it back; interest where the crown is trusted, and what a bad name adds. */
  years: 6,
  rate: 0.07,
  risk: 0.25,
  /** Rates missed in a row until it is bankrupt, what is left of its name, what it regains in a year, and years of shame. */
  missed: 4,
  broken: 0.35,
  heals: 0.035,
  shame: 12,
  /** What a broken promise does to authority (0..1), and to merchants and nobles (points). */
  weak: 0.14,
  anger: { merchants: 30, nobles: 14 }
} as const;

/** Offices: what somebody needs for them, and what good hands are worth. */
export const OFFICE = {
  seats: { elders: 5, council: 5, senate: 9, assembly: 9, parliament: 10, treasury: 1, courts: 2, governors: 1, taxmen: 2 } satisfies Record<OrganKey, number>,
  /** A good governor: points of loyalty at most. A judge: share of crime less. A treasurer: share more that arrives. */
  governor: 10,
  judge: 0.3,
  treasurer: 0.25,
  taxmen: 0.15,
} as const;

/** Those who want a throne that is not theirs. */
export const PLOTS = {
  /** Points that start one, and how likely it is in half a year from then on. */
  starts: 26,
  chance: 0.4,
  /** Strength it gains in half a year, chance to be found out, and what a court adds to that. */
  grows: 0.16,
  found: 0.1,
  court: 0.12,
  /** From this strength on they strike. */
  ready: 0.75,
  /** Loyalty of all towns after a throne was taken like this. */
  shock: -8,
  /** Share of a life after which a tired ruler lays down the crown, and the chance in half a year. */
  tired: [0.82, 0.12],
} as const;
