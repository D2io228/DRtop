/** Behavior and ecology shared by all species (section 7.4). Per-species numbers are in fauna.ts. */

/** A creature makes up its mind this often (ticks), staggered by its number. */
export const THINK_EVERY = 10;

export const MIND = {
  /** Bonus of the current action, so nobody changes their mind every half second. */
  hysteresis: 0.1,
  /** Score of doing nothing in particular. */
  idle: 0.15,
  /** Least score of a hunt once there is a prey to run after. */
  commitment: 0.95,
  /** Hunger at which food starts to matter, and the span until it is all that matters. */
  hungerFrom: 0.15,
  hungerSpan: 0.7,
  scavengeFrom: 0.12,
  scavengeSpan: 0.55,
  huntFrom: 0.24,
  /** Hunger from which on hiding behind a door is worth only this share: nobody starves beside full stores. */
  fasts: 0.72,
  famished: 0.55,
  /** Bears would rather eat berries than run. */
  reluctance: 0.5,
  healthyHunger: 0.8,
  huntSpan: 0.42,
  /** Wander goals: distance in tiles, and seconds of standing around between them. */
  stroll: [3, 8],
  linger: [1.5, 6],
  /** How often whoever leads a herd heads for better pasture instead of anywhere. */
  migrate: 0.35,
  /** Seconds after which an unreached goal is given up. */
  patience: 9,
  /** Herd alarm, refuge of rabbits in forests, and how close a peaceful predator may come. */
  alarm: 4,
  refuge: 0.5,
  tolerance: 0.45,
  /** How well a stalking and a running predator is noticed, share of the vision. */
  stealth: 0.45,
  /** Seconds a frightened animal keeps running after it lost sight of the threat. */
  panic: 1.5,
} as const;

export const NEEDS = {
  /** Awake for about this many years until exhausted; asleep this many until rested. */
  tireYears: 0.9,
  restYears: 0.17,
  /** Running costs this many times more energy. */
  runCost: 1.6,
  sleepHunger: 0.6,
  /** A sleeping animal opens an eye only every so many thoughts. */
  drowsy: 3,
  hibernateHunger: 0.1,
  /** Health (share per year) lost while starving and regained while fed. */
  starve: 1.2,
  heal: 2,
  /** Wounds start to close after this many seconds without a new one. */
  healAfter: 4,
  healBelow: 0.7,
  /** Seconds to get the breath back after a chase. */
  breath: 5,
} as const;

export const FEEDING = {
  /** Hunger stilled per bite (half a second) of grass, berries, saplings and carcass. */
  grass: 0.14,
  berries: 0.6,
  sapling: 0.35,
  meat: 0.16,
  fish: 0.28,
  /** Bears dig for roots in green ground, but only when hungrier than this: they survive on it and do not thrive. */
  roots: 0.05,
  famine: 0.8,
  /** Bears smell berries and fish from farther away, and compare more places. */
  forager: 2.6,
  /** Seconds before looking again after a search without any result. */
  barren: 6,
  /** Grass a tile must have to be worth a bite, and tiles compared before choosing one. */
  worthwhile: 40,
  choices: 10,
  /** How much a tile loses in value per tile of way. */
  laziness: 0.09,
  reach: 5,
  full: 0.05,
  /** The fish layer: bite of a fish and of a bear, and what grows back per year. */
  plankton: 3,
  catch: 12,
  regrow: 90,
} as const;

export const HUNT = {
  /** Distance at which stalking turns into a chase, and the reach of a bite. */
  sprint: 4,
  reach: 0.75,
  /** Speed of the young and of the old in flight, and the share of the life after which one is old. */
  frail: 0.78,
  oldFrom: 0.8,
  /** What a bite leaves of the speed of the prey. */
  drag: 0.35,
  /** Seconds between two bites. */
  biteEvery: 0.5,
  /** Members of a pack join a hunt within this distance; angle between their approaches. */
  join: 16,
  flank: 0.9,
  /** Chance that an attacked animal hits back, per bite it takes. */
  defend: 0.5,
  /** Way (tiles) a hungry animal takes for one more unit of meat on a carcass. */
  carrion: 7,
  /** Preference for prey that feeds more, per unit of meat, in tiles of distance. */
  appetite: 1.6,
  /**
   * Hunters go for what they know: rare prey seems up to this many tiles farther away. A species
   * is common from this share of its limit. Keeps the last ones of a kind alive.
   */
  habit: 7,
  common: 0.25,
  /** Smell of prey: predators without a target move toward the richest chunk around. */
  prowl: [6, 14],
  /** Speed of a search, times the walking speed. */
  trot: 1.8,
  /** Hunters smell farther than they see. */
  nose: 1.4,
  /** Part of the way to a promising chunk that is walked in one go. */
  roam: 0.7,
} as const;

