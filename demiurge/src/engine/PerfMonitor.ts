import { PERF_AVERAGE_FRAMES, PERF_HISTORY_FRAMES } from './config';
import type { FrameStats } from './Loop';

/** Ring buffers of recent frames; recording costs four array writes per frame. */
export class PerfMonitor {
  readonly intervals = new Float32Array(PERF_HISTORY_FRAMES);
  private readonly sim = new Float32Array(PERF_HISTORY_FRAMES);
  private readonly render = new Float32Array(PERF_HISTORY_FRAMES);
  private readonly ticks = new Uint16Array(PERF_HISTORY_FRAMES);
  private readonly sorted = new Float32Array(PERF_HISTORY_FRAMES);
  /** Index of the next write. */
  head = 0;
  count = 0;

  record(frame: FrameStats): void {
    // The first frame after a start or a tab switch has no interval.
    if (frame.intervalMs <= 0) return;
    const i = this.head;
    this.intervals[i] = frame.intervalMs;
    this.sim[i] = frame.simMs;
    this.render[i] = frame.renderMs;
    this.ticks[i] = frame.ticks;
    this.head = (i + 1) % PERF_HISTORY_FRAMES;
    if (this.count < PERF_HISTORY_FRAMES) this.count++;
  }

  reset(): void {
    this.head = 0;
    this.count = 0;
  }

  frameMs(): number {
    return this.average(this.intervals);
  }

  simMs(): number {
    return this.average(this.sim);
  }

  renderMs(): number {
    return this.average(this.render);
  }

  ticksPerFrame(): number {
    return this.average(this.ticks);
  }

  fps(): number {
    const ms = this.frameMs();
    return ms > 0 ? 1000 / ms : 0;
  }

  /** Frame rate over the slowest 1% of the history. */
  fpsLow(): number {
    if (this.count === 0) return 0;
    const window = this.sorted.subarray(0, this.count);
    window.set(this.intervals.subarray(0, this.count));
    window.sort();
    const worst = Math.max(1, Math.round(this.count / 100));
    let sum = 0;
    for (let i = this.count - worst; i < this.count; i++) sum += window[i];
    return (1000 * worst) / sum;
  }

  private average(ring: Float32Array | Uint16Array): number {
    const n = Math.min(this.count, PERF_AVERAGE_FRAMES);
    if (n === 0) return 0;
    let sum = 0;
    for (let k = 1; k <= n; k++) {
      sum += ring[(this.head - k + PERF_HISTORY_FRAMES) % PERF_HISTORY_FRAMES];
    }
    return sum / n;
  }
}
