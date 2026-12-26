import { CAMERA, CREATOR, MAP_MODE_IDS, SPEEDS, type HotkeyAction, type MapModeId, type VolumeId } from './config';
import { completeCommand, runCommand } from './console/commands';
import type { City } from '../civ/City';
import type { InspectorActionId } from '../inspect/model';
import type { BrushShape } from '../powers/Brush';
import type { PowerCategory } from '../powers/types';
import type { Gallery } from '../render/Gallery';
import { copyText } from './Clipboard';
import type { Creator } from './Creator';
import type { Game } from './Game';
import type { Reader } from './Reader';
import { parseSeed } from './Seed';
import type { Settings } from './Settings';
import { t } from './strings';
import { defaultParams } from './WorldFlow';
import type { LinkKind } from '../inspect/model';

const WORLDLESS = new Set<HotkeyAction['type']>(['togglePerf', 'toggleConsole', 'toggleControls', 'close']);

/** Keys whose effect is heard at once by itself, also while held down. */
const SELF_SOUNDING = new Set<HotkeyAction['type']>(['cycleCity', 'visitNews', 'brushSize', 'brushStrength', 'selectSlot', 'follow']);

/** The panels on the right share one place: whoever opens one closes the others. */
export const NO_PANEL = { settingsOpen: false, mapMenuOpen: false, populationOpen: false, kingdomsOpen: false, chronicleOpen: false } as const;

/** The only way from the interface into the engine. Hotkeys go through the same methods. */
export class Commands {
  /** Slot of the last animal visited from the Population popover. */
  private visited = -1;

  constructor(private readonly g: Game) {}

  /** Everything the World Creator can do. */
  get creator(): Creator {
    return this.g.creator;
  }

  get gallery(): Gallery {
    return this.g.gallery;
  }

  /** Everything the Chronicle can do. */
  get reader(): Reader {
    return this.g.reader;
  }

  toggleControls(): void {
    const { store } = this.g;
    store.patch('shell', { controlsOpen: !store.get().shell.controlsOpen });
  }

  toggleGallery(): void {
    const { store } = this.g;
    store.patch('shell', { galleryOpen: !store.get().shell.galleryOpen });
  }

  /** Choosing a speed also resumes a paused game. */
  setSpeed(index: number): void {
    const { loop } = this.g;
    loop.setSpeed(SPEEDS[index] ?? SPEEDS[0]);
    loop.setPaused(false);
    this.g.publishSoon();
  }

  togglePause(): void {
    this.g.loop.setPaused(!this.g.loop.paused);
    this.g.publishSoon();
  }

  /** Begins a world between two ticks. Returns false if the text is not a seed. */
  beginWorld(seedText: string): boolean {
    const seed = parseSeed(seedText);
    if (!seed) return false;
    this.g.enqueue({ type: 'beginWorld', params: defaultParams(seed), name: '' });
    return true;
  }

  /** Asks first: the current world will be gone. */
  askNewWorld(open: boolean): void {
    this.g.store.patch('shell', { confirmOpen: open });
  }

  newWorld(): void {
    this.g.store.patch('shell', { ...NO_PANEL, confirmOpen: false });
    this.g.enqueue({ type: 'leaveWorld' });
  }

  renameWorld(name: string): void {
    const clean = name.trim().replace(/\s+/g, ' ').slice(0, CREATOR.nameLength);
    if (clean !== '') this.g.enqueue({ type: 'renameWorld', name: clean });
  }

  copySeed(): void {
    const seed = this.g.seed.label;
    void this.copy(seed, t('toast.seedCopied', { seed }));
  }

  copyError(id: number): void {
    const text = this.g.diagnostics.format(id);
    if (text !== null) void this.copy(text, t('toast.errorCopied'));
  }

  setVolume(id: VolumeId, value: number): void {
    this.changeSettings({ volume: { ...this.g.settings.volume, [id]: value } });
  }

  changeSettings(change: Partial<Settings>): void {
    this.g.applySettings({ ...this.g.settings, ...change });
  }

  togglePerf(): void {
    this.changeSettings({ showPerf: !this.g.settings.showPerf });
  }

  toggleSettings(): void {
    const { store } = this.g;
    store.patch('shell', { ...NO_PANEL, settingsOpen: !store.get().shell.settingsOpen });
  }

  toggleMapMenu(): void {
    const { store } = this.g;
    store.patch('shell', { ...NO_PANEL, mapMenuOpen: !store.get().shell.mapMenuOpen });
  }

  togglePopulation(): void {
    const { store } = this.g;
    store.patch('shell', { ...NO_PANEL, populationOpen: !store.get().shell.populationOpen });
    this.g.publishSoon();
  }

