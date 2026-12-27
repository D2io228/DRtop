/** What the world sounds like by itself: wind and water, rain and snow, and the voices of day and night. */
export const AMBIENCE = {
  /** Milliseconds between two looks at the view, and seconds of a crossfade. */
  everyMs: 500,
  fade: 1,
  /** Points across and down where the view is sampled. */
  points: [16, 10],
  /** Loudness of each endless sound when nothing else is there. Snow falls almost without one; `crowd` is talk, `din` a battle. */
  beds: {
    wind: 0.5, howl: 0.62, ocean: 0.42, brook: 0.17, leaves: 0.15, fire: 0.9, rain: 0.27, downpour: 0.62, flakes: 0.085,
    crickets: 0.11, cicadas: 0.15, crowd: 0.6, din: 0.8,
  },
  /** Hertz of the wind in calm air and in a storm. */
  windHz: [290, 640],
  /** How hard it blows: what the wind of the land, thunderclouds, rain, a blizzard and a tornado in view add. */
  gale: { wind: 0.5, thunder: 0.45, rain: 0.15, blizzard: 0.75, tornado: 0.6 },
  /** The storm at which the wind begins to howl, and how much of it is always there in winter. */
  howling: { from: 0.42, winter: 0.16 },
  /** The rain at which it begins to roar on the ground. */
  pouring: 0.35,
  /** Snow on the ground swallows high tones: hertz that are left without snow and in deep snow. */
  hush: [18000, 2300],
  /** Air (°C) in which insects wake up, and in which all of them sing; the same for cicadas. */
  insects: [9, 17],
  heat: [16, 24],
  /** How loud crickets and cicadas are in each season, and the rustle of the leaves with its hertz: dry ones in autumn, few in winter. */
  cricketsBy: [0.45, 1, 0.6, 0],
  cicadasBy: [0, 1, 0.12, 0],
  leavesBy: [1, 1, 1.9, 0.45],
  leavesHz: [3300, 3100, 5200, 3000],
  /** Tiles from the middle of a river at which its babble is heard. */
  bank: 2.5,
  /** Talk of the people on screen: how many make a full crowd, and the pitch of each race. In the night most of it sleeps. */
  crowd: { full: 70, pitch: [1, 1.22, 0.76, 0.6], night: 0.45 },
  /** Shouting and steel where people fight: how many on screen make a full battle, and the pitch of the shouts. */
  din: { full: 46 },
  /** A town in view plays its signature: people it needs, seconds after it is reached, and seconds between two times. */
  town: { people: 8, first: 2.5, every: [18, 34], gain: 0.75, zoom: 4 },
  /** Crackles per second and burning tile on screen, and their most. */
  crackle: { perTile: 0.5, most: 9 },
} as const;

export interface CallRule {
  /** Times per second where the view is full of what it lives in, by season. */
  readonly rate: readonly [spring: number, summer: number, autumn: number, winter: number];
  readonly gain: number;
  /** Quiet above this height (zoom). */
  readonly zoom: number;
}

/** Who calls: birds in the woods, owls and frogs by night, the rooster of a town at dawn, gulls at the coast, and birds of passage in autumn. */
export const CALLS = {
  bird: { rate: [1.1, 0.75, 0.2, 0.06], gain: 0.2, zoom: 5 },
  owl: { rate: [0.26, 0.22, 0.42, 0.36], gain: 0.095, zoom: 5 },
  frog: { rate: [3.4, 2, 0.2, 0], gain: 0.3, zoom: 7 },
  rooster: { rate: [0.6, 0.6, 0.6, 0.5], gain: 0.13, zoom: 6 },
  gull: { rate: [0.4, 0.45, 0.3, 0.14], gain: 0.13, zoom: 5 },
  goose: { rate: [0.03, 0, 0.13, 0], gain: 0.22, zoom: 2.5 },
  crow: { rate: [0.01, 0.01, 0.12, 0.2], gain: 0.2, zoom: 5 },
} as const satisfies Record<string, CallRule>;
export type CallId = keyof typeof CALLS;

/** Birds sing so many times as often in the middle of a dawn and of a dusk. */
export const CHORUS = { dawn: 3.4, dusk: 1.5 } as const;

/** What the sky does to the music: shares by which each kind of light or weather changes it at most. */
export const SKY_MUSIC = {
  /** Fewer notes and darker chords by night and under rain; more light at dawn. */
  notes: { night: -0.4, gloom: -0.3, dawn: 0.6 },
  warmth: { night: -0.3, gloom: -0.38, dawn: 0.3, frost: -0.12 },
  pads: { night: -0.22, gloom: 0.16 },
  /** From this darkness on the melody plays an octave higher, like a music box. */
  box: 0.55,
  /** Bells of ice above the melody in snow. */
  glass: 0.24,
  /** A low tone that swells under dark clouds. */
  gloom: 0.5,
} as const;
