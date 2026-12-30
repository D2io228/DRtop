import type { EventType } from '../EventBus';
import { TICKS_PER_SEASON, yearsToTicks } from './time';

/** What the Chronicle remembers, and how much of it. */
export const CHRONICLE = {
  /** Ticks between two looks at the kingdoms and at the age. */
  every: TICKS_PER_SEASON,
  /** Events it holds at most, and how many are forgotten at once: small ones first, historic ones never. */
  limit: 6000,
  forgets: 600,
  /** Lines the panel shows at once, and how many more with every click. */
  page: 60,
  /** An event belongs to the nearest city if there is one within this many tiles. */
  near: 28,
  /** Fires, battles and meteors are told by their size: tiles, people, dead. */
  blaze: [120, 600],
  battle: [50, 160],
  impact: 12,
  /** The same famine is not told again within this many ticks. */
  famine: yearsToTicks(4),
} as const;

/** What an age can be about. Order is part of the save format: only append. */
export const THEMES = ['silence', 'dawn', 'war', 'plague', 'undead', 'dragon', 'faith', 'empire', 'peace', 'settlers', 'learning', 'ruin', 'famine', 'ruler', 'frost'] as const;
export type ThemeKey = (typeof THEMES)[number];

/** How much each kind of event says about a time, in points. */
export const AGE_POINTS = {
  war: { 'war.declared': 5, 'war.joined': 1, 'battle.ended': 7, 'city.captured': 11, 'city.razed': 16, 'siege.lifted': 5, 'raid.struck': 3 },
  dragon: { 'dragon.came': 30, 'dragon.raid': 30, 'dragon.beaten': 5, 'dragon.slain': 20 },
  faith: { 'faith.founded': 26, 'faith.split': 34, 'crown.faith': 6, 'city.faith': 4 },
  settlers: { 'city.founded': 9, 'kingdom.founded': 6 },
  learning: { 'era.reached': 9, 'discovery.made': 1.5 },
  ruin: { 'city.revolted': 14, 'kingdom.fallen': 18, 'kingdom.split': 30, 'ruler.deposed': 14, 'city.abandoned': 9 },
  famine: { 'city.famine': 13, 'drought.began': 4, 'city.left': 14 },
} as const satisfies Partial<Record<ThemeKey, Partial<Record<EventType, number>>>>;

/** Ages: what the world remembers a time for. */
export const AGE = {
  /** Years that count, and the years an age lasts at least. */
  window: 10,
  least: 14,
  /** After so many years people begin to grow tired of it: points lost with every further year. */
  tires: [22, 3],
  /** What has to come together for a new age, and how much more of it than of the present one. */
  begins: 58,
  ahead: 10,
  /** Years after the least in which the reason for its name is forgotten: until then a new age has to outweigh it. */
  fades: 24,
  /** No reason counts for more than this. */
  most: 110,
  /** A theme that has just been is not news: points lost for every age since, up to three. */
  worn: [40, 25, 10],
  /** Points for the first kingdom that reaches an era, instead of those for the others. */
  pioneer: 24,
  /** Kingdoms in a usual world: events are weighed against it. Fewer than `realms` make neither an empire nor a peace. */
  usual: 9,
  realms: 3,
  /** Points per share of the people who have died, or risen. */
  toll: 700,
  /** Degrees below the usual from which on a time is remembered for its cold, and points per degree beyond that. */
  cold: [2, 26],
  /** Share of all people, and of a life, from which on an empire and a reign count; and points per share beyond that. */
  empire: [0.3, 220],
  reign: [0.25, 140],
  /** Points for perfect peace, and what everything that disturbs it takes away. */
  calm: [80, 16],
} as const;

/** `histtest`: ages there must have been, the share of events that lead somewhere, and mistakes the console lists. */
export const HIST_TEST = { seeds: 1, years: 200, ages: 3, live: 0.95, flaws: 8 } as const;
