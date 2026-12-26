import type { SoundId } from '../Effects';
import type { Season } from './time';

export const AUDIO = {
  /** Loudness follows the square of a slider, which the ear hears as even steps. */
  taper: 2,
  /** Seconds in which volumes glide to a new value. */
  glide: 0.06,
  compressor: { threshold: -18, knee: 14, ratio: 5, attack: 0.004, release: 0.22 },
  /** Peaks above this are rounded off, so nothing can clip. */
  ceiling: 0.82,
  /** Reverb: seconds, how fast it decays, and its loudness. */
  room: { seconds: 1.8, decay: 3, gain: 0.9 },
  noiseSeconds: 4,
  /** Every sound varies: share of the pitch, and decibels. */
  pitchJitter: 0.04,
  gainJitterDb: 1.5,
  /** Most effect voices at one time. */
  voices: 36,
  /** Stereo position at the edge of the screen; loudness there, and how fast it fades beyond. */
  pan: 0.75,
  edge: 0.55,
  beyond: 2.6,
  /** A stopped world is quieter. */
  paused: 0.4,
} as const;

export const VOLUMES = ['master', 'music', 'effects', 'ambience'] as const;
export type VolumeId = (typeof VOLUMES)[number];
export const DEFAULT_VOLUME: Record<VolumeId, number> = { master: 0.7, music: 0.35, effects: 0.7, ambience: 0.7 };

/** Sounds of the interface: the same everywhere on screen. */
export const UI_SOUNDS = [
  'hover', 'click', 'tick', 'select', 'pick', 'pause', 'resume', 'open', 'close', 'note', 'alert', 'deny', 'begin', 'age',
] as const;
export type UiSoundId = (typeof UI_SOUNDS)[number];

export interface SoundRule {
  gain: number;
  /** Voices at one time, and milliseconds between two starts. */
  voices: number;
  restMs: number;
  /** Zoom where it can first be heard, and where it is at full loudness. */
  from: number;
  near: number;
  /** Share of the reverb. */
  room: number;
  /** Tiles per second, for sounds that arrive after the light. */
  speed?: number;
  /** Carries this many times farther beyond the edge of the screen. */
  carry?: number;
}

/** What each people plays when it has something to say, in the order of RACES. */
export const SIGNATURE: readonly SoundId[] = ['bells', 'harp', 'deephorn', 'drums'];

const rule = (gain: number, voices: number, restMs: number, from: number, near: number, room: number, more: Partial<SoundRule> = {}): SoundRule =>
  ({ gain, voices, restMs, from, near, room, ...more });

