import { Schools } from '../culture/Schools';
import { Tidings } from '../court/Tidings';
import { Spies } from '../court/Spies';
import { Coalitions } from '../court/Coalitions';
import { Campaigns } from '../war/Campaigns';
import { Captives } from '../war/Captives';
import { Science } from '../science/Science';
import { Leagues } from '../economy/Leagues';
import { Companies } from '../economy/Companies';
import { Rescues } from '../faith/Rescues';
import { Feasts } from '../town/Feasts';
import { Buildings } from '../civ/Buildings';
import { Cities } from '../civ/Cities';
import { Fields } from '../civ/Fields';
import { Kingdoms } from '../civ/Kingdoms';
import { Chronicle } from '../chronicle/Chronicle';
import { Knowledge } from '../civ/Knowledge';
import { Raids } from '../civ/Raids';
import { Routes } from '../civ/Routes';
import { Territory } from '../civ/Territory';
import { Traffic } from '../civ/Traffic';
import { Treks } from '../civ/Treks';
import { People } from '../civ/People';
import { Dragons } from '../dragon/Dragons';
import { Cultures } from '../culture/Cultures';
import { Faiths } from '../faith/Faiths';
import { Plagues } from '../plague/Plagues';
import { Market } from '../economy/Market';
import { Clans } from '../society/Clans';
import { Transport } from '../transport/Transport';
import { Families } from '../family/Families';
import { Minds } from '../mind/Minds';
import { Folk } from '../folk/Folk';
import { Diplomacy } from '../realm/Diplomacy';
import { Fates } from '../realm/Fates';
import { Unrest } from '../realm/Unrest';
import { Wars } from '../realm/Wars';
import { Envoys } from '../realm/Envoys';
import { Armies } from '../war/Armies';
import { Battles } from '../war/Battles';
import { Projectiles } from '../war/Projectiles';
import { Sieges } from '../war/Sieges';
import type { WorldKit } from '../world/WorldGen';
import { Animals } from '../sim/Animals';
import { Auras } from '../sim/Auras';
import { Air } from '../physics/Air';
import { Cyclones } from '../physics/Cyclones';
import { Gales } from '../physics/Gales';
import { Loads } from '../physics/Loads';
import { Shocks } from '../physics/Shocks';
import { Ice } from '../physics/Ice';
import { Seas } from '../physics/Seas';
import { GreatWaves } from '../physics/GreatWaves';
import { Slopes } from '../physics/Slopes';
import { Soil } from '../physics/Soil';
import { WaterWatch } from '../civ/WaterWatch';
import { Waterworks } from '../town/Waterworks';
import { Strand } from '../physics/Strand';
import { Things } from '../physics/Things';
import { Waters } from '../physics/Waters';
import { Boats } from '../sea/Boats';
import { TradeRoutes } from '../trade/TradeRoutes';
import { Castaways } from '../sea/Castaways';
import { Lanes } from '../sea/Lanes';
import { Navy } from '../sea/Navy';
import { Bodies } from '../sim/Bodies';
import { Climes } from '../sim/Climes';
import { Ecology } from '../sim/Ecology';
import { Fire } from '../sim/Fire';
import { Grass } from '../sim/Grass';
import { Lava } from '../sim/Lava';
import { Meteors } from '../sim/Meteors';
import { Blizzards } from '../sim/Blizzards';
import { Tornadoes } from '../sim/Tornadoes';
import { Movement } from '../sim/Movement';
import { Planting } from '../sim/Planting';
import { Quakes } from '../sim/Quakes';
import { Rain } from '../sim/Rain';
import { Droughts } from '../sim/Droughts';
import { Floods } from '../sim/Floods';
import { Seasons } from '../sim/Seasons';
import { Storms } from '../sim/Storms';
import { Terraform } from '../sim/Terraform';
import { Vegetation } from '../sim/Vegetation';
import { Planet } from '../planet/Planet';
import { Weather } from '../sim/Weather';
import { Volcanoes } from '../sim/Volcanoes';
import { Wind } from '../sim/Wind';
import type { World } from '../world/World';
import { Calendar } from './Calendar';
import { Effects } from './Effects';
import { EventBus, type EventType } from './EventBus';
import type { FaultReporter } from './Fault';
import { RngStreams, type Rng } from './Rng';
import { Scheduler } from './Scheduler';
import { Houses } from '../realm/Houses';
import { States } from '../politics/States';

