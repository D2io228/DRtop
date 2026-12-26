import { beforeAll, describe, expect, it, vi } from 'vitest';
import { dangerOf } from '../src/audio/AudioEngine';
import { mingle, survey, type Scene } from '../src/audio/Ambience';
import type { AudioEngine } from '../src/audio/AudioEngine';
import { Ear } from '../src/audio/Ear';
import { Foley } from '../src/audio/Foley';
import type { Mixer } from '../src/audio/Mixer';
import { hertz, pitchOf } from '../src/audio/Music';
import { Sfx } from '../src/audio/Sfx';
import type { Synth } from '../src/audio/Synth';
import { MARCH } from '../src/civ/Raids';
import { AMBIENCE, AUDIO, BIOME, DEFAULT_VOLUME, MOODS, MUSIC, RACES, SIGNATURE, SOUND_RULES, UI_RULES, WATER, type UiSoundId } from '../src/engine/config';
import { SOUNDS, type SoundId } from '../src/engine/Effects';
import { Rng } from '../src/engine/Rng';
import { loadSettings } from '../src/engine/Settings';
import type { UiSnapshot } from '../src/engine/snapshot';
import { isTall } from '../src/sim/Trees';
import { flat, live, town } from './worlds';

const ear = (x = 50, y = 50, zoom = 20): Ear => Object.assign(new Ear(), { x, y, zoom, halfW: 640 / zoom, halfH: 360 / zoom });

describe('Place of a sound', () => {
  it('pans with the position on screen and never leaves one ear empty', () => {
    const e = ear();
    expect(e.panOf(50)).toBe(0);
    expect(e.panOf(60)).toBeGreaterThan(0);
    expect(e.panOf(500)).toBe(AUDIO.pan);
    expect(e.panOf(-500)).toBe(-AUDIO.pan);
  });

  it('is loudest in the middle and almost gone two screens away', () => {
    const e = ear();
    const at = (x: number, id: SoundId = 'thud'): number => e.gainOf(x, 50, SOUND_RULES[id]);
    expect(at(50)).toBeGreaterThan(at(75));
    expect(at(75)).toBeGreaterThan(at(100));
    expect(at(50 + 32 * 5)).toBeLessThan(0.001);
    expect(at(50 + 32 * 5, 'boom')).toBeGreaterThan(0.05);
  });

  it('lets creatures speak only close by, and thunder from any height', () => {
    for (const id of ['sheep', 'wolf', 'rabbit', 'bear', 'deer', 'fish'] as const) {
      expect(ear(50, 50, 5).gainOf(50, 50, SOUND_RULES[id])).toBe(0);
      expect(ear(50, 50, 20).gainOf(50, 50, SOUND_RULES[id])).toBeCloseTo(1);
    }
    expect(ear(50, 50, 1).gainOf(50, 50, SOUND_RULES.thunder)).toBeGreaterThan(0.3);
  });
});

describe('Limits of effect voices', () => {
  const clock = { currentTime: 0 };
  let sfx: Sfx;
  /** Start times of everything that was played. */
  const starts: number[] = [];

  beforeAll(() => {
    class FakeNode {
      connect<T>(next: T): T {
        return next;
      }
    }
    vi.stubGlobal('GainNode', FakeNode);
    vi.stubGlobal('StereoPannerNode', FakeNode);
    const length = (at: number, o: { rise?: number; hold?: number; fall: number }): number => {
      starts.push(at);
      return at + (o.rise ?? 0) + (o.hold ?? 0) + o.fall;
    };
    const synth = { ctx: clock, rng: new Rng(5), tone: (_: unknown, at: number, o: never) => length(at, o), hiss: (_: unknown, at: number, o: never) => length(at, o) };
    const bus = { dry: new FakeNode(), wet: new FakeNode() };
    sfx = new Sfx({ effects: bus, ui: bus } as unknown as Mixer, synth as unknown as Synth, ear());
  });

  it('never exceeds the voices of a kind or of all together', () => {
    const kind = (id: SoundId): number => {
      const { world } = sfx as unknown as { world: Record<SoundId, { ends: Float64Array }> };
      return world[id].ends.reduce((n, end) => n + (end > clock.currentTime ? 1 : 0), 0);
    };
    let most = 0;
    for (let frame = 0; frame < 400; frame++) {
      clock.currentTime += 1 / 60;
      for (const id of SOUNDS) for (let k = 0; k < 5; k++) sfx.play(id, 50, 50, 1, 1);
      for (const id of SOUNDS) expect(kind(id)).toBeLessThanOrEqual(SOUND_RULES[id].voices);
      most = Math.max(most, sfx.playing);
    }
    expect(most).toBeLessThanOrEqual(AUDIO.voices);
    expect(most).toBeGreaterThan(20);
  });

  it('does not stack identical sounds of one moment', () => {
    clock.currentTime += 60;
    starts.length = 0;
    for (let k = 0; k < 50; k++) sfx.play('blip', 50, 50, 1, 1);
    // One blip is two notes.
    expect(starts).toHaveLength(2);
  });

  it('delays thunder by its distance, not the light', () => {
    clock.currentTime += 60;
    starts.length = 0;
    sfx.play('thunder', 50 + 27.5, 50, 1, 1);
    expect(Math.min(...starts) - clock.currentTime).toBeCloseTo(0.5, 1);
  });

  it('plays nothing that nobody could hear', () => {
    clock.currentTime += 60;
    starts.length = 0;
    sfx.play('thud', 900, 900, 1, 1);
    expect(starts).toHaveLength(0);
  });
});

