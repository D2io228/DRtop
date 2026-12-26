import { seasonIndexOf } from '../engine/Calendar';
import { AMBIENCE, AUDIO, FIRST_RACE, isPerson, WATER } from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { City } from '../civ/City';
import { STATE } from '../sim/Creatures';
import { isTall } from '../sim/Trees';
import type { Ear } from './Ear';
import type { Mixer } from './Mixer';
import type { Synth } from './Synth';

const BEDS = ['wind', 'ocean', 'leaves', 'fire', 'rain', 'crowd', 'din'] as const;
type BedId = (typeof BEDS)[number];

/** An endless sound whose loudness and place follow the view. */
interface Bed {
  readonly gain: GainNode;
  readonly pan: StereoPannerNode;
}

/** What the view holds: shares 0..1 of the screen, and where on it (tiles). */
export interface Scene {
  ocean: number;
  oceanX: number;
  forest: number;
  fires: number;
  fireX: number;
  rain: number;
  rainX: number;
  /** People who are up and about, the middle of them, and the pitch of their voices. */
  people: number;
  peopleX: number;
  pitch: number;
  /** People who fight, and the middle of them. */
  fighting: number;
  fightX: number;
  /** The town the view is on, if any. */
  town: City | null;
  /** 0 = the whole world from far above, 1 = close to the ground. */
  close: number;
}

/** Looks at evenly spread points of the view, and at what burns in it. */
export function survey(s: Sim, ear: Ear, out: Scene): void {
  const { world, fire, rain, weather } = s;
  const [nx, ny] = AMBIENCE.points;
  let water = 0;
  let waterX = 0;
  let trees = 0;
  for (let k = 0; k < nx * ny; k++) {
    const x = ear.x + (((k % nx) + 0.5) / nx - 0.5) * 2 * ear.halfW;
    const y = ear.y + ((((k / nx) | 0) + 0.5) / ny - 0.5) * 2 * ear.halfH;
    const i = world.at(x, y);
    if (i < 0) continue;
    if (world.water[i] !== WATER.none) {
      const share = world.water[i] === WATER.ocean ? 1 : 0.35;
      water += share;
      waterX += share * x;
    } else if (woods(s, i)) trees++;
  }
  out.ocean = water / (nx * ny);
  out.oceanX = water > 0 ? waterX / water : ear.x;
  out.forest = Math.min(1, (trees / (nx * ny)) * 1.6);

  out.fires = 0;
  let sum = 0;
  for (const i of fire.tiles) {
    const x = i % world.w;
    const y = (i / world.w) | 0;
    if (Math.abs(x - ear.x) > ear.halfW || Math.abs(y - ear.y) > ear.halfH) continue;
    out.fires++;
    sum += x;
  }
  out.fireX = out.fires > 0 ? sum / out.fires : ear.x;

  const off = Math.max(Math.abs(rain.x - ear.x) / ear.halfW, Math.abs(rain.y - ear.y) / ear.halfH);
  out.rain = rain.falling * Math.max(0, Math.min(1, 2 - off));
  out.rainX = rain.x;
  out.close = Math.max(0, Math.min(1, Math.log2(ear.zoom / 1.5) / Math.log2(20 / 1.5)));
  // The rain of a front is all around; snow falls without a sound.
  const middle = world.at(ear.x, ear.y);
  const front = middle < 0 ? 0 : weather.rainAt(ear.x, ear.y) * (1 - weather.snowShare(s, middle)) * (0.2 + 0.8 * out.close);
  if (front > out.rain) {
    out.rain = front;
    out.rainX = ear.x;
  }
}