export const SOUND_RULES: Record<SoundId, SoundRule> = {
  ignite: rule(0.5, 3, 90, 0, 10, 0.12),
  crackle: rule(0.6, 4, 45, 2, 14, 0.06),
  thunder: rule(1, 2, 180, 0, 3, 0.5, { speed: 55, carry: 4 }),
  whistle: rule(0.32, 3, 60, 0, 4, 0.35, { carry: 3 }),
  boom: rule(1.15, 3, 60, 0, 3, 0.45, { carry: 5 }),
  splash: rule(0.45, 5, 40, 1, 12, 0.14),
  thud: rule(0.7, 6, 30, 1, 10, 0.08),
  whoosh: rule(0.8, 3, 60, 1, 8, 0.1),
  spawn: rule(0.4, 5, 40, 0, 6, 0.2),
  poof: rule(0.4, 4, 50, 0, 6, 0.12),
  sheep: rule(0.3, 2, 900, 8, 18, 0.12),
  deer: rule(0.3, 2, 900, 8, 18, 0.15),
  rabbit: rule(0.16, 2, 900, 9, 18, 0.1),
  wolf: rule(0.3, 2, 700, 8, 18, 0.18),
  howl: rule(0.34, 2, 5000, 4, 14, 0.6),
  bear: rule(0.42, 2, 900, 7, 18, 0.15),
  fish: rule(0.2, 2, 500, 8, 18, 0.1),
  hurt: rule(0.24, 2, 800, 7, 20, 0.1),
  hiss: rule(0.22, 3, 90, 1, 12, 0.08),
  chime: rule(0.34, 4, 70, 0, 6, 0.6),
  treefall: rule(0.36, 3, 420, 2, 12, 0.14),
  rumble: rule(0.45, 3, 220, 1, 10, 0.12),
  blip: rule(0.4, 1, 180, 0, 0, 0.05),
  human: rule(0.2, 2, 700, 9, 20, 0.12),
  elf: rule(0.18, 2, 800, 9, 20, 0.3),
  dwarf: rule(0.24, 2, 700, 9, 20, 0.14),
  orc: rule(0.28, 2, 700, 8, 20, 0.14),
  hit: rule(0.34, 3, 90, 5, 16, 0.08),
  chop: rule(0.3, 4, 90, 5, 18, 0.16),
  hammer: rule(0.26, 4, 80, 5, 18, 0.12),
  dig: rule(0.2, 3, 120, 8, 22, 0.04),
  rustle: rule(0.18, 3, 110, 8, 22, 0.03),
  bow: rule(0.24, 3, 100, 6, 18, 0.06),
  pick: rule(0.24, 4, 90, 5, 18, 0.2),
  anvil: rule(0.2, 3, 90, 5, 18, 0.24),
  coin: rule(0.22, 2, 200, 7, 20, 0.12),
  horn: rule(0.42, 2, 900, 0, 9, 0.5, { carry: 2 }),
  clash: rule(0.3, 3, 100, 4, 16, 0.18),
  bless: rule(0.4, 2, 120, 0, 5, 0.75),
  curse: rule(0.5, 2, 120, 0, 5, 0.6),
  fertility: rule(0.38, 2, 120, 0, 5, 0.5),
  gift: rule(0.4, 2, 120, 0, 5, 0.8),
  bells: rule(0.26, 1, 2600, 2, 14, 0.6),
  harp: rule(0.26, 1, 2600, 2, 14, 0.7),
  deephorn: rule(0.3, 1, 2600, 2, 14, 0.5),
  drums: rule(0.34, 1, 2600, 2, 14, 0.4),
  freeze: rule(0.5, 1, 900, 0, 5, 0.8, { carry: 3 }),
  swelter: rule(0.5, 1, 900, 0, 5, 0.5, { carry: 3 }),
  surge: rule(0.46, 2, 700, 1, 14, 0.4, { carry: 1.5 }),
  twister: rule(0.5, 3, 300, 1, 12, 0.3, { carry: 2 }),
  blizzard: rule(0.55, 2, 900, 1, 20, 0.5, { carry: 3 }),
  dawn: rule(0.42, 1, 1500, 0, 5, 0.7, { carry: 3 }),
  cradle: rule(0.18, 1, 2600, 7, 20, 0.4),
  wedding: rule(0.22, 1, 2600, 4, 18, 0.6),
  quarrel: rule(0.26, 2, 900, 8, 20, 0.12),
  mastery: rule(0.2, 1, 1800, 5, 18, 0.5),
  songs: rule(0.3, 1, 3000, 2, 14, 0.8, { carry: 2 }),
  acclaim: rule(0.26, 1, 2000, 2, 14, 0.6),
  quill: rule(0.24, 2, 700, 9, 22, 0.02),
  door: rule(0.13, 2, 420, 9, 22, 0.08),
  stow: rule(0.17, 3, 160, 8, 22, 0.06),
  fanfare: rule(0.3, 1, 2600, 2, 13, 0.6),
  knell: rule(0.4, 1, 2600, 1, 11, 0.8, { carry: 2 }),
  accord: rule(0.3, 1, 1200, 2, 13, 0.6),
  warhorn: rule(0.42, 2, 2200, 0, 14, 0.8, { carry: 3 }),
  spurn: rule(0.28, 1, 1200, 2, 13, 0.35),
  madness: rule(0.42, 2, 200, 0, 5, 0.6),
  discord: rule(0.44, 2, 200, 0, 5, 0.6),
  calm: rule(0.42, 1, 600, 0, 5, 0.8, { carry: 2 }),
  inspire: rule(0.42, 1, 600, 0, 5, 0.7, { carry: 2 }),
  heroic: rule(0.42, 1, 900, 0, 5, 0.7, { carry: 2 }),
  sermon: rule(0.26, 2, 1400, 4, 17, 0.4),
  prayer: rule(0.18, 1, 2600, 6, 19, 0.6),
  prophecy: rule(0.34, 1, 2600, 1, 13, 0.8, { carry: 2 }),
  schism: rule(0.36, 1, 2600, 1, 13, 0.6, { carry: 2 }),
  revelation: rule(0.44, 1, 600, 0, 5, 0.8, { carry: 2 }),
  plague: rule(0.42, 1, 1600, 0, 9, 0.6, { carry: 2 }),
  cough: rule(0.2, 3, 240, 7, 20, 0.05),
  rise: rule(0.34, 3, 180, 3, 16, 0.4),
  groan: rule(0.3, 2, 900, 4, 18, 0.3, { carry: 1.4 }),
  bite: rule(0.28, 3, 140, 5, 18, 0.12),
  crumble: rule(0.26, 3, 140, 5, 18, 0.15),
  latch: rule(0.34, 1, 700, 2, 14, 0.3, { carry: 1.5 }),
  roar: rule(0.6, 2, 500, 0, 6, 0.7, { carry: 3 }),
  wingbeat: rule(0.5, 3, 200, 2, 14, 0.3, { carry: 1.5 }),
  dragonfire: rule(0.4, 2, 260, 1, 11, 0.3, { carry: 2 }),
  snore: rule(0.75, 1, 2400, 6, 18, 0.3),
  chomp: rule(0.26, 2, 160, 5, 17, 0.15),
  scales: rule(0.26, 3, 90, 4, 16, 0.2),
  impact: rule(0.6, 1, 600, 0, 6, 0.6, { carry: 2 }),
  wardrum: rule(0.5, 2, 900, 1, 12, 0.35, { carry: 2 }),
  warcry: rule(0.42, 2, 1500, 1, 13, 0.5, { carry: 2 }),
  cheer: rule(0.36, 1, 2600, 1, 13, 0.5, { carry: 1.5 }),
  hymn: rule(0.28, 1, 2600, 2, 15, 0.8, { carry: 1.5 }),
  fading: rule(0.36, 1, 2600, 0, 12, 1, { carry: 3 }),
  relief: rule(0.32, 1, 2600, 0, 13, 0.7, { carry: 2 }),
  quake: rule(1.1, 2, 700, 0, 3, 0.4, { carry: 6 }),
  crack: rule(0.6, 4, 90, 1, 12, 0.25, { carry: 1.5 }),
  eruption: rule(1.1, 3, 260, 0, 3, 0.5, { speed: 60, carry: 6 }),
  magma: rule(0.5, 2, 1100, 2, 12, 0.2, { carry: 1.5 }),
  creak: rule(0.34, 2, 500, 5, 14, 0.1),
  gull: rule(0.2, 2, 1400, 6, 16, 0.3),
};