describe('Ambience', () => {
  const s = live('velmora');
  const { world } = s;
  const scene: Scene = { ocean: 0, oceanX: 0, forest: 0, fires: 0, fireX: 0, rain: 0, rainX: 0, people: 0, peopleX: 0, pitch: 1, fighting: 0, fightX: 0, town: null, close: 0 };
  /** The place where most tiles around it fulfill a condition. */
  const best = (fits: (i: number) => boolean): [x: number, y: number] => {
    let most = -1;
    let spot: [number, number] = [0, 0];
    for (let y = 15; y < world.h - 15; y += 3) {
      for (let x = 15; x < world.w - 15; x += 3) {
        let n = 0;
        for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) if (fits((y + dy) * world.w + x + dx)) n++;
        if (n > most) {
          most = n;
          spot = [x, y];
        }
      }
    }
    return spot;
  };

  it('hears the rain of a front where the camera is, and no snow', () => {
    const sim = live('rainy');
    const [x, y] = best((i) => sim.world.biome[i] === BIOME.forest);
    survey(sim, ear(x, y, 20), scene);
    expect(scene.rain).toBe(0);
    /** The loudest rain while a front passes, and the most that fell meanwhile. */
    const pass = (kind: 'rain' | 'snow'): [heard: number, fell: number] => {
      let heard = 0;
      let fell = 0;
      sim.weather.call(sim, kind, x, y);
      for (let k = 0; k < 90; k++) {
        sim.step();
        survey(sim, ear(x, y, 20), scene);
        heard = Math.max(heard, scene.rain);
        fell = Math.max(fell, sim.weather.rainAt(x, y));
      }
      sim.weather.clear();
      return [heard, fell];
    };
    // The land is still frozen when a world begins; in summer it is not.
    const [snowHeard, snowFell] = pass('snow');
    expect(snowFell).toBeGreaterThan(0.3);
    expect(snowHeard).toBeLessThan(0.05);
    while (sim.tick < 220) sim.step();
    const [rainHeard, rainFell] = pass('rain');
    expect(rainFell).toBeGreaterThan(0.3);
    expect(rainHeard).toBeCloseTo(rainFell, 1);
  });

  it('hears the sea over the sea and birds over the woods', () => {
    survey(s, ear(...best((i) => world.water[i] === WATER.ocean), 50), scene);
    expect(scene.ocean).toBeGreaterThan(0.9);
    expect(scene.forest).toBeLessThan(0.1);
    survey(s, ear(...best((i) => isTall(world, i)), 50), scene);
    expect(scene.forest).toBeGreaterThan(0.5);
    expect(scene.ocean).toBeLessThan(0.2);
  });

  it('hears a town by its people, and knows whose town it is', () => {
    const quiet = flat();
    const near = ear(100, 100, 20);
    mingle(quiet, near, scene);
    expect(scene).toMatchObject({ people: 0, town: null });
    for (const race of [0, 1, 2, 3]) {
      const w = flat();
      const c = town(w, 20, 100, 100, race);
      mingle(w, near, scene);
      expect(scene.town).toBe(c);
      expect(scene.people).toBeGreaterThan(10);
      expect(scene.pitch).toBeCloseTo(AMBIENCE.crowd.pitch[race]);
      expect(Math.abs(scene.peopleX - 100)).toBeLessThan(8);
      mingle(w, ear(200, 200, 20), scene);
      expect(scene).toMatchObject({ people: 0, town: null });
    }
    expect(new Set(SIGNATURE).size).toBe(RACES.length);
  });

  it('grows uneasy while a band is at the gates', () => {
    const w = flat();
    const a = town(w, 12, 90, 100, 3);
    const b = town(w, 12, 124, 100, 0);
    expect(dangerOf(w)).toBe(0);
    const raid = w.raids.send(w, a, b, a.members.slice(0, 4));
    expect(dangerOf(w)).toBe(0);
    raid.stage = MARCH.loot;
    expect(dangerOf(w)).toBeCloseTo(MUSIC.raid);
  });

  it('hears fire only while it is in view, and grows uneasy with it', () => {
    const [x, y] = best((i) => isTall(world, i));
    expect(dangerOf(s)).toBe(0);
    for (let k = -3; k <= 3; k++) s.fire.ignite(s, world.at(x + k, y));
    survey(s, ear(x, y, 50), scene);
    expect(scene.fires).toBeGreaterThan(0);
    expect(dangerOf(s)).toBeGreaterThan(0.05);
    survey(s, ear(x + 60, y, 50), scene);
    expect(scene.fires).toBe(0);
    s.meteors.call(x, y, 5, 1);
    expect(dangerOf(s)).toBeGreaterThan(0.7);
  });
});

