import { FF_SLICE_MS } from './config';
import type { Sim } from './Sim';

export interface ForwardTask {
  sim: Sim;
  ticks: number;
  /** Called while it runs, for the progress line. */
  note: () => string;
  /** `ticks` really done and the real time they took. */
  done: (ticks: number, ms: number, cancelled: boolean) => void;
  /** After every tick; tests of the ecology take their samples here. */
  onTick?: () => void;
}

/** Lets worlds live ahead without drawing them, in slices, so the page keeps answering. */
export class FastForward {
  private task: ForwardTask | null = null;
  private did = 0;
  private spentMs = 0;

  get active(): boolean {
    return this.task !== null;
  }

  get progress(): number {
    return this.task ? this.did / this.task.ticks : 0;
  }

  get note(): string {
    return this.task?.note() ?? '';
  }

  run(task: ForwardTask): void {
    this.cancel();
    this.did = 0;
    this.spentMs = 0;
    // Nobody is watching: no particles, no sounds.
    task.sim.effects.muted = true;
    this.task = task;
  }

  cancel(): void {
    this.finish(true);
  }

  update(): void {
    const { task } = this;
    if (!task) return;
    const start = performance.now();
    let now = start;
    while (this.did < task.ticks && now - start < FF_SLICE_MS) {
      task.sim.step();
      task.onTick?.();
      this.did++;
      now = performance.now();
    }
    this.spentMs += now - start;
    if (this.did >= task.ticks) this.finish(false);
  }

  private finish(cancelled: boolean): void {
    const { task } = this;
    if (!task) return;
    this.task = null;
    task.sim.effects.muted = false;
    task.sim.effects.clear();
    task.done(this.did, this.spentMs, cancelled);
  }
}
