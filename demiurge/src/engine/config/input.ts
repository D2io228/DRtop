/**
 * Hotkeys are matched by KeyboardEvent.code (the physical key), so they work on
 * every keyboard layout. `whileTyping` keys also work inside text inputs.
 */
export type HotkeyAction =
  | { type: 'togglePause' }
  | { type: 'setSpeed'; index: number }
  | { type: 'togglePerf' }
  | { type: 'toggleConsole' }
  | { type: 'toggleControls' }
  | { type: 'home' }
  | { type: 'cycleCity'; step: 1 | -1 }
  | { type: 'visitNews' }
  | { type: 'cycleMapMode'; step: 1 | -1 }
  | { type: 'toggleSection' }
  | { type: 'openAges' }
  | { type: 'selectCategory'; step: 1 | -1 }
  | { type: 'selectSlot'; slot: number }
  | { type: 'selectPower'; power: string }
  | { type: 'brushSize'; step: 1 | -1 }
  | { type: 'brushStrength'; step: 1 | -1 }
  | { type: 'brushShape' }
  | { type: 'follow' }
  | { type: 'toggleKingdoms' }
  | { type: 'toggleChronicle' }
  | { type: 'close' };

export interface Hotkey {
  code: string;
  /** Must be held (true) or not (absent). */
  shift?: boolean;
  /** Text on the keycap in tooltips. */
  cap: string;
  action: HotkeyAction;
  whileTyping?: boolean;
  /** Goes on while the key is held. */
  repeats?: boolean;
}

export const HOTKEYS = {
  pause: { code: 'Space', cap: 'Space', action: { type: 'togglePause' } },
  speed1: { code: 'Digit1', cap: '1', action: { type: 'setSpeed', index: 0 } },
  speed2: { code: 'Digit2', cap: '2', action: { type: 'setSpeed', index: 1 } },
  speed3: { code: 'Digit3', cap: '3', action: { type: 'setSpeed', index: 2 } },
  speed4: { code: 'Digit4', cap: '4', action: { type: 'setSpeed', index: 3 } },
  speed5: { code: 'Digit5', cap: '5', action: { type: 'setSpeed', index: 4 } },
  home: { code: 'Home', cap: 'Home', action: { type: 'home' } },
  cityBack: { code: 'Comma', cap: ',', action: { type: 'cycleCity', step: -1 } },
  cityNext: { code: 'Period', cap: '.', action: { type: 'cycleCity', step: 1 } },
  news: { code: 'KeyO', cap: 'O', action: { type: 'visitNews' } },
  mapNext: { code: 'KeyM', cap: 'M', action: { type: 'cycleMapMode', step: 1 } },
  mapBack: { code: 'KeyM', shift: true, cap: 'Shift M', action: { type: 'cycleMapMode', step: -1 } },
  section: { code: 'KeyX', shift: true, cap: 'Shift X', action: { type: 'toggleSection' } },
  ages: { code: 'KeyT', shift: true, cap: 'Shift T', action: { type: 'openAges' } },
  categoryBack: { code: 'KeyQ', cap: 'Q', action: { type: 'selectCategory', step: -1 } },
  categoryNext: { code: 'KeyE', cap: 'E', action: { type: 'selectCategory', step: 1 } },
  smaller: { code: 'BracketLeft', cap: '[', action: { type: 'brushSize', step: -1 }, repeats: true },
  larger: { code: 'BracketRight', cap: ']', action: { type: 'brushSize', step: 1 }, repeats: true },
  weaker: { code: 'BracketLeft', shift: true, cap: 'Shift [', action: { type: 'brushStrength', step: -1 } },
  stronger: { code: 'BracketRight', shift: true, cap: 'Shift ]', action: { type: 'brushStrength', step: 1 } },
  shape: { code: 'Backslash', cap: '\\', action: { type: 'brushShape' } },
  inspect: { code: 'KeyI', cap: 'I', action: { type: 'selectPower', power: 'inspect' } },
  hand: { code: 'KeyG', cap: 'G', action: { type: 'selectPower', power: 'hand' } },
  eraser: { code: 'Delete', cap: 'Del', action: { type: 'selectPower', power: 'eraser' } },
  eraserToo: { code: 'Backspace', cap: 'Backspace', action: { type: 'selectPower', power: 'eraser' } },
  follow: { code: 'KeyF', cap: 'F', action: { type: 'follow' } },
  kingdoms: { code: 'KeyL', cap: 'L', action: { type: 'toggleKingdoms' } },
  chronicle: { code: 'KeyP', cap: 'P', action: { type: 'toggleChronicle' } },
  perf: { code: 'F3', cap: 'F3', action: { type: 'togglePerf' }, whileTyping: true },
  console: { code: 'Backquote', cap: '~', action: { type: 'toggleConsole' }, whileTyping: true },
  controls: { code: 'Slash', shift: true, cap: '?', action: { type: 'toggleControls' } },
  close: { code: 'Escape', cap: 'Esc', action: { type: 'close' }, whileTyping: true },
} as const satisfies Record<string, Hotkey>;

