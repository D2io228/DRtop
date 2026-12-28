import { AudioEngine } from '../audio/AudioEngine';
import { Foley } from '../audio/Foley';
import { Selection } from '../inspect/Selection';
import { PowerControl } from '../powers/PowerControl';
import { cursorStyle } from '../render/Cursors';
import { Gallery } from '../render/Gallery';
import { Reader } from './Reader';
import { Stage } from '../render/Stage';
import type { WorldKit } from '../world/WorldGen';
import type { WorldParams } from '../world/World';
import { DeepTime, pastOf } from '../world/DeepTime';
import { AgesControl } from './AgesControl';
import { beginCalendar } from './Calendar';
import { Commands } from './Commands';
import { DENSITY, PAUSED_FX_MS } from './config';
import { Creator } from './Creator';
import { ConsoleLog } from './console/ConsoleLog';
import { CrashTest } from './CrashTest';
import { Diagnostics } from './Diagnostics';
import type { Fault } from './Fault';
import { FastForward } from './FastForward';
import { Fullscreen } from './Fullscreen';
import { Input } from './Input';
import { Loop, type FrameStats, type LoopHost } from './Loop';
import { PerfMonitor } from './PerfMonitor';
import { RngStreams } from './Rng';
import { freshSeed, type Seed } from './Seed';
import { loadSettings, saveSettings, type Settings } from './Settings';
import { Sim, type SimHooks } from './Sim';
import { Publisher } from './Publisher';
import { Quality } from './Quality';
import type { UiSnapshot } from './snapshot';
import { Store } from './Store';
import { t } from './strings';
import { roomFor, Toasts } from './Toasts';
import { WorldFlow } from './WorldFlow';
import { reportNews } from './WorldNews';

/** Changes to the simulation. They are applied between ticks, never in the middle of one. */
export type SimCommand =
  | { type: 'beginWorld'; params: WorldParams; name: string }
  | { type: 'passAges'; span: number }
  | { type: 'leaveWorld' }
  | { type: 'renameWorld'; name: string };

/** Owns every part of the engine. Knows nothing about React. */
export class Game implements LoopHost {
  private static alive = 0;

  seed: Seed = freshSeed();
  /** The living world; null until the first one is ready. */
  sim: Sim | null = null;
  settings: Settings = loadSettings();

  /** Visual randomness only; the simulation has its own stream. */
  readonly fx = new RngStreams(this.seed.value).fx;
  readonly loop = new Loop(this);
  readonly perf = new PerfMonitor();
  readonly quality = new Quality();
  readonly crashTest = new CrashTest();
  readonly cmd = new Commands(this);
  readonly ages = new AgesControl(this);
  readonly store: Store<UiSnapshot>;
  readonly diagnostics: Diagnostics;
  readonly stage: Stage;
  readonly publisher = new Publisher(this);
  readonly input: Input;
  readonly toasts: Toasts;
  readonly console: ConsoleLog;
  readonly fullscreen: Fullscreen;
  readonly flow: WorldFlow;
  readonly creator: Creator;
  readonly gallery = new Gallery();
  readonly reader = new Reader(this);
  readonly forward = new FastForward();
  readonly powers: PowerControl;
  readonly selection = new Selection(this);
  readonly audio: AudioEngine;

  private readonly foley: Foley;
  private readonly lifetime = new AbortController();
  private queue: SimCommand[] = [];