export const BREEDING = {
  /** Seconds a couple stays together, and the distance at which they meet. */
  court: 2,
  meet: 0.9,
  maxHunger: 0.55,
  /** Where a species has become rare, its young survive better and come sooner: up to this much. */
  comeback: 0.75,
  /** Few mouths, the best places: the last ones of a kind get hungry this much more slowly, and are content with less. */
  ease: 0.45,
  maxHungerRare: 0.75,
  /** Fathers are ready again after this share of the mother's rest. */
  fatherRest: 0.15,
  /** A partner within this distance is called and met (tiles). */
  call: 45,
  /** Loners who would like a family wander toward the next possible partner. */
  longing: 6,
  loneliness: 0.6,
  /** Share of the life after which nobody has young any more. */
  tooOld: 0.92,
} as const;

export const ECOLOGY = {
  /** Grazing animals (in units of a sheep) one chunk of full grass can carry. */
  grazersPerChunk: 130,
  /** Share of the pasture a grazing species can fill, and how much the others count against it. */
  niche: [0.24, 0.26, 0.22, 1, 1, 1, 0.2],
  rivalry: 0.25,
  /** Bears within three by three chunks before no more are born. */
  lonersPerRange: 14,
  /** Meat a chunk must hold per predator before more of them are born. */
  preyPerPredator: 3,
  fishPerChunk: 60,
  /** Weight of one animal against the capacity: rabbit, sheep, deer, wolf, bear, fish, horse. */
  weight: [0.4, 1, 1.1, 1, 2.2, 1, 1.6],
  /**
   * No more than this many of a species on 92,000 tiles of land. Rabbits feel their own numbers
   * only seasons later, when sickness has spread in crowded warrens: they boom and bust.
   */
  delay: [7, 0, 0, 0, 0, 0, 0],
  capLand: 92000,
  cap: [1250, 1000, 900, 260, 90, 700, 420],
  carcassYears: 0.5,
  /** The same for people. */
  graveYears: 0.25,
  /** Old and starved animals leave less to eat than those in their prime. */
  leanMeat: 0.3,
  carcassFertility: 0.03,
  /** Population samples kept: every season for 100 years. */
  samples: 400,
} as const;

/** Sex and fur of the newborn. */
export const COATS = {
  female: 0.52,
  blackSheep: 0.05,
  /** Below this mean temperature (°C) wolves and bears are pale. */
  arcticBelow: -1,
} as const;

export const HERD = {
  /** Groups larger than the species' maximum times this split up. */
  split: 1.5,
  /** Members farther away than this (tiles) belong to it no longer. */
  lost: 34,
  /** Free space around the center: radius = base + spread × √n. */
  base: 1.6,
  spread: 0.8,
  separation: 0.6,
  push: 1.6,
  align: 0.35,
} as const;

export const BODY = {
  gravity: 30,
  drag: 0.4,
  friction: 6,
  bounce: 0.3,
  restBelow: 1.5,
  maxSpeed: 40,
  /** Landings faster than this hurt: share of full health per tile/s beyond. */
  safeLanding: 9,
  fallDamage: 0.09,
  dizzySeconds: 0.6,
  /** Hitting another animal faster than this knocks it over with half of the momentum. */
  knock: 8,
  knockShare: 0.5,
  knockRadius: 0.55,
  /** Seconds a land animal can swim before it loses strength, and the loss per second. */
  swimSeconds: 3,
  drown: 0.08,
  swimSpeed: 0.55,
  /** Share of health lost per second in flames. */
  burn: 0.34,
  burnSeconds: 2.5,
  /** People throw themselves on the ground and beat out the flames. */
  rollSeconds: 0.5,
} as const;

/** Animals without food or company on their land swim to another one. */
export const CROSSING = {
  /** Hunters give up on a land with less meat per hunter than this, for one with so many times more. */
  scarce: 5,
  better: 2,
  /** From this hunger on, but only with this share of their health: the starving stay and search. */
  hunger: 0.6,
  health: 0.7,
  /** Lines of sight per try, how far they turn to the side (radians) and reach (tiles), and the widest strait. */
  looks: 12,
  turn: 1.3,
  sight: 110,
  width: 48,
  /** Tiles walked before looking again, seconds for that, and the speed. */
  stage: 14,
  patience: 16,
  trot: 1.8,
  /** Whoever chooses to swim keeps their strength this long (seconds). */
  seconds: 45,
  leap: 4,
  /** Rabbits do not swim. */
  mass: 0.5,
} as const;

export const PATHS = {
  /** Tiles examined per tick by all searches together, and at most by one of them. */
  perTick: 2600,
  perPath: 5000,
  /** Weight of the remaining distance: above 1 paths are found faster but are not always the shortest. */
  greed: 1.35,
  waypoints: 14,
  /** Finished paths remembered so that a herd can share one. */
  memory: 32,
  /** Straight walks up to this length are tried without a search. */
  direct: 18,
} as const;

/** Series of fresh worlds, called "eden 1", "eden 2" …, for `ecotest`, `civtest`, `wartest`, `histtest` and `yeartest`. */
export const WORLD_TEST = { seedName: 'eden', buildSliceMs: 20 } as const;

/** `ecotest`, and what a balanced world is (section 7.4). */
export const ECO_TEST = {
  seeds: 3,
  years: 100,
  /** All animals together compared with the start. */
  least: 0.4,
  most: 3,
  /** Wolves and rabbits swing at least this much around their mean. */
  swing: 0.2,
} as const;