export const UI_RULES: Record<UiSoundId, SoundRule> = {
  hover: rule(0.05, 2, 45, 0, 0, 0),
  click: rule(0.22, 2, 40, 0, 0, 0.02),
  tick: rule(0.13, 2, 45, 0, 0, 0),
  select: rule(0.2, 2, 60, 0, 0, 0.3),
  pick: rule(0.18, 2, 80, 0, 0, 0.12),
  pause: rule(0.24, 1, 80, 0, 0, 0.2),
  resume: rule(0.24, 1, 80, 0, 0, 0.2),
  open: rule(0.4, 2, 80, 0, 0, 0.1),
  close: rule(0.4, 2, 80, 0, 0, 0.1),
  note: rule(0.18, 1, 900, 0, 0, 0.4),
  alert: rule(0.26, 1, 1500, 0, 0, 0.4),
  deny: rule(0.4, 1, 180, 0, 0, 0.05),
  begin: rule(0.34, 1, 1500, 0, 0, 0.8),
  age: rule(0.4, 1, 4000, 0, 0, 0.9),
};

/** Continuous sound of a brush: filtered noise that wavers like the material does. */
export const STROKE_SOUNDS = {
  earth: { noise: 'brown', type: 'lowpass', f: 210, q: 0.8, gain: 0.95, hz: 7, depth: 0.45 },
  rock: { noise: 'brown', type: 'bandpass', f: 420, q: 0.9, gain: 1.9, hz: 11, depth: 0.7 },
  water: { noise: 'pink', type: 'bandpass', f: 620, q: 1.1, gain: 1.9, hz: 2.6, depth: 0.6 },
  sand: { noise: 'white', type: 'bandpass', f: 4200, q: 0.7, gain: 0.3, hz: 5, depth: 0.4 },
  snow: { noise: 'pink', type: 'bandpass', f: 2400, q: 1.6, gain: 1.1, hz: 9, depth: 0.7 },
  leaves: { noise: 'white', type: 'bandpass', f: 3000, q: 1.4, gain: 0.45, hz: 6.5, depth: 0.8 },
} as const satisfies Record<string, {
  noise: 'white' | 'pink' | 'brown'; type: BiquadFilterType; f: number; q: number; gain: number;
  /** How often and how much it wavers. */
  hz: number; depth: number;
}>;
export type StrokeSoundId = keyof typeof STROKE_SOUNDS;

