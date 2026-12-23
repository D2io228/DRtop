import { TIERS } from '../engine/config';

const { fade, restMs, settleMs } = TIERS;
/** Smaller changes of the zoom are the last trembling of a spring. */
const STILL = 0.002;

/** Share of the finer tier around the zoom `at`, 0..1. */
export const shareAt = (zoom: number, at: number): number => Math.min(1, Math.max(0, (zoom - at + fade) / (2 * fade)));

/**
 * How far a finer tier has faded in. The blend follows the wheel; once the camera rests, it glides on
 * to its nearer end, because two tiers on top of each other cost twice the time and look soft.
 */
export class TierBlend {
  share = 0;
  private zoom = -1;
  private restedMs = 0;

  constructor(private readonly at: number) {}

  /** The next frame begins without a glide. */
  reset(): void {
    this.zoom = -1;
  }

  update(zoom: number, dtMs: number): void {
    const { at } = this;
    const moved = zoom - this.zoom;
    const first = this.zoom < 0;
    this.zoom = zoom;
    this.restedMs = Math.abs(moved) > STILL ? 0 : this.restedMs + dtMs;
    const wheel = shareAt(zoom, at);
    const end = zoom >= at ? 1 : 0;
    if (first || Math.abs(zoom - at) > fade * 3) {
      this.share = first ? end : wheel;
      return;
    }
    // On the way in the share never falls, on the way out it never rises.
    const goal = this.restedMs > restMs ? end : moved > 0 ? Math.max(this.share, wheel) : moved < 0 ? Math.min(this.share, wheel) : this.share;
    const step = dtMs / settleMs;
    this.share += Math.min(step, Math.max(-step, goal - this.share));
  }
}