describe('Music', () => {
  it('has a mode for each season whose melody and chords belong together', () => {
    for (const mood of Object.values(MOODS)) {
      expect(mood.scale).toHaveLength(7);
      expect(mood.scale).toEqual([...mood.scale].sort((a, b) => a - b));
      for (const note of mood.five) expect(mood.scale).toContain(note);
      expect(mood.progressions.length).toBeGreaterThan(1);
      for (const progression of mood.progressions) expect(progression).toHaveLength(4);
    }
    const [low, high] = MUSIC.chord;
    expect(low * MUSIC.half).toBeGreaterThanOrEqual(8);
    expect(high * MUSIC.half).toBeLessThanOrEqual(16);
  });

  it('finds the notes of a scale in every octave', () => {
    const { summer } = MOODS;
    expect(pitchOf(summer, 0)).toBe(0);
    expect(pitchOf(summer, 7)).toBe(12);
    expect(pitchOf(summer, -1)).toBe(-1);
    expect(pitchOf(summer, 9)).toBe(16);
    expect(hertz(9)).toBeCloseTo(220, 0);
  });
});

describe('Volumes', () => {
  const load = (stored: string | null) => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    vi.stubGlobal('localStorage', { getItem: () => stored });
    return loadSettings();
  };

  it('begin at 35 % for the music and 70 % for the rest', () => {
    expect(load(null).volume).toEqual({ master: 0.7, music: 0.35, effects: 0.7, ambience: 0.7 });
  });

  it('survive damaged storage', () => {
    expect(load('{"volume":null}').volume).toEqual(DEFAULT_VOLUME);
    expect(load('{"volume":{"music":9,"master":"loud","effects":0},"muted":true}')).toMatchObject({
      volume: { master: 0.7, music: 1, effects: 0, ambience: 0.7 }, muted: true,
    });
  });
});

describe('Interface sounds', () => {
  const played: UiSoundId[] = [];
  const foley = new Foley({ ui: (id: UiSoundId) => played.push(id) } as unknown as AudioEngine);
  const base = {
    flow: { screen: 'playing' }, shell: { settingsOpen: false, mapMenuOpen: false, fullscreen: 'off' }, time: { paused: false, speedIndex: 0 },
    view: { mapMode: 'terrain' }, power: { category: 'terrain', power: 'sand', size: 4, shape: 'circle', strength: 2 }, inspector: null, toasts: [],
  } as unknown as UiSnapshot;
  let now = base;
  const change = (next: object): UiSoundId[] => {
    played.length = 0;
    now = { ...now, ...next };
    foley.update(now);
    return [...played];
  };

  it('answer to what has changed, whoever caused it', () => {
    expect(change({})).toEqual([]);
    expect(change({ power: { ...now.power, power: 'fire', category: 'disasters' } })).toEqual(['select']);
    expect(change({ power: { ...now.power, size: 9 } })).toEqual(['tick']);
    expect(change({ time: { ...now.time, paused: true } })).toEqual(['pause']);
    expect(change({ time: { ...now.time, paused: false } })).toEqual(['resume']);
    expect(change({ shell: { ...now.shell, settingsOpen: true } })).toEqual(['open']);
    expect(change({ shell: { ...now.shell, settingsOpen: false, mapMenuOpen: true } })).toEqual([]);
    expect(change({ shell: { ...now.shell, mapMenuOpen: false } })).toEqual(['close']);
    expect(change({ toasts: [{ id: 1, tone: 'danger' }] })).toEqual(['alert']);
    // The same toast counts up without another sound.
    expect(change({ toasts: [{ id: 1, tone: 'danger', count: 2 }] })).toEqual([]);
    expect(change({ toasts: [] })).toEqual([]);
  });

  it('are quieter than the world', () => {
    expect(UI_RULES.hover.gain).toBeLessThan(0.1);
    for (const { gain } of Object.values(UI_RULES)) expect(gain).toBeLessThan(SOUND_RULES.boom.gain / 2);
  });
});
