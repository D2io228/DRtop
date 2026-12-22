import { DENSITY, SETTINGS_KEY, type DensityId } from './config';

export interface Settings {
  readonly reduceMotion: boolean;
  readonly pixelPerfect: boolean;
  readonly showPerf: boolean;
  readonly particles: DensityId;
}

function defaults(): Settings {
  return {
    reduceMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
    pixelPerfect: true,
    showPerf: false,
    particles: 'medium',
  };
}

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
  return settings as unknown as Settings;
}

export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Blocked storage: settings last for this session.
  }
}
