import { Fault, type FaultReporter } from './Fault';
import type { Sim } from './Sim';

/** Tile rectangle, max edges exclusive. */
export interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** One part of the simulation. `init` runs every time a world begins. */
export interface System {
  readonly id: string;
  /** Runs every N ticks. */
  readonly every: number;
  init(s: Sim): void;
  tick(s: Sim): void;
  /** Terrain inside the rectangle was changed by a power. */
  onRegionEdited?(r: Rect): void;
}

interface Entry {
  readonly system: System;
  readonly fault: Fault;
  /** Spreads slow systems over different ticks so they never pile up on one. */
  readonly offset: number;
}

/**
 * Runs systems in registration order, each inside its own fault boundary: a system that keeps
 * throwing is suspended and reported while the rest of the game goes on.
 */
export class Scheduler {
  private readonly entries: Entry[] = [];

  constructor(
    private readonly report: FaultReporter,
    private readonly now: () => number = () => performance.now(),
  ) {}

  add(system: System): void {
    if (this.entries.some((entry) => entry.system.id === system.id)) {
      throw new Error(`Duplicate system id: ${system.id}`);
    }
    this.entries.push({
      system,
      fault: new Fault(system.id, 'system'),
      offset: this.entries.length % system.every,
    });
  }

  /** Clears old faults, so a new world starts with every system running. */
  init(s: Sim): void {
    for (const entry of this.entries) {
      entry.fault.reset();
      try {
        entry.system.init(s);
      } catch (error) {
        entry.fault.suspend();
        this.report(entry.fault, error);
      }
    }
  }

  tick(s: Sim): void {
    const entries = this.entries;
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      if (entry.fault.suspended || (s.tick + entry.offset) % entry.system.every !== 0) continue;
      const start = this.now();
      try {
        entry.system.tick(s);
        entry.fault.succeed(this.now() - start);
      } catch (error) {
        entry.fault.fail();
        this.report(entry.fault, error);
      }
    }
  }

  regionEdited(r: Rect): void {
    for (const entry of this.entries) {
      if (entry.fault.suspended || !entry.system.onRegionEdited) continue;
      try {
        entry.system.onRegionEdited(r);
      } catch (error) {
        entry.fault.fail();
        this.report(entry.fault, error);
      }
    }
  }

  /** Puts a suspended system back to work. */
  resume(id: string): void {
    for (const entry of this.entries) if (entry.system.id === id) entry.fault.reset();
  }

  faults(): Fault[] {
    return this.entries.map((entry) => entry.fault);
  }
}
