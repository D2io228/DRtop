import { FAULT_LIMIT, PERF_SMOOTHING } from './config';

export type FaultKind = 'system' | 'layer';
export type FaultReporter = (fault: Fault, error: unknown) => void;

/** Health record of one isolated unit (a simulation system or a render layer). */
export class Fault {
  suspended = false;
  failuresInRow = 0;
  /** Running average of the cost of one run. */
  averageMs = 0;

  constructor(
    readonly id: string,
    readonly kind: FaultKind,
  ) {}

  succeed(ms: number): void {
    this.failuresInRow = 0;
    this.averageMs += (ms - this.averageMs) * PERF_SMOOTHING;
  }

  fail(): void {
    this.failuresInRow++;
    if (this.failuresInRow >= FAULT_LIMIT) this.suspended = true;
  }

  suspend(): void {
    this.suspended = true;
  }

  reset(): void {
    this.suspended = false;
    this.failuresInRow = 0;
  }
}
