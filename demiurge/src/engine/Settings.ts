import { DEFAULT_VOLUME, DENSITY, SETTINGS_KEY, VOLUMES, type DensityId, type VolumeId } from './config';

export interface Settings {
  readonly reduceMotion: boolean;
  readonly pixelPerfect: boolean;
  readonly showPerf: boolean;
  readonly particles: DensityId;
  readonly muted: boolean;
  /** Each 0..1. */
  readonly volume: Readonly<Record<VolumeId, number>>;
}

function defaults(): Settings {
  return {
    reduceMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
    pixelPerfect: true,
    showPerf: false,
    particles: 'medium',
    muted: false,
    volume: DEFAULT_VOLUME,
  };
}

const share = (value: unknown, otherwise: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : otherwise;

/** localStorage may be blocked in a sandboxed iframe; the game then simply forgets settings. */
export function loadSettings(): Settings {
  const settings: Record<string, unknown> = { ...defaults() };
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? 'null');
    if (typeof stored === 'object' && stored !== null) {
      for (const [key, value] of Object.entries(stored)) {
        if (key in settings && typeof value === typeof settings[key]) settings[key] = value;
      }
    }
  } catch {
    // Blocked or corrupted storage: keep the defaults.
  }
  if (!Object.keys(DENSITY).includes(String(settings.particles))) settings.particles = defaults().particles;
  const stored = settings.volume as Partial<Record<VolumeId, unknown>> | null;
  settings.volume = Object.fromEntries(VOLUMES.map((id) => [id, share(stored?.[id], DEFAULT_VOLUME[id])]));
  return settings as unknown as Settings;
}

export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Blocked storage: settings last for this session.
  }
}
