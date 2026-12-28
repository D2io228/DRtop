import type { City } from '../civ/City';
import { seasonIndexOf } from '../engine/Calendar';
import { AMBIENCE, AUDIO } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { makeBeds } from './Beds';
import { Calls, type Hour } from './Calls';
import type { Ear } from './Ear';
import type { Mixer } from './Mixer';
import { emptyScene, mingle, type Scene, survey } from './Scene';
import type { Synth } from './Synth';

type Beds = ReturnType<typeof makeBeds>['beds'];

/** How loud every endless sound is for what is in view, 0..1 of its own loudness. */
export function levelsOf(scene: Scene, season: number, { night, dusk }: Hour, out: Record<keyof Beds, number>): void {
  const { ocean, waves, forest, fires, rain, people, fighting, close, gale, flakes, stream, meadow, heat } = scene;
  const { howling, pouring, cricketsBy, cicadasBy, leavesBy, crowd, din } = AMBIENCE;
  const near = 0.35 + 0.65 * close;
  const storm = Math.max(0, (gale - howling.from) / (1 - howling.from));
  // Insects are silent in rain and storm.
  const still = Math.max(0, 1 - rain * 2) * (1 - 0.7 * gale) * (0.15 + 0.85 * close);
  out.wind = (0.26 + 0.6 * (1 - close)) * (0.6 + 1.1 * gale);
  out.howl = Math.min(1, storm ** 1.3 + (season === 3 ? howling.winter * (0.4 + gale) : 0));
  out.ocean = Math.sqrt(ocean) * (0.4 + 0.6 * close) * (0.7 + 0.9 * waves);
  out.brook = stream * close ** 1.5;
  out.leaves = forest * close * leavesBy[season] * (0.6 + 1.1 * gale);
  out.fire = Math.min(1, Math.sqrt(fires / 45)) * near;
  out.rain = rain ** 0.7 * (0.45 + 0.55 * close);
  out.downpour = Math.max(0, (rain - pouring) / (1 - pouring)) * (0.45 + 0.55 * close);
  out.flakes = flakes * near;
  out.crickets = meadow * Math.max(night, dusk * 0.7) * cricketsBy[season] * still;
  out.cicadas = heat * (1 - night) * (1 - dusk) * cicadasBy[season] * still;
  // Talk is for those who come close.
  out.crowd = Math.min(1, Math.sqrt(people / crowd.full)) * close ** 2 * (1 - (1 - crowd.night) * night);
  out.din = Math.min(1, Math.sqrt(fighting / din.full)) * (0.25 + 0.75 * close);
}

const GAINS: Record<keyof Beds, number> = AMBIENCE.beds;
const IDS = Object.keys(GAINS) as Array<keyof Beds>;
/** In a paused world nobody talks or shouts; what is left is quieter. */
const HELD: ReadonlySet<string> = new Set<keyof Beds>(['crowd', 'din']);

/**
 * Wind and waves, rain and snow, insects and the voices of day and night, fire, the talk and the
 * music of towns, the din of battles: mixed from what is on screen, from the season, the hour and the sky.
 */
export class Ambience {
  readonly scene: Scene = emptyScene();
  private readonly beds: Beds;
  private readonly knobs: ReturnType<typeof makeBeds>['knobs'];
  private readonly calls: Calls;
  private readonly levels = Object.fromEntries(IDS.map((id) => [id, 0])) as Record<keyof Beds, number>;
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
    private readonly signature: (city: City) => void,
  ) {
    const { beds, knobs } = makeBeds(synth, mixer);
    this.beds = beds;
    this.knobs = knobs;
    this.calls = new Calls(mixer, synth);
  }

  /** `s` is null while no world exists: then only a far wind blows. */
  update(s: Sim | null, hour: Hour, paused: boolean, dtMs: number): void {
    const { scene } = this;
    const season = s ? seasonIndexOf(s.tick) : 0;
    this.sinceMs += dtMs;
    if (this.sinceMs >= AMBIENCE.everyMs) {
      this.sinceMs = 0;
      if (s) {
        survey(s, this.ear, scene);
        mingle(s, this.ear, scene);
      } else Object.assign(scene, emptyScene());
      this.mix(season, hour, paused);
    }
    if (!s || paused) return;
    const seconds = dtMs / 1000;
    this.calls.update(scene, season, hour, this.ear.zoom, seconds);
    this.toll(seconds);
    this.burn(s, seconds);
  }

  private mix(season: number, hour: Hour, paused: boolean): void {
    const { scene, levels, knobs, synth, ear } = this;
    const now = synth.ctx.currentTime;
    const glide = AMBIENCE.fade / 2;
    levelsOf(scene, season, hour, levels);
    for (const id of IDS) {
      const { gain, pan } = this.beds[id];
      gain.gain.setTargetAtTime(GAINS[id] * levels[id] * (paused ? (HELD.has(id) ? 0 : AUDIO.paused) : 1), now, AMBIENCE.fade / 3);
      // A wide sound never sits in one ear alone.
      pan.pan.setTargetAtTime(ear.panOf(this.placeOf(id)) * 0.6, now, AMBIENCE.fade / 3);
    }
    const [calm, storm] = AMBIENCE.windHz;
    knobs.wind.setTargetAtTime(calm + (storm - calm) * scene.gale, now, glide);
    knobs.leaves.setTargetAtTime(AMBIENCE.leavesHz[season], now, glide);
    if (scene.people > 0) for (const [param, hertz] of knobs.voices) param.setTargetAtTime(hertz * scene.pitch, now, glide);
    // Snow on the ground and in the air swallows what is high.
    const [open, deep] = AMBIENCE.hush;
    const white = Math.min(1, scene.snow * 0.9 + scene.flakes * 0.4) * (0.4 + 0.6 * scene.close);
    this.mixer.air.frequency.setTargetAtTime(open * (deep / open) ** white, now, glide);
  }

  private placeOf(id: keyof Beds): number {
    const { scene } = this;
    switch (id) {
      case 'ocean': return scene.oceanX;
      case 'fire': return scene.fireX;
      case 'rain': return scene.rainX;
      case 'crowd': return scene.peopleX;
      case 'din': return scene.fightX;
      default: return this.ear.x;
    }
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
    this.signature(town);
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