  constructor(canvas: HTMLCanvasElement, private readonly root: HTMLElement) {
    this.audio = new AudioEngine(this.fx, this.onFault);
    this.foley = new Foley(this.audio);
    this.powers = new PowerControl(this, canvas);
    root.style.setProperty('--cursor', cursorStyle('pointer'));
    this.console = new ConsoleLog((consoleLines) => this.store.publish({ consoleLines }));
    this.flow = new WorldFlow(
      this.console,
      (kit, budgetMs) => this.stage.prebake(kit.world, budgetMs),
      (kit) => this.enter(kit),
    );
    this.creator = new Creator(
      this.seed,
      (creator) => this.store.publish({ creator }),
      (params, name) => this.enqueue({ type: 'beginWorld', params, name }),
    );
    this.store = new Store(this.publisher.initial());
    this.toasts = new Toasts((toasts) => this.store.publish({ toasts }));
    this.diagnostics = new Diagnostics(
      () => this.tick(),
      (errors, latest) => {
        this.store.publish({ errors });
        if (!latest) return;
        const { source, message } = latest;
        this.console.print(t('console.threw', { source, message }), 'error');
      },
    );
    this.input = new Input(canvas, (action) => this.cmd.hotkey(action));
    this.stage = new Stage(
      canvas, this.input, this.fx, this.onFault, this.creator.preview, this.crashTest.layer,
      (ms) => (this.loop.freezeMs = ms),
      this.powers, this.selection,
    );
    this.stage.fx.onSound = (id, x, y, gain, pitch) => this.audio.play(id, x, y, gain, pitch);
    this.fullscreen = new Fullscreen(root, (fullscreen, refused) => {
      this.store.patch('shell', { fullscreen });
      if (refused) this.toastFullscreenRefused();
    });

    this.console.print(t('console.welcome'), 'info');
  }

  start(): void {
    Game.alive++;
    const { signal } = this.lifetime;
    this.diagnostics.listen(signal);
    this.input.listen(signal);
    this.fullscreen.listen(signal);
    this.stage.renderer.observe(signal);
    this.audio.listen(signal);
    this.foley.listen(this.root, signal);
    document.addEventListener('visibilitychange', () => this.loop.resync(), { signal });
    this.useSettings();
    this.stage.begin(null);
    this.loop.start();
  }

  /** Leaves nothing behind: React StrictMode and hot reload create a second engine safely. */
  dispose(): void {
    if (this.lifetime.signal.aborted) return;
    this.loop.stop();
    this.lifetime.abort();
    Game.alive--;
  }

  tick(): number {
    return this.sim?.tick ?? 0;
  }

  aliveCount(): number {
    return Game.alive;
  }

  units(): Fault[] {
    return [...(this.sim?.scheduler.faults() ?? []), ...this.stage.renderer.faults(), this.audio.fault];
  }

  enqueue(command: SimCommand): void {
    this.queue.push(command);
  }

  /** Publishes on the next frame instead of waiting for the regular interval. */
  publishSoon(): void {
    this.publisher.soon();
  }

  applySettings(settings: Settings): void {
    this.settings = settings;
    this.useSettings();
    saveSettings(settings);
    this.store.publish({ settings });
    this.publishSoon();
  }

  // Loop callbacks, in the order they run within a frame.

  beginFrame(dtMs: number): void {
    if (this.queue.length > 0) this.runQueue();
    this.flow.update();
    this.stage.ages.draw(this.flow.job?.ages ?? null, dtMs);
    this.forward.update();
    if (!this.sim && !this.flow.job) this.creator.update(dtMs);
    this.powers.update(dtMs);
    if (!this.forward.active) this.sim?.frame(dtMs);
    const { shell, inspector } = this.store.get();
    const { width, height } = this.stage.camera;
    this.toasts.update(dtMs, roomFor(width, height, this.loop.speed, shell.kingdomsOpen || shell.chronicleOpen || inspector !== null, shell.chronicleOpen));
  }

  tickOnce(): void {
    // While it lives ahead, the world does not also live in real time.
    if (!this.forward.active) this.sim?.step();
  }

  render(alpha: number, dtMs: number): void {
    const { loop, stage } = this;
    if (this.forward.active) return;
    // Smoke and leaves hurry a little at high speeds, but never turn into a blur.
    // In a paused world they still answer to the hand of the player.
    stage.fx.pace = !loop.paused ? Math.min(2, loop.speed ** 0.35) : this.powers.idleMs < PAUSED_FX_MS ? 1 : 0;
    // The sun takes its time at every speed: only a paused world holds it.
    if (this.sim && !loop.paused) stage.day.advance(dtMs, this.sim.tick);
    stage.frame(alpha, dtMs);
    this.gallery.draw(dtMs);
  }

