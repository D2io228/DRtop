import {
  MAX_BACKLOG_MS,
  MAX_FRAME_DELTA_MS,
  SIM_BUDGET_MS,
  SPEED_WINDOW_MS,
  THROTTLE_RATIO,
  TICK_MS,
} from './config';

export interface LoopHost {
  /** Input, queued commands, anything that runs on real time. */
  beginFrame(dtMs: number): void;
  /** One fixed simulation step. */
  tickOnce(): void;
  /** `alpha` in [0, 1] interpolates moving things between the previous and current tick. */
  render(alpha: number, dtMs: number): void;
  endFrame(frame: FrameStats): void;
  onLoopError(error: unknown): void;
}

export interface FrameStats {
  /** Real time since the previous frame, not clamped. */
  intervalMs: number;
  simMs: number;
  renderMs: number;
  ticks: number;
}

/** The browser's animation clock; tests replace it. */
export interface FrameClock {
  now(): number;
  request(callback: (now: number) => void): number;
  cancel(id: number): void;
}

const browserClock: FrameClock = {
  now: () => performance.now(),
  request: (callback) => requestAnimationFrame(callback),
  cancel: (id) => cancelAnimationFrame(id),
};

/**
 * Fixed-timestep loop with an accumulator ("Fix Your Timestep", Glenn Fiedler), driven by one
 * requestAnimationFrame chain. When the simulation cannot keep up, ticks are dropped and the
 * effective speed goes down; the frame rate stays.
 */
export class Loop {
  /** Loops currently running; more than one means a leaked engine. */
  static alive = 0;

  running = false;
  paused = false;
  speed = 1;
  /** Speed actually reached over the last measuring window. */
  effectiveSpeed = 1;
  throttled = false;
  alpha = 0;
  /** Real time for which no tick runs: the hit-stop of an impact. */
  freezeMs = 0;

  private accumulatorMs = 0;
  private lastMs = -1;
  private requestId = 0;
  private windowMs = 0;
  private windowTicks = 0;
  private readonly frame: FrameStats = { intervalMs: 0, simMs: 0, renderMs: 0, ticks: 0 };

  constructor(
    private readonly host: LoopHost,
    private readonly clock: FrameClock = browserClock,
  ) {}

  start(): void {
    if (this.running) return;
    this.running = true;
    Loop.alive++;
    this.resync();
    this.requestId = this.clock.request(this.onFrame);
  }

  stop(): void {
    if (!this.running) return;
    this.running = false;
    Loop.alive--;
    this.clock.cancel(this.requestId);
  }

  setSpeed(speed: number): void {
    if (speed === this.speed) return;
    this.speed = speed;
    this.resetMeter();
  }

  setPaused(paused: boolean): void {
    if (paused === this.paused) return;
    this.paused = paused;
    this.resetMeter();
  }

  /** Forgets the time spent away, for example in a hidden tab. */
  resync(): void {
    this.lastMs = -1;
    this.resetMeter();
  }

  /** Drops the unfinished tick; used when a new world begins. */
  resetTime(): void {
    this.freezeMs = 0;
    this.accumulatorMs = 0;
    this.alpha = 0;
  }

  private readonly onFrame = (now: number): void => {
    // Request first: an exception below can never stop the loop.
    this.requestId = this.clock.request(this.onFrame);
    try {
      this.step(now);
    } catch (error) {
      this.host.onLoopError(error);
    }
  };

  private step(now: number): void {
    const interval = this.lastMs < 0 ? 0 : Math.max(0, now - this.lastMs);
    this.lastMs = now;
    const dt = Math.min(interval, MAX_FRAME_DELTA_MS);

    this.host.beginFrame(dt);

    const simStart = this.clock.now();
    const frozen = this.freezeMs > 0;
    if (frozen) this.freezeMs -= dt;
    const ticks = this.paused || frozen ? 0 : this.advance(dt, simStart);
    const simEnd = this.clock.now();
    if (!this.paused) this.measure(interval, ticks);

    this.host.render(this.alpha, dt);

    const frame = this.frame;
    frame.intervalMs = interval;
    frame.simMs = simEnd - simStart;
    frame.renderMs = this.clock.now() - simEnd;
    frame.ticks = ticks;
    this.host.endFrame(frame);
  }

  private advance(dt: number, simStart: number): number {
    this.accumulatorMs += dt * this.speed;
    let ticks = 0;
    while (this.accumulatorMs >= TICK_MS) {
      this.host.tickOnce();
      this.accumulatorMs -= TICK_MS;
      ticks++;
      if (this.clock.now() - simStart >= SIM_BUDGET_MS) break;
    }
    // Out of budget: keep a small debt to absorb spikes, drop everything beyond it.
    const maxDebt = Math.max(TICK_MS, MAX_BACKLOG_MS * this.speed);
    if (this.accumulatorMs > maxDebt) this.accumulatorMs = maxDebt;
    this.alpha = Math.min(1, this.accumulatorMs / TICK_MS);
    return ticks;
  }

  private measure(intervalMs: number, ticks: number): void {
    this.windowMs += intervalMs;
    this.windowTicks += ticks;
    if (this.windowMs < SPEED_WINDOW_MS) return;
    const reached = (this.windowTicks * TICK_MS) / this.windowMs;
    // At 1x a window holds ~10 ticks, so one tick of jitter must not count as throttling.
    const jitter = TICK_MS / this.windowMs;
    this.throttled = reached + jitter < this.speed * THROTTLE_RATIO;
    this.effectiveSpeed = this.throttled ? reached : this.speed;
    this.windowMs = 0;
    this.windowTicks = 0;
  }

  private resetMeter(): void {
    this.windowMs = 0;
    this.windowTicks = 0;
    this.effectiveSpeed = this.speed;
    this.throttled = false;
  }
}
