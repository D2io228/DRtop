import { seasonIndexOf } from '../engine/Calendar';
import { AMBIENCE, AUDIO, WATER } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { isTall } from '../sim/Trees';
import type { Ear } from './Ear';
import type { Mixer } from './Mixer';
import type { Synth } from './Synth';

const BEDS = ['wind', 'ocean', 'leaves', 'fire', 'rain'] as const;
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
  /** 0 = the whole world from far above, 1 = close to the ground. */
  close: number;
}

/** Looks at evenly spread points of the view, and at what burns in it. */
export function survey(s: Sim, ear: Ear, out: Scene): void {
  const { world, fire, rain } = s;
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
}

/** Is there a grown tree on this tile or right beside it? Between two trunks one is still in the woods. */
function woods({ world }: Sim, i: number): boolean {
  return isTall(world, i) || isTall(world, i + 1) || isTall(world, i + world.w) || isTall(world, i + world.w + 1);
}

/** Wind, waves, leaves and birds, fire and rain: mixed from what is on screen. */
export class Ambience {
  private readonly beds: Record<BedId, Bed>;
  private readonly scene: Scene = { ocean: 0, oceanX: 0, forest: 0, fires: 0, fireX: 0, rain: 0, rainX: 0, close: 0 };
  private sinceMs: number = AMBIENCE.everyMs;

  constructor(
    private readonly mixer: Mixer,
    private readonly synth: Synth,
    private readonly ear: Ear,
    /** One crackle somewhere on screen. */
    private readonly crackle: (x: number, y: number) => void,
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
    };
  }

  /** `s` is null while no world exists: then only a far wind blows. */
  update(s: Sim | null, paused: boolean, dtMs: number): void {
    const { scene } = this;
    this.sinceMs += dtMs;
    if (this.sinceMs >= AMBIENCE.everyMs) {
      this.sinceMs = 0;
      if (s) survey(s, this.ear, scene);
      else scene.ocean = scene.forest = scene.fires = scene.rain = scene.close = 0;
      this.mix(s, paused);
    }
    if (!s || paused) return;
    const seconds = dtMs / 1000;
    this.sing(s, seconds);
    this.burn(s, seconds);
  }

  private mix(s: Sim | null, paused: boolean): void {
    const { ocean, forest, fires, rain, close } = this.scene;
    const calm = paused ? AUDIO.paused : 1;
    const winter = s && seasonIndexOf(s.tick) === 3 ? 1.35 : 1;
    this.set('wind', AMBIENCE.wind * (0.26 + 0.6 * (1 - close)) * winter * calm);
    this.set('ocean', AMBIENCE.ocean * Math.sqrt(ocean) * (0.4 + 0.6 * close) * calm, this.scene.oceanX);
    this.set('leaves', AMBIENCE.leaves * forest * close * calm);
    this.set('fire', AMBIENCE.fire * Math.min(1, Math.sqrt(fires / 45)) * (0.35 + 0.65 * close) * calm, this.scene.fireX);
    this.set('rain', AMBIENCE.rain * rain * (0.45 + 0.55 * close), this.scene.rainX);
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
