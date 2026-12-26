import { DAY, MAX_FRAME_DELTA_MS, TICKS_PER_YEAR } from '../engine/config';

/** Parts of a day as they follow each other in `watch`. */
export const WATCH = { dusk: 0, night: 1, dawn: 2, day: 3 } as const;
const wrap = (hour: number): number => hour - Math.floor(hour);
const ease = (t: number): number => t * t * (3 - 2 * t);
/** How high the sun climbs at this time of the year: 1 in midsummer, −1 in midwinter. */
export const sunAt = (tick: number): number => Math.cos((tick / TICKS_PER_YEAR - DAY.midsummer) * Math.PI * 2);

/**
 * The hour of the day. It runs on played time, equally fast at every speed, and stands still while the
 * game does. Whoever wants to know how late it is (light, birds, crickets) reads it here.
 */
export class DayClock {
  /** 0..1: 0 = midnight, 0.5 = noon. */
  hour: number = DAY.begins;
  /** The same as a way through the four parts: 0..1 dusk, 1..2 night, 2..3 dawn, 3..4 day. */
  watch = 0;
  /** How dark it is, 0..1. */
  night = 0;
  /** How much of a dusk or of a dawn there is in the light, 0..1: strongest halfway through. */
  dusk = 0;
  dawn = 0;
  /** 1 in midsummer, −1 in midwinter. */
  sun = 0;
  /** Set by hand: the hour stays where it is. */
  pinned = false;

  constructor() {
    this.read();
  }

  /** A world begins in the morning. */
  begin(tick: number): void {
    this.sun = sunAt(tick);
    if (!this.pinned) this.hour = DAY.begins;
    this.read();
  }

  /** `playedMs` = real time that has passed in the running game. */
  advance(playedMs: number, tick: number): void {
    if (playedMs <= 0) return;
    // After a long break the sun does not jump.
    const seconds = Math.min(playedMs, MAX_FRAME_DELTA_MS) / 1000;
    const step = DAY.follow * seconds;
    this.sun += Math.max(-step, Math.min(step, sunAt(tick) - this.sun));
    if (!this.pinned) this.hour = wrap(this.hour + seconds / DAY.seconds);
    this.read();
  }

  /** Holds the clock at an hour, 0..1. */
  set(hour: number): void {
    this.hour = wrap(hour);
    this.pinned = true;
    this.read();
  }

  /** Lets it run again. */
  run(): void {
    this.pinned = false;
  }

  /** Share of the day that is night now. */
  get darkShare(): number {
    return DAY.night - DAY.tilt * this.sun;
  }

  private read(): void {
    const dark = this.darkShare;
    // Time since the beginning of the dusk.
    let left = wrap(this.hour + dark / 2 + DAY.dusk);
    let part: number = WATCH.dusk;
    let share: number = DAY.dusk;
    if (left >= share) {
      left -= share;
      part = WATCH.night;
      share = dark;
    }
    if (part === WATCH.night && left >= share) {
      left -= share;
      part = WATCH.dawn;
      share = DAY.dawn;
    }
    if (part === WATCH.dawn && left >= share) {
      left -= share;
      part = WATCH.day;
      share = 1 - DAY.dusk - dark - DAY.dawn;
    }
    const t = Math.min(1, left / share);
    this.watch = part + t;
    this.night = part === WATCH.night ? 1 : part === WATCH.dusk ? ease(t) : part === WATCH.dawn ? 1 - ease(t) : 0;
    this.dusk = part === WATCH.dusk ? Math.sin(t * Math.PI) : 0;
    this.dawn = part === WATCH.dawn ? Math.sin(t * Math.PI) : 0;
  }
}
