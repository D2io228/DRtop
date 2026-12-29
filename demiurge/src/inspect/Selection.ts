import { ARMY_BANNER, BOAT_LOOK, BUILDING, CAMERA, isPerson, TRADE_MAP, UNDEAD } from '../engine/config';
import type { Game } from '../engine/Game';
import { NO_PANEL } from '../engine/Commands';
import type { Sim } from '../engine/Sim';
import { dragonAt, isAlive, MOOD, type Dragon } from '../dragon/Dragon';
import { creatureAt, meansThing, thingAt } from '../powers/Hand';
import { rulerOf } from '../realm/Rulers';
import type { City } from '../civ/City';
import type { Culture } from '../culture/Culture';
import type { House } from '../realm/Houses';
import type { Kingdom } from '../civ/Kingdoms';
import { STAND, type Building } from '../world/Building';
import { describeBoat } from './boat';
import { describeBuilding } from './building';
import { describeCity } from './city';
import { slotOf } from '../folk/Person';
import { NONE } from '../sim/Creatures';
import { VOICE } from '../sim/Kinds';
import { describeCreature } from './creature';
import { describeCulture } from './culture';
import { describeFaith } from './faith';
import { describePlague, describeRisen } from './plague';
import { describeHouse } from './house';
import { describeLine } from './line';
import type { Line } from '../family/Families';
import { describeDragon } from './dragon';
import { describePerson } from './person';
import { describeRoute } from './route';
import { middleOf } from '../render/TradeLines';
import type { TradeRoute } from '../trade/Route';
import { describeSoul } from './soul';
import { describeThing } from './thing';
import type { InspectorActionId, InspectorModel } from './model';
import { describeTile } from './tile';
import type { Faith } from '../faith/Faith';
import type { Plague } from '../plague/Plague';
import type { Subject } from '../chronicle/Subjects';

/** Buildings that open the view of their settlement. */
const HEARTS: readonly number[] = [BUILDING.hearth, BUILDING.hall];

/** What the player is looking at: one tile, building, settlement or creature, or nothing. */
export class Selection {
  tile = -1;
  /** Handle: when the animal is gone, so is the selection. */
  private creature: number = NONE;
  /** Number of a record: somebody who is dead, or the one the chosen body belongs to. */
  private person = 0;
  building: Building | null = null;
  city: City | null = null;
  dragon: Dragon | null = null;
  /** Handle of a boat; 0 = none. */
  private vessel = 0;
  /** Handle of a loose body. */
  private stray: number = NONE;
  culture: Culture | null = null;
  house: House | null = null;
  line: Line | null = null;
  faith: Faith | null = null;
  plague: Plague | null = null;
  route: TradeRoute | null = null;
  private readonly spot = { x: 0, y: 0 };

  constructor(private readonly g: Game) {}

  get empty(): boolean {
    return this.tile < 0 && this.creature === NONE && this.person === 0 && this.building === null && this.city === null && this.line === null && this.dragon === null && this.vessel === 0 && this.stray === NONE && this.culture === null && this.house === null && this.faith === null && this.plague === null && this.route === null;
  }

  /** Slot of the chosen animal, or -1. */
  slot(s: Sim): number {
    return this.creature === NONE ? -1 : s.animals.pool.resolve(this.creature);
  }

  /** Slot of the chosen boat, or -1. */
  boat(s: Sim): number {
    return s.boats.fleet.resolve(this.vessel);
  }

  /** Slot of the chosen loose body, or -1. */
  thing(s: Sim): number {
    return s.things.pool.resolve(this.stray);
  }

  /** Is it something the camera can walk along with? */
  private get moves(): boolean {
    return this.creature !== NONE || this.dragon !== null || this.vessel !== 0 || this.stray !== NONE;
  }

  clear(): void {
    if (this.empty) return;
    if (this.moves) this.g.stage.camera.stopFollow();
    this.tile = -1;
    this.creature = NONE;
    this.person = 0;
    this.building = null;
    this.city = null;
    this.dragon = null;
    this.vessel = 0;
    this.stray = NONE;
    this.culture = this.house = this.line = this.faith = this.plague = this.route = null;
    this.g.publishSoon();
  }

