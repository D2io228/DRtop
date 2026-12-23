import { DEFS } from '../sim/Kinds';
import { seasonOf, seasonProgress, yearOf } from './Calendar';
import { ECOLOGY, QUALITY, SEASONS, SNAPSHOT_INTERVAL_MS, SPEEDS, STAGES } from './config';
import type { Game } from './Game';
import type { Sim } from './Sim';
import { shallowEqual } from './Store';
import type { FlowSlice, LifeSlice, PerfSlice, PopulationSlice, PowerSlice, RealmRow, TimeSlice, UiSnapshot } from './snapshot';

/** Season progress moves in this many steps, so the date block does not re-render needlessly. */
const PROGRESS_STEPS = 60;
const NOBODY: readonly RealmRow[] = [];

/** Turns engine state into the compact snapshot React may see, ~5 times per second. */
export class Publisher {
  private sinceMs = 0;
  private due = true;
  /** Season for which the population curves were built. */
  private curvesAt = -1;

  constructor(private readonly g: Game) {}

  /** Publishes on the next frame instead of waiting for the regular interval. */
  soon(): void {
    this.due = true;
  }

  frame(intervalMs: number): void {
    this.sinceMs += intervalMs;
    // The progress bar moves every frame; everything else has time.
    const { forward } = this.g;
    this.g.store.publish({
      flow: this.flow(),
      forward: forward.active ? { progress: forward.progress, note: forward.note } : null,
    });
    if (!this.due && this.sinceMs < SNAPSHOT_INTERVAL_MS) return;
    const { g } = this;
    g.store.publish({
      time: this.time(),
      view: { mapMode: g.stage.mapModes.mode, race: g.stage.mapModes.race },
      realms: g.sim && g.stage.mapModes.mode === 'political' ? this.realms(g.sim) : NOBODY,
      life: this.life(),
      power: this.power(),
      inspector: g.sim && !g.forward.active ? g.selection.model(g.sim) : null,
      population: g.store.get().shell.populationOpen && g.sim ? this.population(g.sim) : null,
      perf: g.settings.showPerf ? this.perf(this.sinceMs) : null,
    });
    this.due = false;
    this.sinceMs = 0;
  }

  initial(): UiSnapshot {
    const { g } = this;
    return {
      time: this.time(),
      world: { name: '', seed: g.seed.label },
      flow: this.flow(),
      creator: g.creator.slice(),
      view: { mapMode: 'terrain', race: 0 },
      realms: NOBODY,
      life: this.life(),
      power: this.power(),
      inspector: null,
      population: null,
      shell: {
        settingsOpen: false, confirmOpen: false, consoleOpen: false, controlsOpen: false, galleryOpen: false,
        mapMenuOpen: false, populationOpen: false, fullscreen: 'off', crashPanel: false,
      },
      settings: g.settings,
      perf: null,
      forward: null,
      toasts: [],
      consoleLines: [],
      errors: [],
    };
  }

  private power(): PowerSlice {
    const { category, power, brush } = this.g.powers;
    return { category, power: power.id, size: brush.size, shape: brush.shape, strength: brush.strength };
  }

  private life(): LifeSlice {
    const { sim } = this.g;
    return { animals: sim?.ecology.total ?? 0, people: sim?.ecology.people ?? 0, trees: sim?.world.treeCount ?? 0 };
  }

  private population({ ecology }: Sim): PopulationSlice {
    const former = this.g.store.get().population;
    const samples = Math.min(ecology.samples, ECOLOGY.samples);
    const fresh = ecology.samples !== this.curvesAt;
    this.curvesAt = ecology.samples;
    return {
      rows: DEFS.map((_, k) => ({
        count: ecology.counts[k],
        trend: ecology.trend(k),
        // The curves only change with the season.
        history: (!fresh && former?.rows[k].history) || Array.from({ length: samples }, (_, n) => ecology.past(k, samples - 1 - n)),
        peak: ecology.peak[k],
        births: ecology.births[k],
        deaths: ecology.deathsOf(k),
      })),
      years: Math.floor((samples - 1) / SEASONS.length),
    };
  }

  /** Rows that have not changed stay the same objects, so nothing is drawn twice. */
  private realms({ kingdoms }: Sim): readonly RealmRow[] {
    const former = this.g.store.get().realms;
    return kingdoms.list
      .map(({ id, name, color, cities, people, era }): RealmRow => {
        const row = { id, name, color, cities: cities.length, people, era };
        const old = former.find((r) => r.id === id);
        return old && shallowEqual(old, row) ? old : row;
      })
      .sort((a, b) => b.people - a.people);
  }

  private flow(): FlowSlice {
    const { flow, sim } = this.g;
    const { job } = flow;
    return {
      screen: job ? 'generating' : sim ? 'playing' : 'creator',
      stage: job?.stage ?? STAGES[0].id,
      progress: job ? Math.round(job.progress * 100) / 100 : 0,
      name: job ? flow.name : '',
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
      particles: stage.fx.particles.count,
      animalsSeen: stage.entities.herds.drawn,
      treesSeen: stage.entities.trees,
      chunksBaked: Math.round((baked * 1000) / Math.max(1, elapsedMs)),
      chunksCached: near.size + mid.size,
      ticksPerFrame: perf.ticksPerFrame(),
      speed: loop.paused ? 0 : loop.speed,
      effectiveSpeed: loop.paused ? 0 : loop.effectiveSpeed,
      quality: this.g.quality.level,
      qualityMax: QUALITY.levels.length - 1,
      units: this.g.units().map((u) => ({ id: u.id, kind: u.kind, ms: u.averageMs, suspended: u.suspended })),
    };
  }
}
