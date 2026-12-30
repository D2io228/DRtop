/** Things that are shot. Order is part of the save format: only append. */
export const SHOT = { arrow: 0, stone: 1, ball: 2, iron: 3 } as const;
interface Shot {
  /** Tiles per second over the ground. */
  speed: number;
  /** Height at which it starts and at which it should arrive, in tiles. */
  from: number;
  to: number;
  /** Tiles around the place of impact in which it hits whom it was meant for, and anybody else on that side. */
  meant: number;
  reach: number;
  /** Seconds it stays in the ground; 0 = it breaks where it lands. */
  sticks: number;
}
/** By SHOT. They fly in the gravity of all bodies, so a far shot rises high. */
export const SHOTS: readonly Shot[] = [
  { speed: 12, from: 0.7, to: 0.4, meant: 0.95, reach: 0.45, sticks: 9 },
  { speed: 7.5, from: 1.4, to: 0.4, meant: 0, reach: 0, sticks: 0 },
  { speed: 26, from: 0.7, to: 0.5, meant: 0.8, reach: 0.4, sticks: 0 },
  { speed: 17, from: 0.8, to: 0.4, meant: 0, reach: 0, sticks: 0 },
];
export const FLYING = {
  /** Most things in the air or in the ground at the same time. */
  most: 900,
  /** Tiles that a bad shot goes astray, at least and per tile of the way. */
  astray: [1, 0.12],
  /** Seconds before the end in which a spent arrow fades. */
  fades: 2,
  /** Zoom from which they are drawn, and CSS pixels of a dot at least. */
  zoom: 5,
} as const;

/** Two armies in the field: they form lines, close in, and fight until one side has had enough. */
export const BATTLE = {
  /** Tiles between two banners at which a battle begins, and at which others come to help. */
  sight: 15,
  /** An army that is still gathering is left alone until so many have come, unless the enemy is this near. */
  gathered: 0.55,
  surprise: 8,
  /** Seconds they take at least and at most to form lines, and at most to come to blows. */
  forms: 3,
  deploy: 9,
  closing: 16,
  /** Seconds after which the one with less heart withdraws, and seconds in which the winner runs after the others. */
  long: 48,
  chase: 4,
  /** Tiles between two ranks and two files of a line, and people per rank for each rank there is. */
  rank: 0.9,
  file: 0.85,
  broad: 3.4,
  widest: 18,
  /** Tiles between two lines at which they run at each other, and the pace of a line that closes in, compared with a walk. */
  clash: 5,
  pace: 1.1,
  /** Share of archers from which a side shoots from where it stands, as long as it is not reached. */
  shooters: 0.7,
  /** Tiles in which somebody looks for an enemy: in the turmoil, at arm's length, a general, and while the enemy runs. */
  seeks: 13,
  guard: 2.4,
  general: 4,
  pursue: 7,
  /** How much people want to stand by the others while it lasts. */
  wish: 1.45,
  /** Share of a blow or an arrow that is not parried by somebody in the ranks: a battle takes longer than a brawl. */
  parry: 0.42,
  /** In the ranks archers send their arrows farther than alone, high over the heads of the others. */
  volley: 1.35,
  /** Chance per thought that the feet of a fighter raise dust. */
  dust: 0.22,
  /** Heart, in points of 100. An army runs when it has less than `breaks`. */
  morale: {
    breaks: 20,
    /** Points per point of skill of the general, for each share of the own people and of the others that has fallen, for being half as strong, for tiredness, for fighting before the own houses, for having just lost the general. */
    general: 55,
    fallen: -100,
    gains: 60,
    odds: 18,
    tired: -14,
    home: 8,
    leaderless: -20,
    alone: -14,
  },
  /** Seconds for which the death of a general is felt. */
  shock: 12,
  /** Seconds a beaten army runs, and the share of its people that is not seen again under this banner. */
  flees: 9,
  scattered: 0.3,
  /** Share of those who set out from which an army goes on after a battle. */
  goesOn: 0.5,
  /** Points of the war for a won battle, as shares of `WAR.score.battle`: at least, and for each person who stood on the other side. */
  worth: [0.35, 0.03],
} as const;

/** What is left where a battle was fought. */
export const FIELD = {
  /** Years until grass has grown over everything, and most places at a time. */
  years: 14,
  most: 40,
  /** Tiles around the middle: at least, for the square root of everybody who fought, and at most. */
  radius: 1.5,
  spread: 0.55,
  widest: 8,
  /** Things that lie there: for everybody who fought and for everybody who fell, and at most. More of them belong to the losers. */
  lost: 0.12,
  perFallen: 0.7,
  remains: 26,
  losers: 0.68,
  /** The fallen for whom a mound is raised. */
  grave: 3,
} as const;

/** Marks of war on the map, seen from above. */
export const WAR_MARKS = {
  /** Below this zoom. */
  zoom: 9,
  /** CSS pixels of a dot over a battle, and over an old battlefield. */
  large: 3,
  small: 1.5,
  /** CSS pixels by which the swords of a battle stand above its middle: clear of the banners and their numbers. */
  above: 54,
  /** Share of the years of a battlefield for which it is marked, and how solid the mark is at first and at last. */
  old: 0.45,
  pale: [0.85, 0.25],
  /** Least radius of the ring around a siege, in CSS pixels. */
  ring: 30,
} as const;
