import { CREATOR, MINI_PREVIEW_SIZE, PRESET_IDS, PREVIEW_SIZE, SLIDERS, type PresetId, type SliderId } from './config';
import { paintWorld, WorldPreview } from '../render/WorldPreview';
import type { WorldParams } from '../world/World';
import { nameFor, WorldGen, worldStats } from '../world/WorldGen';
import { freshSeed, parseSeed, type Seed } from './Seed';
import type { CreatorSlice } from './snapshot';
import { defaultParams } from './WorldFlow';

/** The draft of the next world: what the player chose, and a small live picture of it. */
export class Creator {
  readonly preview = new WorldPreview();
  private params: WorldParams;
  private seedText: string;
  private name = '';
  /** Until the player types a name, it follows the seed. */
  private named = false;
  private stats: CreatorSlice['stats'] = null;
  private waitMs = 0;
  private stale = true;
  private job: WorldGen | null = null;
  private readonly minis = new Map<PresetId, HTMLCanvasElement>();
  private miniQueue: PresetId[] = [...PRESET_IDS];
  private miniJob: { preset: PresetId; work: WorldGen } | null = null;

  constructor(
    seed: Seed,
    private readonly publish: (slice: CreatorSlice) => void,
    private readonly generate: (params: WorldParams, name: string) => void,
  ) {
    this.params = defaultParams(seed);
    this.seedText = seed.label;
    this.name = nameFor(seed.value);
  }

  slice(): CreatorSlice {
    const { params, seedText, name, stats } = this;
    const { size, preset, seaLevel, temperature, moisture, mountains, rivers } = params;
    const sliders = { seaLevel, temperature, moisture, mountains, rivers };
    return { seed: seedText, seedValid: parseSeed(seedText) !== null, name, size, preset, sliders, stats };
  }

  /** The seed the draft uses right now. */
  get seed(): Seed {
    return this.params.seed;
  }

  setSeed(text: string): void {
    this.seedText = text;
    const seed = parseSeed(text);
    if (seed && seed.value !== this.params.seed.value) {
      this.miniQueue = [...PRESET_IDS];
      this.miniJob = null;
      if (!this.named) this.name = nameFor(seed.value);
      this.change({ seed });
    } else {
      if (seed) this.params = { ...this.params, seed };
      this.publish(this.slice());
    }
  }

  roll(): void {
    this.setSeed(freshSeed().label);
    // One deliberate press deserves an instant answer.
    this.waitMs = 0;
  }

  /** An empty name goes back to the one the seed gives. */
  setName(name: string): void {
    this.name = name.slice(0, CREATOR.nameLength);
    this.named = this.name.trim() !== '';
    this.publish(this.slice());
  }

  settleName(): void {
    if (this.named) return;
    this.name = nameFor(this.params.seed.value);
    this.publish(this.slice());
  }

  setSize(size: number): void {
    // Noise coordinates are normalized: the size changes nothing in the picture.
    this.params = { ...this.params, size };
    this.publish(this.slice());
  }

  setPreset(preset: PresetId): void {
    this.change({ preset });
    this.waitMs = 0;
  }

  setSlider(id: SliderId, value: number): void {
    this.change({ [id]: value });
  }

  resetSlider(id: SliderId): void {
    this.change({ [id]: SLIDERS[id].initial });
  }

  begin(kind: WorldParams['kind']): void {
    this.generate({ ...this.params, kind }, this.name.trim());
  }

  attachMini(preset: PresetId, canvas: HTMLCanvasElement | null): void {
    if (!canvas) this.minis.delete(preset);
    else {
      this.minis.set(preset, canvas);
      if (!this.miniQueue.includes(preset)) this.miniQueue.push(preset);
    }
  }

  /** One slice of preview work per frame: the big picture first, then the preset cards. */
  update(dtMs: number): void {
    if (this.stale) {
      this.waitMs -= dtMs;
      if (this.waitMs > 0) return;
      this.stale = false;
      this.job = new WorldGen({ ...this.params, kind: 'generated', size: PREVIEW_SIZE }, true);
    }
    if (this.job) {
      if (!this.job.advance(CREATOR.sliceMs) || !this.job.kit) return;
      const { world } = this.job.kit;
      this.job = null;
      this.preview.show(world);
      const { land, mountains, rivers, lakes } = worldStats(world);
      this.stats = { land, mountains, rivers, lakes };
      this.publish(this.slice());
      return;
    }
    this.updateMinis();
  }

  private updateMinis(): void {
    if (!this.miniJob) {
      const preset = this.miniQueue.shift();
      if (!preset) return;
      const params = { ...defaultParams(this.params.seed), preset, size: MINI_PREVIEW_SIZE };
      this.miniJob = { preset, work: new WorldGen(params, true) };
    }
    const { preset, work } = this.miniJob;
    if (!work.advance(CREATOR.sliceMs) || !work.kit) return;
    const canvas = this.minis.get(preset);
    if (canvas) paintWorld(work.kit.world, canvas);
    this.miniJob = null;
  }

  private change(patch: Partial<WorldParams>): void {
    this.params = { ...this.params, ...patch };
    this.stale = true;
    this.job = null;
    this.waitMs = CREATOR.debounceMs;
    this.publish(this.slice());
  }
}
