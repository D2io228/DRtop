/**
 * What people are remembered for, and the renown it brings each time.
 * Order is part of the save format: only append.
 */
export const FEATS = [
  { key: 'dragon', points: 60 },
  { key: 'stood', points: 10 },
  { key: 'champion', points: 22 },
  { key: 'foe', points: 2.5 },
  { key: 'beast', points: 1.2 },
  { key: 'battle', points: 16 },
  { key: 'defeat', points: 0 },
  { key: 'fought', points: 1.5 },
  { key: 'city', points: 22 },
  { key: 'freed', points: 14 },
  { key: 'raid', points: 5 },
  { key: 'war', points: 14 },
  { key: 'crown', points: 20 },
  { key: 'throne', points: 12 },
  { key: 'reign', points: 4 },
  { key: 'settler', points: 10 },
  { key: 'master', points: 10 },
  { key: 'pact', points: 4 },
  { key: 'age', points: 16 },
  { key: 'built', points: 5 },
  { key: 'journey', points: 0.2 },
  { key: 'escape', points: 3 },
  { key: 'peace', points: 5 },
  { key: 'faith', points: 45 },
  { key: 'convert', points: 0.4 },
  { key: 'undead', points: 1.4 },
  { key: 'deserter', points: -2 },
  { key: 'discovery', points: 14 },
  { key: 'insight', points: 5 },
] as const;
export type FeatKey = (typeof FEATS)[number]['key'];
export const FEAT = Object.fromEntries(FEATS.map(({ key }, n) => [key, n])) as Record<FeatKey, number>;

/** Deeds one person is remembered for; beyond that the smallest is forgotten, but not the renown it brought. */
export const FEATS_MOST = 14;

/** What people make of renown. Order is part of the save format: only append. */
export const FAME = [
  { key: 'nobody', from: 0 },
  { key: 'known', from: 8 },
  { key: 'respected', from: 22 },
  { key: 'famous', from: 50 },
  { key: 'legendary', from: 110 },
] as const;
export type FameKey = (typeof FAME)[number]['key'];

/**
 * Names that are earned. A heavier one takes the place of a lighter one, never the other way round; from `GREAT` on the
 * whole land hears of it; among equals it is a matter of chance. What each of them takes is in `folk/Titles`. Order is part of the save format: only append.
 */
export const TITLES = [
  { key: 'dragonslayer', weight: 100 },
  { key: 'great', weight: 90 },
  { key: 'conqueror', weight: 80 },
  { key: 'kingslayer', weight: 75 },
  { key: 'victorious', weight: 60 },
  { key: 'peaceful', weight: 57 },
  { key: 'good', weight: 57 },
  { key: 'just', weight: 57 },
  { key: 'cruel', weight: 57 },
  { key: 'proud', weight: 57 },
  { key: 'grim', weight: 57 },
  { key: 'merry', weight: 57 },
  { key: 'pious', weight: 57 },
  { key: 'careful', weight: 57 },
  { key: 'steadfast', weight: 57 },
  { key: 'founder', weight: 55 },
  { key: 'terrible', weight: 54 },
  { key: 'bold', weight: 53 },
  { key: 'fierce', weight: 52 },
  { key: 'wise', weight: 51 },
  { key: 'undying', weight: 44 },
  { key: 'silvertongue', weight: 42 },
  { key: 'bearslayer', weight: 40 },
  { key: 'wolfsbane', weight: 38 },
  { key: 'pathfinder', weight: 36 },
  { key: 'ironhand', weight: 30 },
  { key: 'stonehand', weight: 30 },
  { key: 'greenhand', weight: 30 },
  { key: 'keeneye', weight: 30 },
  { key: 'goldhand', weight: 30 },
  { key: 'learned', weight: 30 },
  { key: 'swordhand', weight: 30 },
  { key: 'farwalker', weight: 26 },
  { key: 'prophet', weight: 72 },
  { key: 'apostle', weight: 46 },
  { key: 'shepherd', weight: 30 },
  { key: 'gravewarden', weight: 47 },
] as const;
export type TitleKey = (typeof TITLES)[number]['key'];
export const GREAT = 50;

export const RENOWN = {
  /** What a name has to have done: enemies, cities, battles, bears, wolves, escapes, pacts, journeys, believers. */
  foes: 3,
  cities: 2,
  battles: 2,
  bears: 3,
  wolves: 6,
  escapes: 2,
  pacts: 3,
  journeys: 30,
  /** People won over by the sermons of one. */
  converts: 40,
  /** Dead laid to rest. */
  risen: 8,
  /** Tens of years under one ruler, of peace and all together, and renown that makes a ruler great. */
  peace: 3,
  reigns: 2,
  great: 150,
  /** Years on the throne, and years in a row without a war, that count as one deed. */
  reign: 10,
  /** Points of a claim to the throne, of a match, and of leading others, per point of renown, and the most it can bring. */
  claim: [0.6, 40],
  match: [0.2, 14],
  lead: [0.012, 0.3],
  /** What years with a weapon in hand add to leading others, counted from what is usual. */
  drilled: 0.15,
  /** Warmth between two who came out of the same battle, for the winners and for the beaten. */
  comrades: [16, 7],
  /** How many others in the line somebody remembers. */
  line: 2,
} as const;
