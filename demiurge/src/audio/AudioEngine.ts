import { MARCH } from '../civ/Raids';
import { MOOD } from '../dragon/Dragon';
import { AMBIENCE, MUSIC, SIGNATURE, UI_RULES, type StrokeSoundId, type UiSoundId, type VolumeId } from '../engine/config';
import { seasonOf } from '../engine/Calendar';
import type { SoundId } from '../engine/Effects';
import { Fault, type FaultReporter } from '../engine/Fault';
import type { Rng } from '../engine/Rng';
import type { Sim } from '../engine/Sim';
import { Ambience } from './Ambience';
import type { Hour } from './Calls';
import { Ear } from './Ear';
import { Mixer } from './Mixer';
import { Music } from './Music';
import { Sfx } from './Sfx';
import { Strokes } from './Strokes';
import { Synth } from './Synth';
import { strifeOf, WarDrums } from './WarDrums';

/** Everything that exists only once the browser allows sound. */
interface Rig {
  readonly ctx: AudioContext;
  readonly mixer: Mixer;
  readonly sfx: Sfx;
  readonly strokes: Strokes;
  readonly ambience: Ambience;
  readonly music: Music;
  readonly drums: WarDrums;
}

/** What the ears need to know about the view and about the hand. */
export interface Listening {
  camera: { x: number; y: number; zoom: number; tilesWide(): number; tilesHigh(): number };
  paused: boolean;
  day: Hour;
  /** Material under the working brush, where, and how hard it works (0..1). */
  stroke: { sound: StrokeSoundId | null; x: number; level: number };
}

/** Browsers allow sound from the first of these on. */
const GESTURES = ['pointerdown', 'pointerup', 'keydown', 'click'] as const;

/** How dangerous the world is right now, 0..1. */
export function dangerOf(s: Sim): number {
  let threat = s.meteors.falling.length > 0 || s.meteors.craters.length > 0 || s.quakes.list.length > 0 || s.volcanoes.hot ? MUSIC.meteor : 0;
  for (const { stage } of s.raids.list) if (stage === MARCH.loot) threat = Math.max(threat, MUSIC.raid);
  for (const { mood } of s.dragons.list) if (mood === MOOD.raid || mood === MOOD.burn) threat = Math.max(threat, MUSIC.dragon);
  if (s.battles.list.length > 0) threat = Math.max(threat, MUSIC.war);
  return Math.min(1, threat + Math.sqrt(s.fire.tiles.length / MUSIC.blaze));
}

/**
 * All sound, made on the spot. Silent until the player first touches the page; if anything in it
 * fails, the game goes on without sound.
 */
export class AudioEngine {
  readonly fault = new Fault('audio', 'system');
  private readonly ear = new Ear();
  private rig: Rig | null = null;
  private volume: Readonly<Record<VolumeId, number>> = { master: 0, music: 0, effects: 0, ambience: 0 };
  private muted = false;

  constructor(
    private readonly rng: Rng,
    private readonly onFault: FaultReporter,
  ) {}

  /** 'off' before the first gesture, then what the browser says. */
  get state(): string {
    return this.rig?.ctx.state ?? 'off';
  }

  get playing(): number {
    return this.rig?.sfx.playing ?? 0;
  }

  listen(signal: AbortSignal): void {
    for (const type of GESTURES) window.addEventListener(type, () => this.wake(), { signal, capture: true, passive: true });
    document.addEventListener('visibilitychange', () => this.rest(), { signal });
    signal.addEventListener('abort', () => {
      void this.rig?.ctx.close();
      this.rig = null;
    });
  }

  setVolumes(volume: Readonly<Record<VolumeId, number>>, muted: boolean): void {
    this.volume = volume;
    this.muted = muted;
    this.rig?.mixer.setVolumes(volume, muted);
  }

  /** Once per frame. */
  update(s: Sim | null, { camera, paused, day, stroke }: Listening, dtMs: number): void {
    const { rig, ear, fault } = this;
    if (!rig || fault.suspended || rig.ctx.state !== 'running') return;
    const start = performance.now();
    try {
      ear.x = camera.x;
      ear.y = camera.y;
      ear.zoom = camera.zoom;
      ear.halfW = camera.tilesWide() / 2;
      ear.halfH = camera.tilesHigh() / 2;
      rig.ambience.update(s, day, paused, dtMs);
      rig.strokes.update(s ? stroke.sound : null, stroke.x, stroke.level);
      const { gloom, snow } = rig.ambience.scene;
      rig.music.update(s ? seasonOf(s.tick) : 'spring', s ? dangerOf(s) : 0, { night: day.night, dawn: day.dawn, gloom, frost: snow }, dtMs);
      rig.drums.update(s && !paused ? strifeOf(s, ear) : 0, dtMs);
      fault.succeed(performance.now() - start);
    } catch (error) {
      this.fail(error);
    }
  }

  /** A sound at a place in the world. */
  play(id: SoundId, x: number, y: number, gain = 1, pitch = 1): void {
    this.sound((rig) => rig.sfx.play(id, x, y, gain, pitch));
  }

  /** A sound of the interface. */
  ui(id: UiSoundId, pitch = 1): void {
    if (UI_RULES[id].gain > 0) this.sound((rig) => rig.sfx.playUi(id, pitch));
  }

  private sound(run: (rig: Rig) => void): void {
    if (!this.rig || this.fault.suspended || this.muted || this.rig.ctx.state !== 'running') return;
    try {
      run(this.rig);
    } catch (error) {
      this.fail(error);
    }
  }

  private fail(error: unknown): void {
    this.fault.fail();
    this.onFault(this.fault, error);
    if (this.fault.suspended) void this.rig?.ctx.suspend();
  }

  /** The first gesture builds everything; later ones wake a context the system has put to sleep. */
  private wake(): void {
    if (this.fault.suspended || document.hidden) return;
    if (!this.rig) {
      if (typeof AudioContext === 'undefined' || navigator.userActivation?.isActive === false) return;
      try {
        this.rig = this.build();
      } catch (error) {
        this.fail(error);
      }
    }
    if (this.rig && this.rig.ctx.state !== 'running') void this.rig.ctx.resume().catch(() => undefined);
  }

  private rest(): void {
    if (!this.rig || this.fault.suspended) return;
    void (document.hidden ? this.rig.ctx.suspend() : this.rig.ctx.resume()).catch(() => undefined);
  }

  private build(): Rig {
    const { rng, ear } = this;
    const ctx = new AudioContext({ latencyHint: 'interactive' });
    const mixer = new Mixer(ctx, rng);
    const synth = new Synth(ctx, rng);
    mixer.setVolumes(this.volume, this.muted);
    return {
      ctx,
      mixer,
      sfx: new Sfx(mixer, synth, ear),
      strokes: new Strokes(mixer, synth, ear),
      ambience: new Ambience(mixer, synth, ear, (x, y) => this.play('crackle', x, y), (city) => this.play(SIGNATURE[city.race], city.x, city.y, AMBIENCE.town.gain)),
      music: new Music(mixer, synth),
      drums: new WarDrums(mixer, synth),
    };
  }
}
