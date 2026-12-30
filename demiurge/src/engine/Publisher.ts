import { DEFS } from '../sim/Kinds';
import { seasonOf, seasonProgress, yearOf } from './Calendar';
import { ECOLOGY, QUALITY, SEASONS, SNAPSHOT_INTERVAL_MS, SOCIETY_MODES, SPEEDS, STAGES, type MapModeId } from './config';
import type { Game } from './Game';
import type { Sim } from './Sim';
import { shallowEqual } from './Store';
import { t } from './strings';
import { bestGood, worthOf } from '../trade/Route';
import { kingdomRows, kingdomView } from '../inspect/kingdom';
import { stanceTo } from '../inspect/relations';
import { townMapRows, type SocietyRow } from '../inspect/townMaps';
import { pastWars, warViews } from '../inspect/war';
import type { FlowSlice, KingdomsSlice, LifeSlice, PerfSlice, PopulationSlice, PowerSlice, RealmRow, CultureRow, FaithRow, RouteRow, TimeSlice, UiSnapshot } from './snapshot';

/** Season progress moves in this many steps, so the date block does not re-render needlessly. */
const PROGRESS_STEPS = 60;
const NOBODY: readonly RealmRow[] = [];
const NONE: readonly CultureRow[] = [];
const NO_FAITH: readonly FaithRow[] = [];
const NO_TOWN: readonly SocietyRow[] = [];
const NO_ROUTE: readonly RouteRow[] = [];
/** Maps whose legend names kingdoms. */
const REALM_MAPS: ReadonlySet<MapModeId> = new Set(['political', 'relations']);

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
      realms: g.sim && REALM_MAPS.has(g.stage.mapModes.mode) ? this.realms(g.sim) : NOBODY,
      cultures: g.sim && g.stage.mapModes.mode === 'cultures' ? this.cultures(g.sim) : NONE,
      faiths: g.sim && g.stage.mapModes.mode === 'faiths' ? this.faiths(g.sim) : NO_FAITH,
      routes: g.sim && g.stage.mapModes.mode === 'trade' ? this.routes(g.sim) : NO_ROUTE,
      society: g.sim ? this.society(g.sim) : NO_TOWN,
      life: this.life(),
      power: this.power(),
      inspector: g.sim && !g.forward.active ? g.selection.model(g.sim) : null,
      population: g.store.get().shell.populationOpen && g.sim ? this.population(g.sim) : null,
      kingdoms: g.store.get().shell.kingdomsOpen && g.sim ? this.kingdoms(g.sim) : null,
      chronicle: g.store.get().shell.chronicleOpen && g.sim && !g.forward.active ? g.reader.slice(g.sim) : null,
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
      cultures: NONE,
      faiths: NO_FAITH,
      routes: NO_ROUTE,
      society: NO_TOWN,
      life: this.life(),
      power: this.power(),
      inspector: null,
      population: null,
      kingdoms: null,
      chronicle: null,
      shell: {
        settingsOpen: false, confirmOpen: false, consoleOpen: false, controlsOpen: false, galleryOpen: false,
        mapMenuOpen: false, sectionOpen: false, agesOpen: false, populationOpen: false, kingdomsOpen: false, chronicleOpen: false, kingdom: 0, fullscreen: 'off', frost: g.quality.frost, crashPanel: false,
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
    const climes = power.dial ? this.g.sim?.climes : undefined;
    return { category, power: power.id, size: brush.size, shape: brush.shape, strength: brush.strength, climate: climes ? { wish: climes.wish, now: Math.round(climes.slider) } : null };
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

  private kingdoms(sim: Sim): KingdomsSlice {
    const { shell } = this.g.store.get();
    const open = sim.kingdoms.get(shell.kingdom);
    // Nobody sees the list while a kingdom is open.
    return open?.proclaimed ? { rows: [], wars: [], past: [], open: kingdomView(sim, open) } : { rows: kingdomRows(sim), wars: warViews(sim), past: pastWars(sim), open: null };
  }

  /** Rows that have not changed stay the same objects, so nothing is drawn twice. */
  private realms(sim: Sim): readonly RealmRow[] {
    const former = this.g.store.get().realms;
    const { mapModes } = this.g.stage;
    const seer = mapModes.mode === 'relations' ? mapModes.seer(sim) : null;
    return sim.kingdoms.list
      .map((k): RealmRow => {
        const { id, name, color, cities, people, era } = k;
        const row = { id, name, color, cities: cities.length, people, era, stance: seer && stanceTo(sim, seer, k) };
        const old = former.find((r) => r.id === id);
        return old && shallowEqual(old, row) ? old : row;
      })
      .sort((a, b) => b.people - a.people);
  }

  private cultures(sim: Sim): readonly CultureRow[] {
    const former = this.g.store.get().cultures;
    const rows: CultureRow[] = [];
    for (const culture of sim.cultures.all) {
      if (!culture || culture.people === 0) continue;
      const { id, name, race, cities, people } = culture;
      const row = { id, name, race, cities, people };
      const old = former.find((r) => r.id === id);
      rows.push(old && shallowEqual(old, row) ? old : row);
    }
    return rows.sort((a, b) => b.people - a.people || a.id - b.id);
  }

  private society(sim: Sim): readonly SocietyRow[] {
    const mode = SOCIETY_MODES.find((id) => id === this.g.stage.mapModes.mode);
    if (!mode) return NO_TOWN;
    const former = this.g.store.get().society;
    const rows = townMapRows(sim, mode).map((row) => {
      const old = former.find((r) => r.key === row.key);
      return old && shallowEqual(old, row) ? old : row;
    });
    return shallowEqual(former, rows) ? former : rows;
  }

  private faiths(sim: Sim): readonly FaithRow[] {
    const former = this.g.store.get().faiths;
    const rows: FaithRow[] = [];
    for (const faith of sim.faiths.all) {
      if (!faith || faith.lost >= 0) continue;
      const { id, name, race, sign, cities, people, parent } = faith;
      const row = { id, name, race, sign, branch: parent !== 0, cities, people };
      const old = former.find((r) => r.id === id);
      rows.push(old && shallowEqual(old, row) ? old : row);
    }
    return rows.sort((a, b) => b.people - a.people || a.id - b.id);
  }

  private routes(sim: Sim): readonly RouteRow[] {
    const former = this.g.store.get().routes;
    return sim.trade.list
      .map((route): RouteRow => {
        const { id, names: [a, b], sea, halt } = route;
        const row = { id, name: t('route.title', { a, b }), sea, closed: halt !== null, worth: Math.round(worthOf(route)), good: bestGood(route) };
        const old = former.find((r) => r.id === id);
        return old && shallowEqual(old, row) ? old : row;
      })
      .sort((x, y) => Number(x.closed) - Number(y.closed) || y.worth - x.worth || x.id - y.id);
  }

  private flow(): FlowSlice {
    const { flow, sim } = this.g;
    const { job } = flow;
    return {
      screen: job ? 'generating' : sim ? 'playing' : 'creator',
      stage: job?.stage ?? STAGES[0].id,
      progress: job ? Math.round(job.progress * 100) / 100 : 0,
      name: job ? flow.name : '',
      years: job?.ages ? job.ages.years : null,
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
