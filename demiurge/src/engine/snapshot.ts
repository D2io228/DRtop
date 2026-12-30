import type { Calling, MapModeId, PresetId, Season, SliderId, StageId } from './config';
import type { Settings } from './Settings';
import type { ToastView } from './Toasts';
import type { KingdomRow, KingdomView } from '../inspect/kingdom';
import type { AtlasView } from '../inspect/atlas';
import type { SocietyRow } from '../inspect/townMaps';
import type { InspectorModel } from '../inspect/model';
import type { LegendRow, Lives } from '../inspect/legends';
import type { StatsView } from '../inspect/stats';
import type { AgeGroup, RealmStoryRow, StoryView } from '../inspect/story';
import type { TaleLine, TopicId } from '../inspect/tales';
import type { RelationState } from '../inspect/relations';
import type { PastWarView, WarView } from '../inspect/war';
import type { BrushShape } from '../powers/Brush';
import type { PowerCategory } from '../powers/types';
import type { ErrorEntry } from './Diagnostics';
import type { ConsoleLine } from './console/ConsoleLog';

/** Everything React is allowed to know. Published ~5 times per second, slice by slice. */
export interface UiSnapshot {
  flow: FlowSlice;
  creator: CreatorSlice;
  time: TimeSlice;
  world: WorldSlice;
  view: ViewSlice;
  life: LifeSlice;
  /** Empty while neither the map of kingdoms nor that of relations is shown. */
  realms: readonly RealmRow[];
  /** The same for the map of cultures. */
  cultures: readonly CultureRow[];
  /** The same for the map of faiths. */
  faiths: readonly FaithRow[];
  /** Standing trade routes, the richest first; empty while their map is closed. */
  routes: readonly RouteRow[];
  /** What a map of society says about towns or families; empty while none is open. */
  society: readonly SocietyRow[];
  /** null while the Population popover is closed. */
  population: PopulationSlice | null;
  /** null while the Kingdoms panel is closed. */
  kingdoms: KingdomsSlice | null;
  /** null while the Chronicle is closed. */
  chronicle: ChronicleSlice | null;
  power: PowerSlice;
  /** null while nothing is selected. */
  inspector: InspectorModel | null;
  shell: ShellSlice;
  settings: Settings;
  /** null while the performance overlay is closed: nobody pays for numbers nobody sees. */
  perf: PerfSlice | null;
  /** Set while a world lives ahead without being drawn. */
  forward: ForwardSlice | null;
  toasts: readonly ToastView[];
  consoleLines: readonly ConsoleLine[];
  errors: readonly ErrorEntry[];
}

export interface TimeSlice {
  year: number;
  season: Season;
  /** 0..1, rounded, so the slice does not change on every snapshot. */
  seasonProgress: number;
  paused: boolean;
  speedIndex: number;
  /** Set only while ticks are being dropped. */
  effectiveSpeed: number | null;
}

/** Which screen the player is on, and how far a world being built has come. */
export interface FlowSlice {
  screen: 'creator' | 'generating' | 'playing';
  stage: StageId;
  /** 0..1 in whole percent. */
  progress: number;
  name: string;
  /** Years that have gone by while ages pass; null while a new world is made. */
  years: number | null;
}

export interface ForwardSlice {
  /** 0..1 */
  progress: number;
  note: string;
}

export interface CreatorSlice {
  seed: string;
  seedValid: boolean;
  name: string;
  size: number;
  preset: PresetId;
  sliders: Readonly<Record<SliderId, number>>;
  /** Of the preview; null until the first one is ready. */
  stats: { land: number; mountains: number; rivers: number; lakes: number } | null;
}

export interface WorldSlice {
  name: string;
  seed: string;
}

export interface ViewSlice {
  mapMode: MapModeId;
  /** The people whose taste the map of good places shows. */
  race: number;
}

/** How a kingdom stands to the one whose relations the map shows. */
export type Stance = RelationState | 'own' | 'unknown';

/** One kingdom in the legend of the political map, the largest first. */
export interface RealmRow {
  id: number;
  name: string;
  color: number;
  cities: number;
  people: number;
  era: number;
  /** On the map of relations; null on the map of kingdoms. */
  stance: Stance | null;
}