export interface SimHooks {
  onFault: FaultReporter;
  onEventError: (error: unknown, type: EventType) => void;
}

/**
 * One living world and everything that changes it. No DOM, no drawing, no clock: the game, `ff`,
 * `ecotest` and the unit tests all run exactly this object.
 */
export class Sim {
  tick = 0;
  readonly world: World;
  readonly rng: Rng;
  readonly events: EventBus;
  readonly scheduler: Scheduler;
  readonly effects = new Effects();
  readonly wind = new Wind();
  /** The air and the snow of this moment. */
  readonly seasons = new Seasons();
  /** What warms or cools the whole world. */
  readonly climes = new Climes();
  readonly droughts = new Droughts();
  /** Rivers that have left their beds. */
  readonly floods = new Floods();
  /** The world of forces (docs/PHYSICS.md): wind at a place, great storms, water out of its bed, water in the ground, waves, slopes and loose bodies. */
  readonly air = new Air();
  readonly cyclones = new Cyclones();
  /** What strong wind breaks. */
  readonly gales = new Gales();
  readonly loads = new Loads();
  readonly shocks = new Shocks();
  readonly waters = new Waters();
  readonly soil = new Soil();
  readonly seas = new Seas();
  /** Jolts at sea, and what their waves take. */
  readonly greatWaves = new GreatWaves();
  /** What towns have learned from floods. */
  readonly waterWatch = new WaterWatch();
  readonly waterworks = new Waterworks();
  /** Coasts that move. */
  readonly strand = new Strand();
  readonly slopes = new Slopes();
  readonly ice = new Ice();
  readonly things = new Things();
  readonly bodies = new Bodies();
  readonly animals: Animals;
  /** Minds and deeds of the peoples; their bodies are in the pool of `animals`. */
  readonly people = new People();
  /** Who everybody is, and was. */
  readonly folk = new Folk();
  /** What people want, and what they remember. */
  readonly minds = new Minds();
  /** Who lives from one purse, and who bears one name. */
  readonly families = new Families();
  /** Prices, wages, money and debts of all towns. */
  readonly market = new Market();
  readonly transport = new Transport();
  readonly clans = new Clans();
  readonly states = new States();
  readonly schools = new Schools();
  readonly feasts = new Feasts();
  /** Towns that a hand from above has saved. */
  readonly rescues = new Rescues();
  /** What crowns know, what they find out, and who stands together: see SOCIETY.md, S.9. */
  readonly tidings = new Tidings();
  readonly spies = new Spies();
  readonly coalitions = new Coalitions();
  readonly leagues = new Leagues();
  readonly companies = new Companies();
  /** What an army lives on, and those who were led away: SOCIETY.md, S.10. */
  readonly campaigns = new Campaigns();
  readonly captives = new Captives();
  readonly science = new Science();
  /** What they have in common, and what sets them apart. */
  readonly cultures = new Cultures();
  /** The families that rule, or did. */
  readonly houses = new Houses();
  /** What they believe in. */
  readonly faiths = new Faiths();
  readonly plagues = new Plagues();
  /** What has happened, and to whom. */
  readonly chronicle = new Chronicle();
  readonly buildings = new Buildings();
  readonly cities = new Cities();
  readonly kingdoms = new Kingdoms();
  readonly knowledge = new Knowledge();
  readonly envoys = new Envoys();
  readonly diplomacy = new Diplomacy();
  readonly wars = new Wars();
  readonly unrest = new Unrest();
  /** Madness, discord, inspiration and heroes. */
  readonly fates = new Fates();
  readonly armies = new Armies();
  readonly sieges = new Sieges();
  readonly battles = new Battles();
  readonly projectiles = new Projectiles();
  readonly treks = new Treks();
  readonly raids = new Raids();
  readonly routes = new Routes();
  readonly territory = new Territory();
  readonly fields = new Fields();
  readonly traffic = new Traffic();
  /** Docks as harbors, boats of every kind, and the ways over the sea. */
  readonly boats = new Boats();
  /** Standing routes between towns, their caravans and their merchant ships. */
  readonly trade = new TradeRoutes();
  /** Which foreign cities can be reached by sea, the fleets that go there, and those who are left on a shore. */
  readonly lanes = new Lanes();
  readonly navy = new Navy();
  readonly castaways = new Castaways();
  readonly movement = new Movement();
  readonly vegetation = new Vegetation();
  readonly grass = new Grass();
  readonly fire = new Fire();
  readonly rain = new Rain();
  /** Fronts of rain and snow that cross the map, and the lightning in them. */
  readonly weather = new Weather();
  readonly storms = new Storms();
  readonly planting = new Planting();
  /** Blessings, curses and other gifts that lie over the land. */
  readonly auras = new Auras();
  readonly meteors = new Meteors();
  readonly quakes = new Quakes();
  readonly volcanoes = new Volcanoes();
  readonly lava: Lava;
  /** Everything slow: the crust, the shape of the land, all the water there is. */
  readonly planet = new Planet();
  readonly tornadoes = new Tornadoes();
  readonly blizzards = new Blizzards();
  readonly dragons = new Dragons();
  /** The only way to change heights, waters and painted biomes. */
  readonly land: Terraform;
  readonly ecology = new Ecology();