  /** The creature at a place, or else the building, or else the ground there. */
  pick(s: Sim, x: number, y: number, zoom: number): void {
    // A dragon hides everybody below it.
    const dragon = s.dragons.list.length > 0 ? dragonAt(s.dragons.list, x, y, zoom) : null;
    if (dragon) return this.behold(s, dragon);
    // On the deck, or else whoever stands or swims there, or else a boat nearby.
    const deck = s.boats.at(x, y, 0);
    if (deck >= 0) return this.board(s, deck);
    const slot = creatureAt(s, x, y, zoom);
    const thing = thingAt(s, x, y, zoom);
    if (meansThing(s, x, y, thing, slot)) return this.regard(s, thing);
    if (slot >= 0) return this.choose(s, slot);
    const boat = s.boats.at(x, y, BOAT_LOOK.reachPx / zoom);
    if (boat >= 0) return this.board(s, boat);
    const general = this.bannerAt(s, x, y, zoom);
    if (general >= 0) return this.choose(s, general);
    const line = this.g.stage.mapModes.mode === 'trade' ? this.g.stage.tradeMap.lines.at(x, y, TRADE_MAP.click / zoom) : null;
    if (line) return this.study(line.id, 'route');
    const tile = s.world.at(x, y);
    this.clear();
    if (tile < 0) return;
    // On the maps of kingdoms the land speaks for its owner.
    const { mode } = this.g.stage.mapModes;
    const realm = mode === 'political' || mode === 'relations' ? s.kingdoms.get(s.cities.get(s.world.owner[tile])?.realm ?? 0) : null;
    if (realm?.proclaimed) return this.g.cmd.openKingdom(realm.id);
    const owner = mode === 'cultures' || mode === 'faiths' ? s.cities.get(s.world.owner[tile]) : null;
    if (owner && mode === 'cultures') return this.study(owner.culture, 'culture');
    if (owner && owner.faith !== 0) return this.study(owner.faith, 'faith');
    // Roofs stand higher than the plot.
    this.building = s.buildings.at(s.world, tile) ?? s.buildings.at(s.world, s.world.at(x, y + 0.8));
    if (!this.building) this.tile = tile;
    // Fire and hall stand for the whole settlement.
    else if (HEARTS.includes(this.building.type) && this.building.stand === STAND.whole) this.city = s.cities.get(this.building.city);
    this.shown();
  }

  /** The general whose banner is at a place: from far away it is easier to hit than its bearer. */
  private bannerAt(s: Sim, x: number, y: number, zoom: number): number {
    if (zoom >= ARMY_BANNER.beside) return -1;
    for (const army of s.armies.list) {
      const above = (army.y - y) * zoom;
      if (Math.abs(army.x - x) * zoom < ARMY_BANNER.pick && above > -ARMY_BANNER.pick && above < ARMY_BANNER.pick * 2) return s.animals.pool.resolve(army.general);
    }
    return -1;
  }

  /** Looks at a settlement as a whole. */
  visit(city: City): void {
    this.clear();
    this.city = city;
    this.shown();
  }

  choose(s: Sim, slot: number): void {
    const handle = s.animals.pool.handle(slot);
    if (handle !== this.creature) this.clear();
    this.creature = handle;
    this.tile = -1;
    const { x, y, species, who } = s.animals.pool;
    this.person = who[slot];
    s.effects.sound(VOICE[species[slot]], x[slot], y[slot], 0.7);
    this.shown();
  }

  /** Opens the record of somebody: goes there if they are alive, and shows what is remembered if not. */
  know(id: number): void {
    const s = this.g.sim;
    const person = s?.folk.get(id);
    if (!s || !person) return;
    const i = slotOf(s, person);
    if (i >= 0) return this.meet(person.body);
    this.clear();
    this.person = id;
    this.shown();
  }

  /** On the map of trade the line of a route shines itself, and needs no frame. */
  get shines(): boolean {
    return this.route !== null && this.g.stage.mapModes.mode === 'trade';
  }

  /** Looks at a culture, a ruling house, a faith or a sickness, or at what is remembered of it, or at a trade route. */
  study(id: number, of: 'culture' | 'house' | 'line' | 'faith' | 'plague' | 'route'): void {
    const s = this.g.sim;
    this.clear();
    if (of === 'culture') this.culture = s?.cultures.get(id) ?? null;
    else if (of === 'house') this.house = s?.houses.get(id) ?? null;
    else if (of === 'line') this.line = s?.families.line(id) ?? null;
    else if (of === 'faith') this.faith = s?.faiths.get(id) ?? null;
    else if (of === 'route') this.route = s?.trade.get(id) ?? null;
    else this.plague = s?.plagues.get(id) ?? null;
    if (!this.empty) this.shown();
  }

