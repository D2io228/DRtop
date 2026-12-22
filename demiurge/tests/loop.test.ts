import { afterEach, describe, expect, it } from 'vitest';
import { Loop, type FrameClock, type FrameStats, type LoopHost } from '../src/engine/Loop';

/** Virtual time: each tick may "cost" some milliseconds of it. */
class Rig implements LoopHost, FrameClock {
  time = 1000;
  tickCostMs = 0;
  ticks = 0;
  alphas: number[] = [];
  errors: unknown[] = [];
  last: FrameStats | null = null;
  failNextTick = false;
  private pending: ((now: number) => void) | null = null;
  readonly loop = new Loop(this, this);

  now = (): number => this.time;
  request(callback: (now: number) => void): number {
    this.pending = callback;
    return 1;
  }
  cancel(): void {
    this.pending = null;
  }
  beginFrame(): void {}
  tickOnce(): void {
    if (this.failNextTick) {
      this.failNextTick = false;
      throw new Error('boom');
    }
    this.ticks++;
    this.time += this.tickCostMs;
  }
  render(alpha: number): void {
    this.alphas.push(alpha);
  }
  endFrame(frame: FrameStats): void {
    this.last = { ...frame };
  }
  onLoopError(error: unknown): void {
    this.errors.push(error);
  }

  /** Advances to the next vsync that is at least `ms` after the previous one. */
  frame(ms = 1000 / 60): void {
    const callback = this.pending;
    this.nextVsync = Math.max(this.nextVsync + ms, this.time);
    this.time = this.nextVsync;
    callback?.(this.time);
  }
  run(seconds: number): void {
    for (let i = 0; i < seconds * 60; i++) this.frame();
  }
  get scheduled(): boolean {
    return this.pending !== null;
  }
  private nextVsync = 1000;
}

let rig: Rig;
const start = (): Rig => {
  rig = new Rig();
  rig.loop.start();
  rig.frame();
  return rig;
};
afterEach(() => rig.loop.stop());

describe('Loop', () => {
  it.each([1, 2, 5, 10, 25])('runs 20 ticks per second at %i×', (speed) => {
    start().loop.setSpeed(speed);
    rig.run(10);
    expect(Math.abs(rig.ticks - 200 * speed)).toBeLessThanOrEqual(1);
    expect(rig.loop.throttled).toBe(false);
  });

  it('interpolates between ticks', () => {
    start().run(2);
    expect(Math.min(...rig.alphas)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...rig.alphas)).toBeLessThanOrEqual(1);
    expect(new Set(rig.alphas.map((a) => a.toFixed(1))).size).toBeGreaterThan(2);
  });

  it('stops time while paused and keeps rendering', () => {
    start().loop.setPaused(true);
    const frames = rig.alphas.length;
    rig.run(3);
    expect(rig.ticks).toBe(0);
    expect(rig.alphas.length).toBe(frames + 180);
  });

  it('holds the world for the length of a hit-stop', () => {
    const { loop } = start();
    loop.freezeMs = 100;
    rig.run(0.09);
    expect(rig.ticks).toBe(0);
    rig.run(1);
    expect(rig.ticks).toBeGreaterThan(17);
  });

  it('clamps a long absence to 250 ms', () => {
    start().frame(60_000);
    expect(rig.ticks).toBeLessThanOrEqual(5);
  });

  it('drops ticks instead of freezing and reports the effective speed', () => {
    start().tickCostMs = 2;
    rig.loop.setSpeed(25);
    rig.run(5);
    expect(rig.loop.throttled).toBe(true);
    // The budget allows 4 ticks of 2 ms per 16.7 ms frame: 240 ticks/s = 12x.
    expect(rig.loop.effectiveSpeed).toBeGreaterThan(11);
    expect(rig.loop.effectiveSpeed).toBeLessThan(13);
    expect(rig.last?.simMs).toBeLessThanOrEqual(8);
    // Once the load is gone the old debt must not cause a burst.
    rig.tickCostMs = 0;
    const before = rig.ticks;
    rig.run(1);
    expect(rig.ticks - before).toBeLessThan(500 + 51);
    rig.run(1);
    expect(rig.loop.throttled).toBe(false);
  });

  it('survives an exception and stays a single loop', () => {
    start().failNextTick = true;
    rig.run(1);
    expect(rig.errors).toHaveLength(1);
    expect(rig.ticks).toBeGreaterThan(15);
    rig.loop.start();
    expect(Loop.alive).toBe(1);
    rig.loop.stop();
    rig.loop.stop();
    expect(Loop.alive).toBe(0);
    expect(rig.scheduled).toBe(false);
  });
});
