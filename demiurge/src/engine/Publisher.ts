import { seasonOf, seasonProgress, yearOf } from './Calendar';
import { SNAPSHOT_INTERVAL_MS, SPEEDS } from './config';
import type { Game } from './Game';
import type { PerfSlice, TimeSlice, UiSnapshot } from './snapshot';

/** Season progress moves in this many steps, so the date block does not re-render needlessly. */
const PROGRESS_STEPS = 60;

/** Turns engine state into the compact snapshot React may see, ~5 times per second. */
export class Publisher {
  private sinceMs = 0;
  private due = true;

  constructor(private readonly g: Game) {}

  /** Publishes on the next frame instead of waiting for the regular interval. */
  soon(): void {
    this.due = true;
  }

  frame(intervalMs: number): void {
    this.sinceMs += intervalMs;
    if (!this.due && this.sinceMs < SNAPSHOT_INTERVAL_MS) return;
    const { g } = this;
    g.store.publish({
      time: this.time(),
      view: { mapMode: g.stage.mapModes.mode },
      perf: g.settings.showPerf ? this.perf(this.sinceMs) : null,
    });
    this.due = false;
    this.sinceMs = 0;
  }

  initial(): UiSnapshot {
    const { g } = this;
    return {
      time: this.time(),
      world: { seed: g.seed.label },
      view: { mapMode: 'terrain' },
      shell: { settingsOpen: false, consoleOpen: false, mapMenuOpen: false, fullscreen: 'off', crashPanel: false },
      settings: g.settings,
      perf: null,
      toasts: [],
      consoleLines: [],
      errors: [],
    };
  }

  private time(): TimeSlice {
    const { loop } = this.g;
    const tick = this.g.tick();
    return {
      year: yearOf(tick),
      season: seasonOf(tick),
      seasonProgress: Math.floor(seasonProgress(tick) * PROGRESS_STEPS) / PROGRESS_STEPS,
      paused: loop.paused,
      speedIndex: SPEEDS.findIndex((speed) => speed === loop.speed),
      effectiveSpeed: loop.throttled ? loop.effectiveSpeed : null,
    };
  }

  private perf(elapsedMs: number): PerfSlice {
    const { perf, loop, stage } = this.g;
    const { near, mid, bakeMs } = stage.terrain;
    const baked = near.baked + mid.baked;
    near.baked = mid.baked = 0;
    return {
      fps: perf.fps(),
      fpsLow: perf.fpsLow(),
      frameMs: perf.frameMs(),
      simMs: perf.simMs(),
      renderMs: perf.renderMs(),
      bakeMs,
      chunksBaked: Math.round((baked * 1000) / Math.max(1, elapsedMs)),
      chunksCached: near.size + mid.size,
      ticksPerFrame: perf.ticksPerFrame(),
      speed: loop.paused ? 0 : loop.speed,
      effectiveSpeed: loop.paused ? 0 : loop.effectiveSpeed,
      units: this.g.units().map((u) => ({ id: u.id, kind: u.kind, ms: u.averageMs, suspended: u.suspended })),
    };
  }
}
