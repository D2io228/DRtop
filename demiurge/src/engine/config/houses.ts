import { RACES, type RaceKey } from './races';
import type { ValueKey } from './cultures';

/** Who follows a ruler: a law every culture has made for itself. Order is part of the save format: only append. */
export const LAWS = ['eldest', 'sons', 'daughters', 'youngest', 'elder', 'worthy', 'council', 'might'] as const;
export type LawKey = (typeof LAWS)[number];

/** What a law makes of blood and of merit. */
export interface Law {
  /** `line` = the next one by blood is meant, and merit counts for nothing; `house` = one of the house, but the best of them; `none` = blood is worth no more than a good word. */
  readonly blood: 'line' | 'house' | 'none';
  /** Children before grandchildren before brothers and sisters, or everybody of the house in one row. */
  readonly near: boolean;
  readonly youngest: boolean;
  readonly before: 'sons' | 'daughters' | null;
  /** Points for the strength of an arm, for each point of a fighter. */
  readonly might: number;
}

const LINE: Law = { blood: 'line', near: true, youngest: false, before: null, might: 0 };

export const LAW: Record<LawKey, Law> = {
  eldest: LINE,
  sons: { ...LINE, before: 'sons' },
  daughters: { ...LINE, before: 'daughters' },
  youngest: { ...LINE, youngest: true },
  elder: { ...LINE, near: false },
  worthy: { ...LINE, blood: 'house' },
  council: { ...LINE, blood: 'none' },
  might: { ...LINE, blood: 'none', might: 34 },
};

/** How often a culture of each people comes up with each law, by the order of LAWS; and what its values add to that. */
const CUSTOM: Record<RaceKey, readonly number[]> = {
  human: [3, 1.5, 1.5, 0.8, 0.8, 1, 1.4, 0.3],
  elf: [1.2, 1, 1, 0.4, 3, 1.4, 2.2, 0],
  dwarf: [2, 1.2, 1.2, 1, 2.4, 1.6, 0.8, 0.4],
  orc: [0.8, 0.8, 0.8, 1, 0.4, 1.8, 0.3, 4],
};
export const CUSTOMS_OF: ReadonlyArray<readonly number[]> = RACES.map(({ key }) => CUSTOM[key]);
export const LAW_LEANS: Partial<Record<ValueKey, readonly LawKey[]>> = {
  martial: ['might', 'worthy'], mercantile: ['council', 'eldest'], scholarly: ['council', 'worthy'], spiritual: ['elder'], isolationist: ['elder', 'youngest'],
};

export const HOUSE = {
  /** Generations from a crown that still belong to a ruling house: a grandchild does, a grandchild's child does not. */
  reach: 2,
  /** Towns from which on a land is divided between children where all inherit alike, and how often; share of a childhood after which a child can wear a crown. */
  shares: 4,
  divides: 0.5,
  child: 0.3,
  /** What a claim by blood begins with, what each place in line costs, and what is left at least. No merit reaches it. */
  blood: 150,
  place: 7,
  least: 90,
  /** A member of the house where the best of them is meant; the child of a ruler where blood is not asked for. */
  worthy: 80,
  known: 8,
  /** Share of a life after which nobody is chosen any more where the oldest of the house rules. */
  oldest: 0.92,
  /** Years between two looks at who is left. */
  every: 60,
  /** Chance that a daughter culture has another law than its mother. */
  reform: 0.35,
  /** Points of loyalty per year for a house that has ruled here for long, and at most; and where a house begins that has taken the throne from another. */
  honor: [0.12, 5],
  strange: -11,
  /** Points of opinion: the same house on both thrones, and a marriage between the two houses. */
  same: 14,
  wed: 8,
  /** Points of a wedding between two houses, and tiles to the towns where they look for it. */
  match: 18,
  far: 110,
  /** Points for a fight over the throne: blood of the last ruler, a law of one's own city that says otherwise, and an older one who was passed over. */
  rival: { blood: 9, custom: 12, older: 7 },
  /** Rulers, or years on a throne, from which the end of a house is news. */
  notable: { rulers: 2, years: 25 },
} as const;