  constructor(
    readonly kit: WorldKit,
    hooks: SimHooks,
  ) {
    this.world = kit.world;
    this.rng = new RngStreams(kit.world.params.seed.value).sim;
    this.events = new EventBus(() => this.tick, hooks.onEventError);
    this.scheduler = new Scheduler(hooks.onFault);
    this.animals = new Animals(kit.world);
    this.land = new Terraform(kit);
    this.land.pushed = (i, by) => this.planet.sea.displace(kit.world, i, by);
    this.lava = new Lava(kit.world);
    for (const system of [
      this.climes, this.seasons, this.droughts, this.floods, this.waterWatch, this.cultures, this.houses, this.faiths, this.wind, this.planet.pressure, this.air, this.things, this.bodies, this.animals, this.movement, this.vegetation, this.grass, this.fire, this.rain, this.weather, this.cyclones, this.blizzards, this.storms, this.soil, this.waters, this.seas, this.greatWaves, this.strand, this.ice, this.slopes,
      this.auras, this.planting, this.buildings, this.cities, this.folk, this.kingdoms, this.knowledge, this.envoys, this.wars, this.diplomacy, this.unrest, this.fates, this.treks, this.raids, this.armies, this.sieges, this.battles, this.projectiles, this.routes, this.territory, this.fields, this.traffic, this.meteors, this.quakes, this.volcanoes, this.lava, this.tornadoes, this.ecology, new Calendar(), this.dragons, this.plagues, this.chronicle, this.boats, this.lanes, this.navy, this.castaways, this.trade, this.gales, this.loads, this.shocks, ...this.planet.systems,
      // The age of peoples comes last, so that the hours of everything older stay as they were.
      this.minds, this.families, this.market, this.transport, this.clans, this.states, this.schools, this.feasts, this.rescues, this.tidings, this.spies, this.coalitions, this.leagues, this.companies, this.campaigns, this.captives, this.science, this.waterworks,
    ]) {
      this.scheduler.add(system);
    }
  }

  /** Call once, after the last system was added. */
  begin(): void {
    this.scheduler.init(this);
  }

  /** What goes on at the pace of the player's hand, whether or not time runs in the world. */
  frame(dtMs: number): void {
    this.rain.drift(dtMs);
    this.land.update(this, dtMs);
  }

  step(): void {
    this.tick++;
    this.scheduler.tick(this);
    this.land.work(this);
    this.events.flush();
  }
}