/** One culture in the legend of its map, the largest first. */
export interface CultureRow {
  id: number;
  name: string;
  race: number;
  cities: number;
  people: number;
}

/** One faith in the legend of its map, the largest first. */
export interface RouteRow {
  id: number;
  /** "Oakford and Westmoor". */
  name: string;
  sea: boolean;
  closed: boolean;
  /** Per year, in whole numbers. */
  worth: number;
  /** The good that is worth most: GOOD, or -1. */
  good: number;
}

export interface FaithRow {
  id: number;
  name: string;
  race: number;
  sign: number;
  branch: boolean;
  cities: number;
  people: number;
}

export interface KingdomsSlice {
  rows: readonly KingdomRow[];
  wars: readonly WarView[];
  past: readonly PastWarView[];
  /** The one the player has opened, or null for the list. */
  open: KingdomView | null;
}

/** The open page of the Chronicle. */
export interface ChronicleSlice {
  readonly tab: 'world' | 'realms' | 'legends' | 'stats' | 'atlas';
  /** "The Quiet Years, since year 31". */
  readonly age: string;
  /** The least weight that is shown, and the topics. */
  readonly weight: number;
  readonly topics: readonly TopicId[];
  readonly latest: boolean;
  /** How many stories lie on top of each other. */
  readonly depth: number;
  /** The open story and its lines; null = the whole world, age by age, or the list of kingdoms. */
  readonly story: StoryView | null;
  readonly lines: readonly TaleLine[];
  readonly groups: readonly AgeGroup[];
  readonly realms: readonly RealmStoryRow[];
  /** The notable people, and which of them are shown. */
  readonly legends: readonly LegendRow[];
  readonly lives: Lives;
  readonly callings: readonly Calling[];
  /** The numbers, while they are being looked at. */
  readonly stats: StatsView | null;
  /** The open page of the atlas. */
  readonly atlas: AtlasView | null;
  /** Lines or people that are not shown yet. */
  readonly left: number;
}

/** The power in hand and the brush it uses. */
export interface PowerSlice {
  category: PowerCategory;
  power: string;
  size: number;
  shape: BrushShape;
  strength: number;
  /** Degrees the player wants, and those the air has reached; null while no dial is shown. */
  climate: { wish: number; now: number } | null;
}

/** Counters in the top bar. */
export interface LifeSlice {
  animals: number;
  people: number;
  trees: number;
}

export interface SpeciesRow {
  count: number;
  /** Over the last year. */
  trend: -1 | 0 | 1;
  /** One value per season, oldest first. */
  history: readonly number[];
  peak: number;
  births: number;
  deaths: number;
}

export interface PopulationSlice {
  rows: readonly SpeciesRow[];
  /** Years the curves cover. */
  years: number;
}

export interface ShellSlice {
  settingsOpen: boolean;
  /** The "New World" question is on screen. */
  confirmOpen: boolean;
  mapMenuOpen: boolean;
  /** The cut through the world is on screen. */
  sectionOpen: boolean;
  /** The question how many years shall go by is on screen. */
  agesOpen: boolean;
  populationOpen: boolean;
  kingdomsOpen: boolean;
  chronicleOpen: boolean;
  /** Number of the kingdom opened in the panel; 0 = the list. */
  kingdom: number;
  consoleOpen: boolean;
  controlsOpen: boolean;
  galleryOpen: boolean;
  fullscreen: 'off' | 'native' | 'maximized';
  /** Panels blur the world behind them; off when frames take too long. */
  frost: boolean;
  /** Set by the `crashtest panel` command to prove that UI errors stay isolated. */
  crashPanel: boolean;
}

export interface UnitCost {
  id: string;
  kind: 'system' | 'layer';
  ms: number;
  suspended: boolean;
}

export interface PerfSlice {
  fps: number;
  fpsLow: number;
  frameMs: number;
  simMs: number;
  renderMs: number;
  bakeMs: number;
  /** Terrain chunks baked per second, and kept in memory. */
  particles: number;
  animalsSeen: number;
  treesSeen: number;
  chunksBaked: number;
  chunksCached: number;
  ticksPerFrame: number;
  speed: number;
  effectiveSpeed: number;
  /** Adaptive quality: level and the highest one. */
  quality: number;
  qualityMax: number;
  units: UnitCost[];
}