/** Counts the people on screen who can be heard talking, and finds the town around them. */
export function mingle(s: Sim, ear: Ear, out: Scene): void {
  const { count, alive, species, state, x, y } = s.animals.pool;
  out.people = out.fighting = 0;
  let strife = 0;
  let sum = 0;
  let pitch = 0;
  for (let i = 0; i < count; i++) {
    if (alive[i] === 0 || !isPerson(species[i]) || state[i] === STATE.indoors || state[i] === STATE.sleep || state[i] === STATE.dead) continue;
    if (Math.abs(x[i] - ear.x) > ear.halfW || Math.abs(y[i] - ear.y) > ear.halfH) continue;
    if (state[i] === STATE.fight) {
      out.fighting++;
      strife += x[i];
      continue;
    }
    out.people++;
    sum += x[i];
    pitch += AMBIENCE.crowd.pitch[species[i] - FIRST_RACE];
  }
  out.peopleX = out.people > 0 ? sum / out.people : ear.x;
  out.pitch = out.people > 0 ? pitch / out.people : 1;
  out.fightX = out.fighting > 0 ? strife / out.fighting : ear.x;

  out.town = null;
  let least = 1;
  for (const c of s.cities.list) {
    const off = Math.max(Math.abs(c.x - ear.x) / ear.halfW, Math.abs(c.y - ear.y) / ear.halfH);
    if (off >= least || c.members.length < AMBIENCE.town.people) continue;
    least = off;
    out.town = c;
  }
}

/** Is there a grown tree on this tile or right beside it? Between two trunks one is still in the woods. */
function woods({ world }: Sim, i: number): boolean {
  return isTall(world, i) || isTall(world, i + 1) || isTall(world, i + world.w) || isTall(world, i + world.w + 1);
}

/** Three people who talk at the same time: pitch in hertz, where the mouth resonates, and how fast the syllables come. */
const TALKERS = [[112, 560, 3.1], [164, 840, 4.3], [221, 1150, 3.7]] as const;

/** The same three when they shout. */
const SHOUTERS = [[188, 820, 5.3], [246, 1080, 6.7], [310, 1420, 6.1]] as const;

/** Wind, waves, leaves and birds, fire and rain, the talk and the music of towns, the din of battles: mixed from what is on screen. */
export class Ambience {
  private readonly beds: Record<BedId, Bed>;
  private readonly scene: Scene = { ocean: 0, oceanX: 0, forest: 0, fires: 0, fireX: 0, rain: 0, rainX: 0, people: 0, peopleX: 0, pitch: 1, fighting: 0, fightX: 0, town: null, close: 0 };
  /** Of the talkers: what is tuned to the people in view, and to which frequency for humans. */
  private readonly tuned: Array<readonly [param: AudioParam, hertz: number]> = [];
  /** The town that was in view last, and seconds until it is heard. */
  private town: City | null = null;
  private callIn = 0;
  private sinceMs: number = AMBIENCE.everyMs;

  constructor(
    private readonly mixer: Mixer,
    private readonly synth: Synth,
    private readonly ear: Ear,
    /** One crackle somewhere on screen. */
    private readonly crackle: (x: number, y: number) => void,
    /** The signature of a town. */
    private readonly call: (city: City) => void,
  ) {
    const { ctx } = synth;
    const filtered = (color: 'white' | 'pink' | 'brown', type: BiquadFilterType, frequency: number, Q = 0.7): BiquadFilterNode => {
      const filter = new BiquadFilterNode(ctx, { type, frequency, Q });
      synth.loop(color).connect(filter);
      return filter;
    };
    const wavering = (source: AudioNode, base: number, ...waves: ReadonlyArray<readonly [hz: number, depth: number]>): GainNode => {
      const node = new GainNode(ctx, { gain: base });
      for (const [hz, depth] of waves) synth.sway(node.gain, hz, depth);
      source.connect(node);
      return node;
    };
    const wind = filtered('brown', 'bandpass', 380, 0.6);
    synth.sway(wind.frequency, 0.07, 170);
    synth.sway(wind.frequency, 0.19, 70);
    const leaves = filtered('white', 'bandpass', 3300, 0.6);
    // Swells every 7.3 and 8.9 seconds; the foam comes with the first of them.
    const deep = wavering(filtered('pink', 'lowpass', 520), 0.55, [1 / 7.3, 0.3], [1 / 8.9, 0.14]);
    const foam = wavering(filtered('pink', 'bandpass', 2300, 0.5), 0.16, [1 / 7.3, 0.12], [1 / 6.1, 0.035]);
    const drops = wavering(filtered('white', 'highpass', 5200), 0.35);
    this.beds = {
      wind: this.bed(wavering(wind, 0.75, [0.11, 0.25], [0.043, 0.16])),
      ocean: this.bed(deep, foam),
      leaves: this.bed(wavering(leaves, 0.6, [0.11, 0.26], [0.27, 0.12])),
      fire: this.bed(wavering(filtered('brown', 'lowpass', 340), 0.8, [3.1, 0.12], [0.6, 0.15])),
      rain: this.bed(wavering(filtered('white', 'bandpass', 2100, 0.5), 0.8, [0.31, 0.1]), drops),
      crowd: this.bed(...TALKERS.map(([hertz, mouth, pace]) => this.talker(hertz, mouth, pace, true))),
      din: this.bed(
        ...SHOUTERS.map(([hertz, mouth, pace]) => this.talker(hertz, mouth, pace, false)),
        wavering(filtered('pink', 'bandpass', 760, 0.7), 0.42, [2.3, 0.16], [0.7, 0.12]),
        // Steel on steel, never in step.
        wavering(filtered('white', 'bandpass', 3700, 5), 0.3, [7.9, 0.2], [5.3, 0.16]),
      ),
    };
  }