  endFrame(frame: FrameStats): void {
    this.input.gesture.consume(frame.intervalMs);
    // Faults of render layers are emitted outside of ticks, possibly while paused.
    this.sim?.events.flush();
    this.perf.record(frame);
    if (this.sim && !this.forward.active && this.quality.update(frame.intervalMs)) this.useSettings();
    this.publisher.frame(frame.intervalMs);
    this.foley.update(this.store.get());
    this.audio.update(this.sim, { camera: this.stage.camera, paused: this.loop.paused, day: this.stage.day, stroke: this.powers.noise }, frame.intervalMs);
  }

  onLoopError(error: unknown): void {
    this.diagnostics.report('loop', error);
  }

  private runQueue(): void {
    const commands = this.queue;
    this.queue = [];
    for (const command of commands) {
      switch (command.type) {
        case 'beginWorld':
          this.leave();
          this.flow.begin(command.params, command.name);
          break;
        case 'passAges':
          this.passAges(command.span);
          break;
        case 'leaveWorld':
          this.leave();
          break;
        case 'renameWorld':
          if (this.sim) this.sim.world.name = command.name;
          this.publishWorld();
      }
    }
  }

  /** The land goes on without anybody to see it: what it becomes is another world of the same name. */
  private passAges(span: number): void {
    const { sim } = this;
    if (!sim) return;
    const { world } = sim;
    const deep = new DeepTime(pastOf(sim, span));
    this.leave();
    this.flow.begin({ ...world.params, kind: 'generated' }, world.name, deep);
  }

  /** Back to no world at all; the creator takes the stage. */
  private leave(): void {
    if (!this.sim) return;
    this.forward.cancel();
    this.sim = null;
    this.selection.clear();
    this.powers.begin(null);
    this.stage.begin(null);
    this.publishSoon();
  }

  private publishWorld(): void {
    this.store.publish({ world: { name: this.sim?.world.name ?? '', seed: this.seed.label } });
  }

  /** The world is built: life begins. */
  private enter(kit: WorldKit): void {
    const sim = new Sim(kit, this.hooks);
    sim.scheduler.add(this.crashTest.system);
    sim.events.on('fault.suspended', (event) => {
      this.toastSuspended(String(event.data?.id), event.data?.kind === 'layer');
    });
    reportNews(this, sim);
    this.sim = sim;
    this.reader.reset();
    this.seed = kit.world.params.seed;
    this.loop.resetTime();
    this.loop.setPaused(false);
    beginCalendar(kit.past?.until ?? 0);
    sim.begin();
    this.selection.clear();
    this.powers.begin(sim);
    this.stage.begin(sim);
    this.toasts.forget();
    if (kit.past) sim.events.emit('age.passed', 3, { years: kit.past.years, cities: kit.past.cities, people: kit.past.people, name: kit.past.greatest });
    else sim.events.emit('world.begun', 1, { seed: this.seed.label });
    this.stage.reveal(sim.world);
    this.publishWorld();
    this.publishSoon();
  }

  private readonly onFault = (fault: Fault, error: unknown): void => {
    this.diagnostics.report(`${fault.kind} ${fault.id}`, error);
    if (!fault.suspended) return;
    this.sim?.events.emit('fault.suspended', 1, { id: fault.id, kind: fault.kind });
    this.console.print(t(`fault.${fault.kind}`, { id: fault.id }), 'error');
  };

  /** What every world reports to: the one on screen and those of `ecotest`. */
  readonly hooks: SimHooks = {
    onFault: this.onFault,
    onEventError: (error, type) => this.diagnostics.report(`event ${type}`, error),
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

  private useSettings(): void {
    this.stage.reduceMotion = this.settings.reduceMotion;
    this.stage.camera.pixelPerfect = this.settings.pixelPerfect;
    this.audio.setVolumes(this.settings.volume, this.settings.muted);
    this.stage.fx.particles.density = DENSITY[this.settings.particles] * this.quality.particles;
    this.stage.fx.decorated = this.quality.decoration;
    this.store.patch('shell', { frost: this.quality.frost });
  }
}