  /** The kingdom opened last is still open when the panel comes back. */
  toggleKingdoms(): void {
    const { store } = this.g;
    store.patch('shell', { ...NO_PANEL, kingdomsOpen: !store.get().shell.kingdomsOpen });
    this.g.publishSoon();
  }

  /** Shows one kingdom in the panel, or with 0 all of them. The map of relations follows. */
  openKingdom(id: number): void {
    const { store, stage } = this.g;
    store.patch('shell', { ...NO_PANEL, kingdomsOpen: true, kingdom: id });
    if (id > 0) stage.mapModes.realm = id;
    this.g.publishSoon();
  }

  toggleRelationsMap(): void {
    this.setMapMode(this.g.stage.mapModes.mode === 'relations' ? 'terrain' : 'relations');
  }

  flyToKingdom(id: number): void {
    const seat = this.g.sim?.cities.get(this.g.sim.kingdoms.get(id)?.capital ?? 0);
    if (seat) this.flyTo(seat.x, seat.y);
  }

  visitCity(id: number): void {
    const city = this.g.sim?.cities.get(id);
    if (!city) return;
    this.g.selection.visit(city);
    this.flyTo(city.x, city.y);
  }

  /** Shows the general of an army. */
  visitArmy(id: number): void {
    const army = this.g.sim?.armies.get(id);
    if (army) this.g.selection.meet(army.general);
  }

  /** Shows somebody and flies there. */
  visitPerson(handle: number): void {
    this.g.selection.meet(handle);
  }

  /** Whatever a name leads to: somebody from the records, alive or not, a city, a culture, a faith. */
  openLink(id: number, to: LinkKind = 'person'): void {
    if (to === 'person') this.g.selection.know(id);
    else if (to === 'city') this.visitCity(id);
    else if (to === 'realm') this.openKingdom(id);
    else this.g.selection.study(id, to);
  }

  visitRuler(id: number): void {
    const realm = this.g.sim?.kingdoms.get(id);
    if (realm) this.g.selection.meetRuler(realm);
  }

  /** Flies to one herd or loner of a species after the other. */
  visitSpecies(species: number): void {
    const { sim } = this.g;
    const i = sim?.animals.nextOf(species, this.visited) ?? -1;
    if (!sim || i < 0) return;
    this.visited = i;
    this.flyTo(sim.animals.pool.x[i], sim.animals.pool.y[i]);
  }

  /** Flies to one settlement after the other, beginning with the one in the middle of the screen. */
  cycleCity(step: number): void {
    const { sim, selection, stage, audio } = this.g;
    const list = sim?.cities.list ?? [];
    if (list.length === 0) return audio.ui('deny');
    const at = selection.city ? list.indexOf(selection.city) : -1;
    const away = ({ x, y }: City): number => Math.hypot(x - stage.camera.x, y - stage.camera.y);
    const next = at < 0 ? list.reduce((a, b) => (away(b) < away(a) ? b : a)) : list[(at + step + list.length) % list.length];
    selection.visit(next);
    this.flyTo(next.x, next.y);
  }

  /** Flies to where something has just happened, and with every further press to what happened before. */
  visitNews(): void {
    const place = this.g.toasts.nextPlace();
    if (!place) return this.g.audio.ui('deny');
    this.g.audio.ui('click');
    this.flyTo(place.x, place.y);
  }

  setMapMode(mode: MapModeId): void {
    this.g.stage.mapModes.set(mode);
    this.g.publishSoon();
  }

  cycleMapMode(step: number): void {
    const n = MAP_MODE_IDS.length;
    this.setMapMode(MAP_MODE_IDS[(MAP_MODE_IDS.indexOf(this.g.stage.mapModes.mode) + step + n) % n]);
  }

  home(): void {
    this.g.stage.camera.home();
  }

  /** Glides to a place and close enough to see what happens there. */
  flyTo(x: number, y: number): void {
    const { camera } = this.g.stage;
    camera.flyTo(x, y, Math.max(camera.zoom, CAMERA.revealZoom));
  }

  /** The minimap component lends its canvas to the engine. */
  attachMinimap(canvas: HTMLCanvasElement | null): void {
    this.g.stage.minimap.attach(canvas);
  }

  /** Position on the minimap, 0..1. `fly` glides there and moves closer. */
  minimapTo(u: number, v: number, fly: boolean): void {
    const { sim, stage } = this.g;
    if (!sim) return;
    const x = Math.min(1, Math.max(0, u)) * sim.world.w;
    const y = Math.min(1, Math.max(0, v)) * sim.world.h;
    if (fly) this.flyTo(x, y);
    else stage.camera.moveTo(x, y);
  }

  selectPower(id: string): void {
    this.g.powers.select(id);
  }

  selectCategory(category: PowerCategory): void {
    this.g.powers.selectCategory(category);
  }

