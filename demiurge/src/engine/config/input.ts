/**
 * Hotkeys are matched by KeyboardEvent.code (the physical key), so they work on
 * every keyboard layout. `whileTyping` keys also work inside text inputs.
 */
export type HotkeyAction =
  | { type: 'togglePause' }
  | { type: 'setSpeed'; index: number }
  | { type: 'togglePerf' }
  | { type: 'toggleConsole' }
  | { type: 'close' };

export interface Hotkey {
  code: string;
  /** Text on the keycap in tooltips. */
  cap: string;
  action: HotkeyAction;
  whileTyping?: boolean;
}

export const HOTKEYS = {
  pause: { code: 'Space', cap: 'Space', action: { type: 'togglePause' } },
  speed1: { code: 'Digit1', cap: '1', action: { type: 'setSpeed', index: 0 } },
  speed2: { code: 'Digit2', cap: '2', action: { type: 'setSpeed', index: 1 } },
  speed3: { code: 'Digit3', cap: '3', action: { type: 'setSpeed', index: 2 } },
  speed4: { code: 'Digit4', cap: '4', action: { type: 'setSpeed', index: 3 } },
  speed5: { code: 'Digit5', cap: '5', action: { type: 'setSpeed', index: 4 } },
  perf: { code: 'F3', cap: 'F3', action: { type: 'togglePerf' }, whileTyping: true },
  console: { code: 'Backquote', cap: '~', action: { type: 'toggleConsole' }, whileTyping: true },
  close: { code: 'Escape', cap: 'Esc', action: { type: 'close' }, whileTyping: true },
} as const satisfies Record<string, Hotkey>;

export const SPEED_HOTKEYS = [
  HOTKEYS.speed1,
  HOTKEYS.speed2,
  HOTKEYS.speed3,
  HOTKEYS.speed4,
  HOTKEYS.speed5,
] as const;

/** Wheel deltas arrive in pixels, lines or pages; all are converted to pixels. */
export const WHEEL_LINE_PX = 32;
export const WHEEL_PAGE_PX = 800;