  /** Looks at a dragon, or at its bones. */
  behold(s: Sim, dragon: Dragon): void {
    if (dragon !== this.dragon) this.clear();
    this.dragon = dragon;
    if (dragon.mood === MOOD.rest) s.effects.sound('snore', dragon.x, dragon.y, 0.9);
    else if (isAlive(dragon)) s.effects.sound('roar', dragon.x, dragon.y, 0.45, 1.3);
    this.shown();
  }

  /** Looks at a boat. */
  board(s: Sim, b: number): void {
    const { fleet } = s.boats;
    const handle = fleet.handle(b);
    if (handle !== this.vessel) this.clear();
    this.vessel = handle;
    s.effects.sound('creak', fleet.x[b], fleet.y[b], 0.7);
    this.shown();
  }

  /** Looks at something that lies about. */
  regard(s: Sim, i: number): void {
    const p = s.things.pool;
    if (p.handle(i) !== this.stray) this.clear();
    this.stray = p.handle(i);
    s.effects.sound('knock', p.x[i], p.y[i], 0.4, 1.3);
    this.shown();
  }

  /** The panels on the right share one place. */
  private shown(): void {
    this.g.store.patch('shell', NO_PANEL);
    this.g.audio.ui('pick');
    this.g.publishSoon();
  }

  /** The camera walks along with the chosen animal, or stops doing so. */
  toggleFollow(): void {
    const { camera } = this.g.stage;
    if (camera.following) camera.stopFollow();
    else if (this.moves) camera.startFollow(this.track, Math.max(camera.zoom, CAMERA.revealZoom));
    this.g.publishSoon();
  }

  act(id: InspectorActionId): void {
    const { sim } = this.g;
    if (!sim) return;
    if (id === 'follow') return this.toggleFollow();
    if (id === 'tradeMap') return this.g.cmd.setMapMode('trade');
    if (id === 'story') return this.subject ? this.g.reader.open(this.subject) : undefined;
    const realm = sim.kingdoms.get(this.city?.realm ?? 0);
    if (id === 'ruler') return realm ? this.meetRuler(realm) : undefined;
    if (id === 'realm') return realm ? this.g.cmd.openKingdom(realm.id) : undefined;
    if (this.locate(sim, this.spot)) this.g.cmd.flyTo(this.spot.x, this.spot.y);
  }

  /** Finds the one who rules a kingdom, wherever they are. */
  meetRuler(realm: Kingdom): void {
    const s = this.g.sim;
    const i = s ? rulerOf(s, realm) : -1;
    if (s && i >= 0) this.meet(s.animals.pool.handle(i));
  }

  /** Chooses somebody by handle and flies there. */
  meet(handle: number): void {
    const s = this.g.sim;
    const i = s ? s.animals.pool.resolve(handle) : -1;
    if (!s || i < 0) return;
    this.choose(s, i);
    if (this.locate(s, this.spot)) this.g.cmd.flyTo(this.spot.x, this.spot.y);
  }

  /** What the Chronicle could tell more about. */
  get subject(): Subject | null {
    const { culture, house, faith, plague, city, dragon, person } = this;
    if (culture) return { to: 'culture', id: culture.id };
    if (house) return { to: 'house', id: house.id };
    if (this.line) return { to: 'line', id: this.line.id };
    if (faith) return { to: 'faith', id: faith.id };
    if (plague) return { to: 'plague', id: plague.id };
    if (city) return { to: 'city', id: city.id };
    if (dragon) return { to: 'dragon', id: dragon.id };
    return person > 0 ? { to: 'person', id: person } : null;
  }

  /** For the Inspector; null when nothing is chosen or it no longer exists. */
  model(s: Sim): InspectorModel | null {
    const model = this.describe(s);
    if (model && this.subject) model.actions.push({ id: 'story', labelKey: 'chronicle.story', descKey: 'chronicle.story.desc' });
    return model;
  }

