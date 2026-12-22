import { FF_SLICE_MS } from './config';
import type { Sim } from './Sim';

/** Work without drawing: worlds that live ahead, or whole series of them. */
export interface ForwardJob {
  /** 0..1 */
  readonly progress: number;
  /** Line above the progress bar. */
  readonly note: string;
  /** Does a small piece. Returns true when everything is done. */
  step(): boolean;
  /** Milliseconds of work it took. */
  end(ms: number, cancelled: boolean): void;
}

/** One world lives ahead for a number of ticks (`ff`). */
export class YearsJob implements ForwardJob {
  did = 0;

  constructor(
    private readonly sim: Sim,
    private readonly ticks: number,
    private readonly say: () => string,
    private readonly done: (ticks: number, ms: number, cancelled: boolean) => void,
  ) {
    // Rivers still being worked out would come too late for the years ahead.
    sim.land.finish(sim);
    // Nobody is watching: no particles, no sounds.
    sim.effects.muted = true;
  }

  get progress(): number {
    return this.did / this.ticks;
  }

  get note(): string {
    return this.say();
  }

  step(): boolean {
    this.sim.step();
    return ++this.did >= this.ticks;
  }

  end(ms: number, cancelled: boolean): void {
    this.sim.effects.muted = false;
    this.sim.effects.clear();
    this.done(this.did, ms, cancelled);
  }
}

/** Runs one job in slices between frames, so the page keeps answering. */
export class FastForward {
  private job: ForwardJob | null = null;
  private spentMs = 0;

  get active(): boolean {
    return this.job !== null;
  }

  get progress(): number {
    return this.job?.progress ?? 0;
  }

  get note(): string {
    return this.job?.note ?? '';
  }

  run(job: ForwardJob): void {
    this.cancel();
    this.spentMs = 0;
    this.job = job;
  }

  cancel(): void {
    this.finish(true);
  }

  update(): void {
    const { job } = this;
    if (!job) return;
    const start = performance.now();
    let now = start;
    let finished = false;
    while (!finished && now - start < FF_SLICE_MS) {
      finished = job.step();
      now = performance.now();
    }
    this.spentMs += now - start;
    if (finished) this.finish(false);
  }

  private finish(cancelled: boolean): void {
    const { job } = this;
    if (!job) return;
    this.job = null;
    job.end(this.spentMs, cancelled);
  }
}