  /** `s` is null while no world exists: then only a far wind blows. */
  update(s: Sim | null, paused: boolean, dtMs: number): void {
    const { scene } = this;
    this.sinceMs += dtMs;
    if (this.sinceMs >= AMBIENCE.everyMs) {
      this.sinceMs = 0;
      if (s) {
        survey(s, this.ear, scene);
        mingle(s, this.ear, scene);
      } else {
        scene.ocean = scene.forest = scene.fires = scene.rain = scene.people = scene.fighting = scene.close = 0;
        scene.town = null;
      }
      this.mix(s, paused);
    }
    if (!s || paused) return;
    const seconds = dtMs / 1000;
    this.sing(s, seconds);
    this.toll(seconds);
    this.burn(s, seconds);
  }

  private mix(s: Sim | null, paused: boolean): void {
    const { ocean, forest, fires, rain, people, pitch, close } = this.scene;
    const calm = paused ? AUDIO.paused : 1;
    const winter = s && seasonIndexOf(s.tick) === 3 ? 1.35 : 1;
    this.set('wind', AMBIENCE.wind * (0.26 + 0.6 * (1 - close)) * winter * calm);
    this.set('ocean', AMBIENCE.ocean * Math.sqrt(ocean) * (0.4 + 0.6 * close) * calm, this.scene.oceanX);
    this.set('leaves', AMBIENCE.leaves * forest * close * calm);
    this.set('fire', AMBIENCE.fire * Math.min(1, Math.sqrt(fires / 45)) * (0.35 + 0.65 * close) * calm, this.scene.fireX);
    this.set('rain', AMBIENCE.rain * rain * (0.45 + 0.55 * close), this.scene.rainX);
    // Talk is for those who come close; a paused world holds its breath.
    this.set('crowd', paused ? 0 : AMBIENCE.crowd.gain * Math.min(1, Math.sqrt(people / AMBIENCE.crowd.full)) * close ** 2, this.scene.peopleX);
    this.set('din', paused ? 0 : AMBIENCE.din.gain * Math.min(1, Math.sqrt(this.scene.fighting / AMBIENCE.din.full)) * (0.25 + 0.75 * close), this.scene.fightX);
    if (people > 0) for (const [param, hertz] of this.tuned) param.setTargetAtTime(hertz * pitch, this.synth.ctx.currentTime, AMBIENCE.fade / 2);
  }

