export const TOAST_MAX = 4;
/** On screens this narrow a panel is a sheet that leaves this share of the height free, the Chronicle a little less; pixels taken by the bar above, and by one message of three lines. */
export const TOAST_SHEET = { width: 800, free: 0.54, story: 0.42, bar: 100, each: 125 } as const;
/** In a window lower than this so many messages with their reasons fit above the minimap. */
export const TOAST_LOW = { height: 800, room: 3 } as const;
/** From this speed on years rush by, and only so many messages share the screen. */
export const TOAST_RUSH = { speed: 10, room: 2 } as const;
export const TOAST_LIFE_MS = 6000;
/** Nothing is pushed off the screen before it could be read, unless something worse has happened. */
export const TOAST_LEAST_MS = 2600;
/** What has not found room by then is old news. */
export const TOAST_WAIT_MS = 14_000;
/** Light messages of one kind come back after this time at the earliest, and tell then what has happened meanwhile; time between any two light ones, and how many share the screen. */
export const TOAST_REST_MS = 30_000;
export const TOAST_PACE_MS = 12_000;
export const TOAST_LIGHT = 1;
/** Places that the key for news remembers. */
export const TOAST_PLACES = 10;
/** Length of the slide-out before a toast is removed. */
export const TOAST_EXIT_MS = 200;

export const TOOLTIP_DELAY_MS = 350;
export const TOOLTIP_GAP_PX = 8;
export const PANEL_MS = 200;
/** Counters run to a new value in this time. */
export const COUNTER_MS = 400;

export const CONSOLE_MAX_LINES = 400;
export const CONSOLE_MAX_HISTORY = 50;

export const SETTINGS_KEY = 'demiurge.settings.v1';

/** Keeps the backing store bounded on 4K displays with a high pixel ratio. */
export const MAX_CANVAS_PIXELS = 16_600_000;