/** The n-th key selects the n-th power of the open category. */
export const POWER_SLOTS = ['Z', 'X', 'C', 'V', 'B', 'N', 'R', 'T', 'Y', 'U', 'H', 'J', 'K'] as const;

/** Every key the game listens to. */
export const ALL_HOTKEYS: readonly Hotkey[] = [
  ...Object.values(HOTKEYS),
  ...POWER_SLOTS.map((cap, slot): Hotkey => ({ code: `Key${cap}`, cap, action: { type: 'selectSlot', slot } })),
];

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

/** The controls overlay. `caps` are keys; `words` name what the mouse or a finger does. */
export const CONTROL_GROUPS = [
  {
    id: 'view',
    rows: [
      { id: 'pan', caps: ['W', 'A', 'S', 'D', '← ↑ ↓ →'] },
      { id: 'drag', words: ['rightDrag'] },
      { id: 'zoom', words: ['wheel'], caps: ['+', '−'] },
      { id: 'home', caps: [HOTKEYS.home.cap] },
      { id: 'cities', caps: [HOTKEYS.cityBack.cap, HOTKEYS.cityNext.cap] },
      { id: 'news', caps: [HOTKEYS.news.cap] },
      { id: 'kingdoms', caps: [HOTKEYS.kingdoms.cap] },
      { id: 'chronicle', caps: [HOTKEYS.chronicle.cap] },
      { id: 'maps', caps: [HOTKEYS.mapNext.cap, HOTKEYS.mapBack.cap] },
      { id: 'section', caps: [HOTKEYS.section.cap] },
    ],
  },
  {
    id: 'time',
    rows: [
      { id: 'pause', caps: [HOTKEYS.pause.cap] },
      { id: 'speed', caps: SPEED_HOTKEYS.map(({ cap }) => cap) },
      { id: 'ages', caps: [HOTKEYS.ages.cap] },
    ],
  },
  {
    id: 'look',
    rows: [
      { id: 'select', words: ['click'] },
      { id: 'inspect', caps: [HOTKEYS.inspect.cap] },
      { id: 'follow', caps: [HOTKEYS.follow.cap] },
      { id: 'close', caps: [HOTKEYS.close.cap] },
    ],
  },
  {
    id: 'powers',
    rows: [
      { id: 'category', caps: [HOTKEYS.categoryBack.cap, HOTKEYS.categoryNext.cap] },
      { id: 'slots', caps: POWER_SLOTS },
      { id: 'use', words: ['drag'] },
      { id: 'size', caps: [HOTKEYS.smaller.cap, HOTKEYS.larger.cap] },
      { id: 'strength', caps: [HOTKEYS.weaker.cap, HOTKEYS.stronger.cap] },
      { id: 'shape', caps: [HOTKEYS.shape.cap] },
      { id: 'hand', caps: [HOTKEYS.hand.cap] },
      { id: 'eraser', caps: [HOTKEYS.eraser.cap, HOTKEYS.eraserToo.cap] },
    ],
  },
  {
    id: 'touch',
    rows: [
      { id: 'tap', words: ['tap'] },
      { id: 'pinch', words: ['twoFingers'] },
      { id: 'press', words: ['longPress'] },
    ],
  },
  {
    id: 'tools',
    rows: [
      { id: 'controls', caps: [HOTKEYS.controls.cap] },
      { id: 'perf', caps: [HOTKEYS.perf.cap] },
      { id: 'console', caps: [HOTKEYS.console.cap] },
    ],
  },
] as const satisfies ReadonlyArray<{
  id: string;
  rows: ReadonlyArray<{ id: string; caps?: readonly string[]; words?: readonly string[] }>;
}>;
