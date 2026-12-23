import { AUDIO, type SoundRule } from '../engine/config';

/** Where the player listens from: the middle of the screen. */
export class Ear {
  x = 0;
  y = 0;
  halfW = 1;
  halfH = 1;
  zoom = 1;

  /** Left and right, -1..1. */
  panOf(x: number): number {
    return Math.max(-1, Math.min(1, (x - this.x) / this.halfW)) * AUDIO.pan;
  }

  /** 0..1: how loud a sound arrives, by its place, the zoom, and how far it carries. */
  gainOf(x: number, y: number, { from, near, carry = 1 }: SoundRule): number {
    const height = near <= from ? 1 : Math.min(1, (this.zoom - from) / (near - from));
    if (height <= 0) return 0;
    const d = Math.max(Math.abs(x - this.x) / this.halfW, Math.abs(y - this.y) / this.halfH);
    const place = d <= 1 ? 1 - (1 - AUDIO.edge) * d : AUDIO.edge * Math.exp((-(d - 1) * AUDIO.beyond) / carry);
    // What is far below is quieter, but what can be heard at all is not lost.
    return place * (0.25 + 0.75 * Math.sqrt(height)) * Math.min(1, height * 6);
  }

  distanceTo(x: number, y: number): number {
    return Math.hypot(x - this.x, y - this.y);
  }
}