  setBrush(change: { size?: number; shape?: BrushShape; strength?: number; climate?: number }): void {
    const { powers } = this.g;
    if (change.size !== undefined) powers.setSize(change.size);
    if (change.shape !== undefined) powers.setShape(change.shape);
    if (change.strength !== undefined) powers.setStrength(change.strength);
    if (change.climate !== undefined) powers.setClimate(change.climate);
  }

  inspectorAction(id: InspectorActionId): void {
    this.g.selection.act(id);
  }

  closeInspector(): void {
    this.g.selection.clear();
  }

  /** F: goes along with the chosen animal, or with the one under the cursor. */
  follow(): void {
    const { sim, selection, powers } = this.g;
    if (!sim) return;
    const { halo } = powers.preview;
    if (selection.slot(sim) < 0 && halo >= 0) selection.choose(sim, halo);
    if (selection.slot(sim) < 0) return this.g.audio.ui('deny');
    selection.toggleFollow();
  }

  toggleConsole(): void {
    const { store } = this.g;
    store.patch('shell', { consoleOpen: !store.get().shell.consoleOpen });
  }

  /** Esc: closes the topmost thing that is open. */
  close(): void {
    const { shell } = this.g.store.get();
    if (this.g.forward.active) this.g.forward.cancel();
    else if (shell.galleryOpen) this.toggleGallery();
    else if (shell.consoleOpen) this.toggleConsole();
    else if (shell.confirmOpen) this.askNewWorld(false);
    else if (shell.controlsOpen) this.toggleControls();
    else if (shell.mapMenuOpen) this.toggleMapMenu();
    else if (shell.populationOpen) this.togglePopulation();
    else if (shell.settingsOpen) this.toggleSettings();
    else if (shell.kingdomsOpen) this.toggleKingdoms();
    else if (shell.chronicleOpen) this.reader.toggle();
    else if (this.g.powers.power.id !== 'inspect') this.selectPower('inspect');
    else if (!this.g.selection.empty) this.closeInspector();
    else this.g.fullscreen.leaveMaximized();
  }

  toggleFullscreen(): void {
    void this.g.fullscreen.toggle();
  }

  runConsole(line: string): void {
    runCommand(this.g, line);
  }

  completeConsole(prefix: string): string {
    return completeCommand(prefix);
  }

  toastAction(id: number): void {
    const action = this.g.toasts.action(id);
    if (action === 'openConsole') this.g.store.patch('shell', { consoleOpen: true });
    else if (action === 'openChronicle') this.reader.show();
    else if (action) this.flyTo(action.x, action.y);
    this.g.toasts.dismiss(id);
  }

  dismissToast(id: number): void {
    this.g.toasts.dismiss(id);
  }

  hoverToasts(hovered: boolean): void {
    this.g.toasts.setHovered(hovered);
  }

  reloadCrashedPanel(): void {
    this.g.store.patch('shell', { crashPanel: false });
  }

  reportPanelError(source: string, error: unknown): void {
    this.g.diagnostics.report(source, error);
  }

  hotkey(action: HotkeyAction): void {
    // Without a world only the tools around it work.
    if (!this.g.sim && !WORLDLESS.has(action.type)) return;
    if (!SELF_SOUNDING.has(action.type)) this.g.audio.ui('click');
    switch (action.type) {
      case 'togglePause':
        return this.togglePause();
      case 'setSpeed':
        return this.setSpeed(action.index);
      case 'togglePerf':
        return this.togglePerf();
      case 'toggleConsole':
        return this.toggleConsole();
      case 'toggleControls':
        return this.toggleControls();
      case 'home':
        return this.home();
      case 'cycleCity':
        return this.cycleCity(action.step);
      case 'visitNews':
        return this.visitNews();
      case 'cycleMapMode':
        return this.cycleMapMode(action.step);
      case 'selectCategory':
        return this.g.powers.stepCategory(action.step);
      case 'selectSlot':
        return this.g.powers.selectSlot(action.slot);
      case 'selectPower':
        return this.selectPower(action.power);
      case 'brushSize':
        return this.g.powers.resize(action.step);
      case 'brushStrength':
        return this.setBrush({ strength: this.g.powers.brush.strength + action.step });
      case 'brushShape':
        return this.setBrush({ shape: this.g.powers.brush.shape === 'circle' ? 'square' : 'circle' });
      case 'follow':
        return this.follow();
      case 'toggleKingdoms':
        return this.toggleKingdoms();
      case 'toggleChronicle':
        return this.reader.toggle();
      case 'close':
        return this.close();
    }
  }

  private async copy(text: string, done: string): Promise<void> {
    const copied = await copyText(text);
    this.g.toasts.push({
      key: done,
      icon: copied ? 'copy' : 'warning',
      tone: copied ? 'success' : 'warning',
      text: () => (copied ? done : t('toast.copyFailed')),
    });
  }
}
