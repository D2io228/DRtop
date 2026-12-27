/** Frame budgets (ms) and loop behavior. One 60 Hz frame is 16.7 ms. */
export const FRAME_BUDGET_MS = 1000 / 60;
export const SIM_BUDGET_MS = 7;

/** While a world lives ahead undrawn, this much of every frame is simulation. */
export const FF_SLICE_MS = 45;

/** Longest real-time step a single frame may feed into the simulation. */
export const MAX_FRAME_DELTA_MS = 250;

/**
 * When the simulation falls behind it may owe at most this much real time.
 * Anything beyond is dropped, so the game slows down instead of freezing.
 */
export const MAX_BACKLOG_MS = 100;

/** Effective speed is measured over this window. */
export const SPEED_WINDOW_MS = 500;
/** Below this share of the requested speed the UI shows the effective speed. */
export const THROTTLE_RATIO = 0.95;

/** UI snapshot cadence: about 5 per second. */
export const SNAPSHOT_INTERVAL_MS = 200;

/** A system or render layer is suspended after this many failures in a row. */
export const FAULT_LIMIT = 3;

/** Performance history: 10 s of frames for the 1% low, 2 s for the averages. */
export const PERF_HISTORY_FRAMES = 600;
export const PERF_AVERAGE_FRAMES = 120;
/** Weight of the newest sample in the per-system running averages. */
export const PERF_SMOOTHING = 0.05;

/** Events kept for inspection by tools. */
export const EVENT_HISTORY = 512;
/** Upper bound on events handled in one flush; stops handler feedback loops. */
export const EVENT_FLUSH_LIMIT = 4096;

/** Distinct errors kept for the Dev Console. */
export const ERROR_HISTORY = 50;

/** Ring of pending visual and sound wishes; a power of two. */
export const EFFECT_QUEUE = 1024;

/** Adaptive quality: levels from the least to the most decoration. */
export const QUALITY = {
  /** `frost`: panels blur what lies behind them. Without a graphics card that takes longer than drawing the world, so it goes first. */
  levels: [
    { particles: 0.2, decoration: 0, frost: false },
    { particles: 0.4, decoration: 0, frost: false },
    { particles: 0.7, decoration: 0.5, frost: false },
    { particles: 1, decoration: 1, frost: true },
  ],
  /** Average frame time over this long decides. */
  windowMs: 3000,
  /** Slower than 55 FPS steps down; faster than 58 FPS counts as headroom. */
  slowFrameMs: 18.2,
  calmFrameMs: 17.3,
  /** Headroom must last this long, at first and at most; a level lost again this soon was too hasty. */
  raiseAfterMs: 6000,
  mostPatienceMs: 96_000,
  hastyMs: 15_000,
  /** Single long frames come from tab switches and world building, not from drawing. */
  ignoreMs: 200,
  /** Seconds in which decoration fades to its new level. */
  fadeS: 1.2,
} as const;