  private describe(s: Sim): InspectorModel | null {
    if (this.tile >= 0) return describeTile(s, this.tile);
    if (this.culture) return describeCulture(s, this.culture);
    if (this.house) return describeHouse(s, this.house);
    if (this.line) return describeLine(s, this.line);
    if (this.faith) return describeFaith(s, this.faith);
    if (this.plague) return describePlague(s, this.plague);
    if (this.route && s.trade.list.includes(this.route)) return describeRoute(s, this.route);
    if (this.city && s.cities.get(this.city.id) === this.city) return describeCity(s, this.city);
    if (this.building && s.world.buildings[this.building.id] === this.building) return describeBuilding(s, this.building);
    if (this.dragon && s.dragons.list.includes(this.dragon)) return describeDragon(s, this.dragon, this.g.stage.camera.following);
    const boat = this.boat(s);
    if (boat >= 0) return describeBoat(s, boat, this.g.stage.camera.following);
    const thing = this.thing(s);
    if (thing >= 0) return describeThing(s, thing, this.g.stage.camera.following);
    const slot = this.slot(s);
    if (slot >= 0) {
      const { [slot]: kind } = s.animals.pool.species;
      const describe = kind === UNDEAD ? describeRisen : isPerson(kind) ? describePerson : describeCreature;
      return describe(s, slot, this.g.stage.camera.following);
    }
    // The body is gone, the memory stays.
    const person = s.folk.get(this.person);
    if (person) {
      this.creature = NONE;
      return describeSoul(s, person);
    }
    this.clear();
    return null;
  }

  /** Middle of the chosen thing at this moment, between two ticks. */
  locate(s: Sim, out: { x: number; y: number }): boolean {
    if (this.tile >= 0) {
      out.x = (this.tile % s.world.w) + 0.5;
      out.y = ((this.tile / s.world.w) | 0) + 0.5;
      return true;
    }
    if (this.faith) {
      const holy = s.cities.get(this.faith.city) ?? this.faith;
      out.x = holy.x;
      out.y = holy.y;
      return true;
    }
    if (this.plague) {
      const { x, y } = s.cities.get(this.plague.towns.at(-1)?.city ?? 0) ?? this.plague;
      out.x = x;
      out.y = y;
      return true;
    }
    if (this.route) {
      if (this.route.way.length < 4) return false;
      const { x, y } = middleOf(this.route);
      out.x = x;
      out.y = y;
      return true;
    }
    const old = this.culture ?? this.house ?? this.line;
    if (old) {
      const heart = s.cities.get(this.culture?.heart ?? 0) ?? s.cities.get(s.kingdoms.list.find((k) => this.house !== null && s.houses.on(k) === this.house)?.capital ?? 0) ?? old;
      out.x = heart.x;
      out.y = heart.y;
      return true;
    }
    if (this.city && !this.building) {
      out.x = this.city.x;
      out.y = this.city.y;
      return true;
    }
    if (this.building) {
      out.x = this.building.x + this.building.w / 2;
      out.y = this.building.y + this.building.h / 2;
      return true;
    }
    const { alpha } = this.g.loop;
    if (this.dragon) {
      const d = this.dragon;
      out.x = d.prevX + (d.x - d.prevX) * alpha;
      out.y = d.prevY + (d.y - d.prevY) * alpha - (d.prevZ + (d.z - d.prevZ) * alpha);
      return true;
    }
    const b = this.boat(s);
    if (b >= 0) {
      const { x, y, prevX, prevY } = s.boats.fleet;
      out.x = prevX[b] + (x[b] - prevX[b]) * alpha;
      out.y = prevY[b] + (y[b] - prevY[b]) * alpha - 0.6;
      return true;
    }
    const k = this.thing(s);
    if (k >= 0) {
      const { x, y, z, prevX, prevY, prevZ, radius } = s.things.pool;
      out.x = prevX[k] + (x[k] - prevX[k]) * alpha;
      out.y = prevY[k] + (y[k] - prevY[k]) * alpha - (prevZ[k] + (z[k] - prevZ[k]) * alpha) - radius[k] * 0.4;
      return true;
    }
    const i = this.slot(s);
    if (i < 0) return false;
    const { x, y, prevX, prevY } = s.animals.pool;
    out.x = prevX[i] + (x[i] - prevX[i]) * alpha;
    out.y = prevY[i] + (y[i] - prevY[i]) * alpha - 0.4;
    return true;
  }

  private readonly track = (out: { x: number; y: number }): boolean => this.g.sim !== null && this.locate(this.g.sim, out);
}
