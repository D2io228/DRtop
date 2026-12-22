import { Backdrop } from '../render/Backdrop';
import { Renderer } from '../render/Renderer';
import { Calendar, seasonOf, seasonProgress, yearOf } from './Calendar';
import { Commands } from './Commands';
import { SNAPSHOT_INTERVAL_MS, SPEEDS } from './config';
import { ConsoleLog } from './console/ConsoleLog';
import { CrashTest } from './CrashTest';
import { Diagnostics } from './Diagnostics';
import { EventBus } from './EventBus';
import type { Fault } from './Fault';
import { Fullscreen } from './Fullscreen';
import { Input } from './Input';
import { Loop, type FrameStats, type LoopHost } from './Loop';
import { PerfMonitor } from './PerfMonitor';
import { RngStreams } from './Rng';
import { Scheduler } from './Scheduler';
import { freshSeed, type Seed } from './Seed';
import { loadSettings, saveSettings, type Settings } from './Settings';
import type { PerfSlice, TimeSlice, UiSnapshot } from './snapshot';
import { Store } from './Store';
import { t } from './strings';
import { Toasts } from './Toasts';

/** Changes to the simulation. They are applied between ticks, never in the middle of one. */
export type SimCommand = { type: 'beginWorld'; seed: Seed };

/** Season progress moves in this many steps, so the date block does not re-render needlessly. */
const PROGRESS_STEPS = 60;

/** Owns every part of the engine. Knows nothing about React. */
export class Game implements LoopHost {
  private static alive = 0;

  tick = 0;
  seed: Seed = freshSeed();
  settings: Settings = loadSettings();

  readonly rng = new RngStreams(this.seed.value);
  readonly loop = new Loop(this);
  readonly perf = new PerfMonitor();
  readonly crashTest = new CrashTest();
  readonly cmd = new Commands(this);
  readonly store: Store<UiSnapshot>;
  readonly diagnostics: Diagnostics;
  readonly events: EventBus;
  readonly scheduler: Scheduler;
  readonly renderer: Renderer;
  readonly input: Input;
  readonly toasts: Toasts;
  readonly console: ConsoleLog;
  readonly fullscreen: Fullscreen;

  private readonly lifetime = new AbortController();
  private queue: SimCommand[] = [];
  private sinceSnapshotMs = 0;
  private snapshotDue = true;

  constructor(canvas: HTMLCanvasElement, root: HTMLElement) {
    this.store = new Store(this.initialSnapshot());
    this.toasts = new Toasts((toasts) => this.store.publish({ toasts }));
    this.console = new ConsoleLog((consoleLines) => this.store.publish({ consoleLines }));
    this.diagnostics = new Diagnostics(
      () => this.tick,
      (errors, latest) => {
        this.store.publish({ errors });
        if (!latest) return;
        const { source, message } = latest;
        this.console.print(t('console.threw', { source, message }), 'error');
      },
    );
    this.events = new EventBus(
      () => this.tick,
      (error, type) => this.diagnostics.report(`event ${type}`, error),
    );
    this.scheduler = new Scheduler(this.onFault);
    this.renderer = new Renderer(canvas, this.onFault);
    this.input = new Input(canvas, (action) => this.cmd.hotkey(action));
    this.fullscreen = new Fullscreen(root, (fullscreen, refused) => {
      this.store.patch('shell', { fullscreen });
      if (refused) this.toastFullscreenRefused();
    });

    this.scheduler.add(new Calendar());
    this.scheduler.add(this.crashTest.system);
    this.renderer.add(new Backdrop(this.rng.fx, this.input.gesture));
    this.renderer.add(this.crashTest.layer);
    this.events.on('fault.suspended', (event) => {
      this.toastSuspended(String(event.data?.id), event.data?.kind === 'layer');
    });
    this.console.print(t('console.welcome'), 'info');
  }

  start(): void {
    Game.alive++;
    const { signal } = this.lifetime;
    this.diagnostics.listen(signal);
    this.input.listen(signal);
    this.fullscreen.listen(signal);
    this.renderer.observe(signal);
    document.addEventListener('visibilitychange', () => this.loop.resync(), { signal });
    this.beginWorld(this.seed);
    this.loop.start();
  }

  /** Leaves nothing behind: React StrictMode and hot reload create a second engine safely. */
  dispose(): void {
    if (this.lifetime.signal.aborted) return;
    this.loop.stop();
    this.lifetime.abort();
    Game.alive--;
  }

  aliveCount(): number {
    return Game.alive;
  }

  units(): Fault[] {
    return [...this.scheduler.faults(), ...this.renderer.faults()];
  }

