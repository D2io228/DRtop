import type { MapModeId, Season } from './config';
import type { Settings } from './Settings';
import type { ToastView } from './Toasts';
import type { ErrorEntry } from './Diagnostics';
import type { ConsoleLine } from './console/ConsoleLog';

/** Everything React is allowed to know. Published ~5 times per second, slice by slice. */
export interface UiSnapshot {
  time: TimeSlice;
  world: WorldSlice;
  view: ViewSlice;
  shell: ShellSlice;
  settings: Settings;
  /** null while the performance overlay is closed: nobody pays for numbers nobody sees. */
  perf: PerfSlice | null;
  toasts: readonly ToastView[];
  consoleLines: readonly ConsoleLine[];
  errors: readonly ErrorEntry[];
}

export interface TimeSlice {
  year: number;
  season: Season;
  /** 0..1, rounded, so the slice does not change on every snapshot. */
  seasonProgress: number;
  paused: boolean;
  speedIndex: number;
  /** Set only while ticks are being dropped. */
  effectiveSpeed: number | null;
}

export interface WorldSlice {
  seed: string;
}

export interface ViewSlice {
  mapMode: MapModeId;
}

export interface ShellSlice {
  settingsOpen: boolean;
  mapMenuOpen: boolean;
  consoleOpen: boolean;
  fullscreen: 'off' | 'native' | 'maximized';
  /** Set by the `crashtest panel` command to prove that UI errors stay isolated. */
  crashPanel: boolean;
}

export interface UnitCost {
  id: string;
  kind: 'system' | 'layer';
  ms: number;
  suspended: boolean;
}

export interface PerfSlice {
  fps: number;
  fpsLow: number;
  frameMs: number;
  simMs: number;
  renderMs: number;
  bakeMs: number;
  /** Terrain chunks baked per second, and kept in memory. */
  chunksBaked: number;
  chunksCached: number;
  ticksPerFrame: number;
  speed: number;
  effectiveSpeed: number;
  units: UnitCost[];
}