  /** One voice in a crowd: no words, only the rise and fall of them. */
  private talker(hertz: number, mouth: number, pace: number, tuned: boolean): AudioNode {
    const { ctx } = this.synth;
    const { synth } = this;
    const throat = new OscillatorNode(ctx, { type: 'sawtooth', frequency: hertz });
    synth.sway(throat.detune, pace * 0.23, 160);
    synth.sway(throat.detune, pace * 0.61, 90);
    const lips = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: mouth, Q: 3.2 });
    synth.sway(lips.frequency, pace * 0.83, mouth * 0.3);
    const syllables = new GainNode(ctx, { gain: 0.42 });
    synth.sway(syllables.gain, pace, 0.34);
    const breath = new GainNode(ctx, { gain: 0.55 });
    synth.sway(breath.gain, pace * 0.093, 0.45);
    throat.connect(lips).connect(syllables).connect(breath);
    throat.start();
    if (tuned) this.tuned.push([throat.frequency, hertz], [lips.frequency, mouth]);
    return breath;
  }

  /** Bells, harp, horn or drums: soon after a town comes into view, and now and then while it stays. */
  private toll(seconds: number): void {
    const { town } = this.scene;
    const { first, every, zoom } = AMBIENCE.town;
    if (!town || this.ear.zoom < zoom) return;
    if (town !== this.town) {
      this.town = town;
      this.callIn = first;
    }
    this.callIn -= seconds;
    if (this.callIn > 0) return;
    this.callIn = this.synth.rng.range(every[0], every[1]);
    this.call(town);
  }

  private set(id: BedId, level: number, x = this.ear.x): void {
    const { gain, pan } = this.beds[id];
    const now = this.synth.ctx.currentTime;
    gain.gain.setTargetAtTime(level, now, AMBIENCE.fade / 3);
    // A wide sound never sits in one ear alone.
    pan.pan.setTargetAtTime(this.ear.panOf(x) * 0.6, now, AMBIENCE.fade / 3);
  }

  private bed(...sources: readonly AudioNode[]): Bed {
    const { ctx } = this.synth;
    const gain = new GainNode(ctx, { gain: 0 });
    const pan = new StereoPannerNode(ctx);
    for (const source of sources) source.connect(gain);
    gain.connect(pan).connect(this.mixer.ambience.dry);
    return { gain, pan };
  }

  /** A bird in the woods calls: a few quick notes, never twice the same. */
  private sing(s: Sim, seconds: number): void {
    const { forest, close } = this.scene;
    const { rate, zoom, gain } = AMBIENCE.birds;
    const { rng, ctx } = this.synth;
    if (this.ear.zoom < zoom || rng.float() > rate[seasonIndexOf(s.tick)] * forest * seconds) return;
    const pan = new StereoPannerNode(ctx, { pan: rng.range(-0.8, 0.8) });
    const out = new GainNode(ctx, { gain: gain * rng.range(0.35, 1) * (0.4 + 0.6 * close) });
    out.connect(pan).connect(this.mixer.ambience.dry);
    pan.connect(new GainNode(ctx, { gain: 0.35 })).connect(this.mixer.ambience.wet);
    const base = rng.range(2300, 4300);
    const bend = rng.pick([1.35, 1.18, 0.8, 0.7]);
    const beat = rng.range(0.07, 0.16);
    let at = ctx.currentTime + 0.02;
    for (let k = rng.int(2, 6); k > 0; k--) {
      const f = base * rng.pick([1, 1, 1.12, 0.89, 1.26]);
      this.synth.tone(out, at, { from: f, to: f * bend, gain: rng.range(0.5, 1), rise: 0.008, fall: beat * 0.75, vibrato: rng.chance(0.3) ? [34, 90] : undefined });
      at += beat * rng.pick([1, 1, 1, 2]);
    }
  }

  private burn(s: Sim, seconds: number): void {
    const { perTile, most } = AMBIENCE.crackle;
    const { fires } = this.scene;
    const { tiles } = s.fire;
    const { rng } = this.synth;
    if (fires === 0 || tiles.length === 0 || rng.float() > Math.min(most, fires * perTile) * seconds) return;
    const i = rng.pick(tiles);
    this.crackle(i % s.world.w, (i / s.world.w) | 0);
  }
}
