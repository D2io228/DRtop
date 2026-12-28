import type { Commands } from './Commands';
import type { HotkeyAction } from './config';
import type { Game } from './Game';

const WORLDLESS = new Set<HotkeyAction['type']>(['togglePerf', 'toggleConsole', 'toggleControls', 'close']);

/** Keys whose effect is heard at once by itself, also while held down. */
const SELF_SOUNDING = new Set<HotkeyAction['type']>(['cycleCity', 'visitNews', 'brushSize', 'brushStrength', 'selectSlot', 'follow']);

/** What a key does. It goes the same way as a click. */
export function runHotkey(cmd: Commands, g: Game, action: HotkeyAction): void {
  // Without a world only the tools around it work.
  if (!g.sim && !WORLDLESS.has(action.type)) return;
  if (!SELF_SOUNDING.has(action.type)) g.audio.ui('click');
  switch (action.type) {
    case 'togglePause':
      return cmd.togglePause();
    case 'setSpeed':
      return cmd.setSpeed(action.index);
    case 'togglePerf':
      return cmd.togglePerf();
    case 'toggleConsole':
      return cmd.toggleConsole();
    case 'toggleControls':
      return cmd.toggleControls();
    case 'home':
      return cmd.home();
    case 'cycleCity':
      return cmd.cycleCity(action.step);
    case 'visitNews':
      return cmd.visitNews();
    case 'cycleMapMode':
      return cmd.cycleMapMode(action.step);
    case 'toggleSection':
      return cmd.toggleSection();
    case 'openAges':
      return cmd.ages.toggle();
    case 'selectCategory':
      return g.powers.stepCategory(action.step);
    case 'selectSlot':
      return g.powers.selectSlot(action.slot);
    case 'selectPower':
      return cmd.selectPower(action.power);
    case 'brushSize':
      return g.powers.resize(action.step);
    case 'brushStrength':
      return cmd.setBrush({ strength: g.powers.brush.strength + action.step });
    case 'brushShape':
      return cmd.setBrush({ shape: g.powers.brush.shape === 'circle' ? 'square' : 'circle' });
    case 'follow':
      return cmd.follow();
    case 'toggleKingdoms':
      return cmd.toggleKingdoms();
    case 'toggleChronicle':
      return cmd.reader.toggle();
    case 'close':
      return cmd.close();
  }
}
