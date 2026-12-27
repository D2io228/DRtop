import { QUALITY } from './config';

/**
 * Adaptive quality: when frames stay too slow for three seconds, decoration steps down one level;
 * when they run freely again, it comes back. A level that had to be given up right after it
 * returned is tried again later and later, so nothing flickers between two levels.
 */
export class Quality {
  /** Highest = everything is drawn. */
  level = QUALITY.levels.length - 1;
  private spentMs = 0;
  private frames = 0;
  private calmMs = 0;
  private sinceRaiseMs = Infinity;
  private patienceMs: number = QUALITY.raiseAfterMs;

  /** Factor on particle counts. */
  get particles(): number {
    return QUALITY.levels[this.level].particles;
  }

  /** 0..1: blades in the wind, butterflies, leaping fish. */
  get decoration(): number {
    return QUALITY.levels[this.level].decoration;
  }

  /** Are panels made of frosted glass, or of a plain dark one? */
  get frost(): boolean {
    return QUALITY.levels[this.level].frost;
  }

  /** Once per frame. Returns true when the level has changed. */
  update(intervalMs: number): boolean {
    if (intervalMs <= 0 || intervalMs > QUALITY.ignoreMs) return false;
    this.spentMs += intervalMs;
    this.sinceRaiseMs += intervalMs;
    this.frames++;
    if (this.spentMs < QUALITY.windowMs) return false;
    const mean = this.spentMs / this.frames;
    this.calmMs = mean < QUALITY.calmFrameMs ? this.calmMs + this.spentMs : 0;
    this.spentMs = this.frames = 0;
    if (mean > QUALITY.slowFrameMs && this.level > 0) {
      // The last raise did not hold: be more patient the next time.
      const hasty = this.sinceRaiseMs < QUALITY.hastyMs;
      this.patienceMs = hasty ? Math.min(QUALITY.mostPatienceMs, this.patienceMs * 2) : QUALITY.raiseAfterMs;
      this.level--;
      return true;
    }
    if (this.calmMs < this.patienceMs || this.level === QUALITY.levels.length - 1) return false;
    this.calmMs = this.sinceRaiseMs = 0;
    this.level++;
    return true;
  }
}