export const AMBIENCE = {
  /** Milliseconds between two looks at the view, and seconds of a crossfade. */
  everyMs: 500,
  fade: 1,
  /** Points across and down where the view is sampled. */
  points: [16, 10],
  /** Loudness of each bed when nothing else is there. */
  wind: 0.5,
  ocean: 0.42,
  leaves: 0.15,
  fire: 0.9,
  rain: 0.2,
  /** Talk of the people on screen: loudness, how many make a full crowd, and the pitch of each race. */
  crowd: { gain: 0.6, full: 70, pitch: [1, 1.22, 0.76, 0.6] },
  /** Shouting and steel where people fight: loudness, how many on screen make a full battle, and the pitch of the shouts. */
  din: { gain: 0.8, full: 46 },
  /** A town in view plays its signature: people it needs, seconds after it is reached, and seconds between two times. */
  town: { people: 8, first: 2.5, every: [18, 34], gain: 0.75, zoom: 4 },
  /** Bird calls per second over full forest, by season; quiet above this height (zoom). */
  birds: { rate: [0.55, 0.42, 0.2, 0.05], zoom: 5, gain: 0.15 },
  /** Crackles per second and burning tile on screen, and their most. */
  crackle: { perTile: 0.5, most: 9 },
} as const;

export interface Mood {
  /** Semitones of the mode, and its five calm notes for the melody. */
  scale: readonly number[];
  five: readonly number[];
  /** Roots of four chords, as degrees of the mode. */
  progressions: ReadonlyArray<readonly number[]>;
  /** Cutoff of the pads. */
  warmth: number;
  /** Chance of a note on each half beat. */
  notes: number;
}

const MAJOR_FIVE = [0, 2, 4, 7, 9];
const MINOR_FIVE = [0, 3, 5, 7, 10];

/** Each season has its own mode. */
export const MOODS: Record<Season, Mood> = {
  spring: { scale: [0, 2, 4, 6, 7, 9, 11], five: MAJOR_FIVE, progressions: [[0, 1, 5, 4], [0, 4, 1, 0], [5, 1, 0, 4]], warmth: 1050, notes: 0.2 },
  summer: { scale: [0, 2, 4, 5, 7, 9, 11], five: MAJOR_FIVE, progressions: [[0, 3, 5, 4], [0, 5, 3, 1], [3, 0, 1, 5]], warmth: 950, notes: 0.17 },
  autumn: { scale: [0, 2, 3, 5, 7, 9, 10], five: MINOR_FIVE, progressions: [[0, 3, 0, 6], [0, 6, 3, 4], [0, 2, 3, 6]], warmth: 780, notes: 0.15 },
  winter: { scale: [0, 2, 3, 5, 7, 8, 10], five: MINOR_FIVE, progressions: [[0, 5, 2, 6], [0, 3, 5, 6], [5, 2, 0, 4]], warmth: 640, notes: 0.11 },
};

export const MUSIC = {
  /** Half beats of 0.5 s; a chord lasts this many of them. */
  half: 0.5,
  chord: [18, 30],
  /** Seconds a chord swells and fades; it is planned this long before it begins. */
  swell: 4,
  fade: 6,
  ahead: 0.6,
  /** Keys as semitones above C3; the next cycle may move by one of these steps. */
  root: [-3, 5],
  drift: [0, 0, 5, -5, 2, -2],
  /** Every third cycle rests for this many half beats. */
  rest: [20, 36],
  restEvery: 3,
  pad: 0.13,
  pluck: 0.34,
  /** Chance that a phrase is heard again instead of a new one. */
  echo: 0.35,
  /** Loudness of the uneasy layer, seconds to rise and to calm down. */
  tension: 0.75,
  rise: 2.5,
  calm: 7,
  /** Burning tiles that make full tension; the unease of a raid, of falling stones, of an angry dragon, and of a war far away. */
  blaze: 90,
  raid: 0.55,
  meteor: 0.75,
  dragon: 0.6,
  war: 0.3,
  /** Loudness of the drums of war; how much of it is left of a siege, and of anything that happens out of sight. */
  drums: 0.5,
  siege: 0.6,
  afar: 0.3,
  /** Seconds between two strokes, and the strokes of two bars: 0 = silence, 1 = the loudest. */
  stroke: 0.25,
  bars: [[1, 0, 0.35, 0.5, 0, 0.6, 0.3, 0], [1, 0, 0.4, 0, 0.7, 0, 0.55, 0.55]],
} as const;