  enqueue(command: SimCommand): void {
    this.queue.push(command);
  }

  /** Publishes on the next frame instead of waiting for the regular interval. */
  publishSoon(): void {
    this.snapshotDue = true;
  }

  applySettings(settings: Settings): void {
    this.settings = settings;
    this.renderer.reduceMotion = settings.reduceMotion;
    saveSettings(settings);
    this.store.publish({ settings });
    this.publishSoon();
  }

  // Loop callbacks, in the order they run within a frame.

  beginFrame(dtMs: number): void {
    if (this.queue.length > 0) this.runQueue();
    this.toasts.update(dtMs);
  }

  tickOnce(): void {
    this.tick++;
    this.scheduler.tick(this);
    this.events.flush();
  }

  render(alpha: number, dtMs: number): void {
    this.renderer.draw(alpha, dtMs);
  }

  endFrame(frame: FrameStats): void {
    this.input.gesture.consume();
    // Faults of render layers are emitted outside of ticks, possibly while paused.
    this.events.flush();
    this.perf.record(frame);
    this.sinceSnapshotMs += frame.intervalMs;
    if (!this.snapshotDue && this.sinceSnapshotMs < SNAPSHOT_INTERVAL_MS) return;
    this.snapshotDue = false;
    this.sinceSnapshotMs = 0;
    this.store.publish({
      time: this.timeSlice(),
      perf: this.settings.showPerf ? this.perfSlice() : null,
    });
  }

  onLoopError(error: unknown): void {
    this.diagnostics.report('loop', error);
  }

  private runQueue(): void {
    const commands = this.queue;
    this.queue = [];
    for (const command of commands) this.beginWorld(command.seed);
  }

  private beginWorld(seed: Seed): void {
    this.seed = seed;
    this.tick = 0;
    this.rng.reseed(seed.value);
    this.loop.resetTime();
    this.events.reset();
    this.renderer.reduceMotion = this.settings.reduceMotion;
    this.scheduler.init(this);
    this.renderer.begin();
    this.events.emit('world.begun', 1, { seed: seed.label });
    this.console.print(t('world.begun', { seed: seed.label }), 'info');
    this.store.publish({ world: { seed: seed.label } });
    this.publishSoon();
  }

  private readonly onFault = (fault: Fault, error: unknown): void => {
    this.diagnostics.report(`${fault.kind} ${fault.id}`, error);
    if (!fault.suspended) return;
    this.events.emit('fault.suspended', 1, { id: fault.id, kind: fault.kind });
    this.console.print(t(`fault.${fault.kind}`, { id: fault.id }), 'error');
  };

  private toastSuspended(id: string, layer: boolean): void {
    this.toasts.push({
      key: `fault ${id}`,
      icon: 'warning',
      tone: 'danger',
      text: () => t(layer ? 'fault.layer' : 'fault.system', { id }),
      action: 'openConsole',
    });
  }

  private toastFullscreenRefused(): void {
    this.toasts.push({
      key: 'fullscreen',
      icon: 'fullscreen',
      tone: 'info',
      text: () => t('toast.fullscreenRefused'),
    });
  }

  private initialSnapshot(): UiSnapshot {
    return {
      time: this.timeSlice(),
      world: { seed: this.seed.label },
      shell: { settingsOpen: false, consoleOpen: false, fullscreen: 'off', crashPanel: false },
      settings: this.settings,
      perf: null,
      toasts: [],
      consoleLines: [],
      errors: [],
    };
  }

  private timeSlice(): TimeSlice {
    const { loop, tick } = this;
    return {
      year: yearOf(tick),
      season: seasonOf(tick),
      seasonProgress: Math.floor(seasonProgress(tick) * PROGRESS_STEPS) / PROGRESS_STEPS,
      paused: loop.paused,
      speedIndex: SPEEDS.findIndex((speed) => speed === loop.speed),
      effectiveSpeed: loop.throttled ? loop.effectiveSpeed : null,
    };
  }

  private perfSlice(): PerfSlice {
    const { perf, loop } = this;
    return {
      fps: perf.fps(),
      fpsLow: perf.fpsLow(),
      frameMs: perf.frameMs(),
      simMs: perf.simMs(),
      renderMs: perf.renderMs(),
      ticksPerFrame: perf.ticksPerFrame(),
      speed: loop.paused ? 0 : loop.speed,
      effectiveSpeed: loop.paused ? 0 : loop.effectiveSpeed,
      units: this.units().map((u) => ({
        id: u.id,
        kind: u.kind,
        ms: u.averageMs,
        suspended: u.suspended,
      })),
    };
  }
}
