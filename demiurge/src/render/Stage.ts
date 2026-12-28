import type { FaultReporter } from '../engine/Fault';
import type { Input } from '../engine/Input';
import type { Rng } from '../engine/Rng';
import { StormNames } from './StormNames';
import type { Sim } from '../engine/Sim';
import { CAMERA, PREBAKE_MARGIN, RACES, TIERS } from '../engine/config';
import type { Selection } from '../inspect/Selection';
import type { PowerControl } from '../powers/PowerControl';
import type { World } from '../world/World';
import { Ambient } from './Ambient';
import { ArmyBanners } from './ArmyBanners';
import { AuraLayer, BeamLayer } from './AuraLayer';
import { Backdrop } from './Backdrop';
import { BorderOverlay, Borders } from './Borders';
import { Breeze } from './Breeze';
import { Camera } from './Camera';
import { CityNames } from './CityNames';
import { CloudLayer } from './CloudLayer';
import { CreatorBackdrop } from './CreatorBackdrop';
import { AgesView } from './AgesView';
import { CrossSection } from './CrossSection';
import { DayClock } from './DayClock';
import { mistAt } from './daylight';
import { DragonLayer } from './DragonLayer';
import { EntityLayer } from './EntityLayer';
import { FireLayer } from './FireLayer';
import { Fireflies } from './Fireflies';
import { Fx } from './Fx';
import { Grading } from './Grading';
import { LavaLayer } from './LavaLayer';
import { MapModes } from './MapModes';
import { MeteorLayer } from './MeteorLayer';
import { TornadoLayer } from './TornadoLayer';
import { TradeMap } from './TradeMap';
import { Minimap } from './Minimap';
import { ArrowsInFlight, ArrowsInGround } from './Missiles';
import { MoonPath } from './MoonPath';
import { Overlays } from './Overlays';
import { Renderer, type RenderLayer } from './Renderer';
import { MountNames } from './MountNames';
import { QuakeLayer } from './QuakeLayer';
import { LabelLayer, LightningLayer, ParticleLayer, SparkLayer } from './SkyLayers';
import { blizzardLayer, dustLayer, smokeLayer } from './sky/DriftLayer';
import { DownpourLayer } from './sky/DownpourLayer';
import { FogLayer } from './sky/FogLayer';
import { Heavens } from './sky/Heavens';
import { ShadeLayer } from './sky/ShadeLayer';
import { SkyLayer } from './sky/SkyLayer';
import { Surf } from './Surf';
import { Terrain } from './Terrain';
import { VolcanoLayer } from './VolcanoLayer';
import { WarMarks } from './WarMarks';
import { Water } from './Water';
import type { WorldPreview } from './WorldPreview';

/** Everything visible: the camera and the layers in drawing order. */
export class Stage {
  readonly camera = new Camera();
  readonly renderer: Renderer;
  readonly terrain = new Terrain();
  readonly fx: Fx;
  readonly entities: EntityLayer;
  /** Fog of the morning. */
  private readonly fog: FogLayer;
  readonly mapModes = new MapModes();
  /** Trade routes on the map of trade. */
  readonly tradeMap = new TradeMap(this.mapModes);
  /** The hour of the day, for everything that follows it. */
  readonly day = new DayClock();
  readonly minimap = new Minimap(this.terrain.far);
  /** The land while ages go by. */
  readonly ages = new AgesView();
  /** The world cut open along the middle of the view. */
  readonly section = new CrossSection();
  private sim: Sim | null = null;

  constructor(
    canvas: HTMLCanvasElement,
    private readonly input: Input,
    fx: Rng,
    onFault: FaultReporter,
    preview: WorldPreview,
    extra: RenderLayer,
    freeze: (ms: number) => void,
    private readonly powers: PowerControl,
    selection: Selection,
  ) {
    this.renderer = new Renderer(canvas, onFault);
    this.fx = new Fx(this.camera, fx, freeze);
    this.entities = new EntityLayer(this.terrain, this.fx);
    this.fog = new FogLayer(this.fx);
    this.renderer.add(this.fx);
    this.renderer.add(new Backdrop(fx, input.gesture));
    this.renderer.add(new CreatorBackdrop(preview));
    this.renderer.add(this.terrain);
    this.renderer.add(new Water(this.terrain));
    this.renderer.add(new Surf(this.fx));
    const quakes = new QuakeLayer(this.fx);
    this.renderer.add(quakes);
    const lava = new LavaLayer(this.fx, this.terrain);
    this.renderer.add(lava);
    const borders = new Borders(this.mapModes);
    this.renderer.add(borders);
    const auras = new AuraLayer(this.fx, this.terrain);
    this.renderer.add(auras);
    this.renderer.add(new Breeze(this.fx, this.terrain, fx));
    this.renderer.add(new ArrowsInGround());
    this.renderer.add(this.entities);
    this.renderer.add(new ArrowsInFlight());
    const dragons = new DragonLayer(this.fx, this.terrain);
    this.renderer.add(dragons);
    this.renderer.add(new Ambient(this.fx, this.terrain, this.entities.herds, fx, this.day));
    this.renderer.add(this.fog);
    const heavens = new Heavens(this.fx, this.day);
    this.renderer.add(new ShadeLayer(heavens));
    const fires = new FireLayer(this.fx, this.terrain, fx);
    this.renderer.add(fires);
    const meteors = new MeteorLayer(this.fx);
    this.renderer.add(meteors);
    this.renderer.add(new TornadoLayer(this.fx));
    this.renderer.add(new DownpourLayer(this.fx));
    this.renderer.add(blizzardLayer(this.fx));
    this.renderer.add(dustLayer(this.fx));
    this.renderer.add(smokeLayer(this.fx));
    const volcanoes = new VolcanoLayer(this.fx);
    this.renderer.add(volcanoes);
    const sky = new SkyLayer(this.fx, heavens);
    this.renderer.add(sky);
    this.renderer.add(new CloudLayer(this.fx));
    this.renderer.add(new ParticleLayer(this.fx));
    // Everything so far lies in the light of the hour, everything from here on shines by itself.
    const lightning = new LightningLayer(this.fx);
    const beams = new BeamLayer(this.fx);
    this.renderer.add(new Grading(this.day, this.fx, this.terrain, this.mapModes, [auras, this.entities, dragons, fires, meteors, quakes, lava, volcanoes, sky, lightning, beams]));
    this.renderer.add(new MoonPath(this.day, this.mapModes));
    this.renderer.add(new Fireflies(this.day, this.fx, this.terrain, fx));
    this.renderer.add(new SparkLayer(this.fx));
    this.renderer.add(lightning);
    this.renderer.add(beams);
    this.renderer.add(this.mapModes);
    this.renderer.add(new BorderOverlay(borders));
    this.tradeMap.chosen = () => selection.route;
    this.renderer.add(this.tradeMap);
    this.renderer.add(new WarMarks());
    this.renderer.add(new CityNames());
    this.renderer.add(new MountNames());
    this.renderer.add(new StormNames());
    this.renderer.add(new ArmyBanners());
    this.renderer.add(new Overlays(powers, selection, this.entities.herds, this.terrain.foliage));
    this.renderer.add(new LabelLayer(this.fx));
    this.renderer.add(extra);
  }

  set reduceMotion(value: boolean) {
    this.renderer.reduceMotion = value;
    this.camera.reduceMotion = value;
  }

  begin(sim: Sim | null): void {
    this.sim = sim;
    this.day.begin(sim?.tick ?? 0);
    this.renderer.begin(sim);
    this.minimap.reset();
    if (sim) {
      this.renderer.prepare(this.camera);
      this.camera.enter(sim.world.w, sim.world.h);
    }
  }

  /** Bakes what the first close view will show. Returns true when it is ready. */
  prebake(world: World, budgetMs: number): boolean {
    const { camera } = this;
    this.renderer.prepare(camera);
    const w = camera.tilesWide(CAMERA.revealZoom) / 2 + PREBAKE_MARGIN;
    const h = camera.tilesHigh(CAMERA.revealZoom) / 2 + PREBAKE_MARGIN;
    const { beautyX: x, beautyY: y } = world;
    return this.terrain.prebake(world, Math.max(0, x - w), Math.max(0, y - h), Math.min(world.w, x + w), Math.min(world.h, y + h), budgetMs);
  }

  /** From the whole world down to its most beautiful place. Blank worlds stay in full view. */
  reveal(world: World): void {
    if (world.params.kind !== 'generated') return;
    this.camera.flyTo(world.beautyX, world.beautyY, CAMERA.revealZoom, CAMERA.revealMs);
  }

  frame(alpha: number, dtMs: number): void {
    const { camera, renderer, sim } = this;
    renderer.prepare(camera);
    if (sim) camera.update(dtMs, this.input.gesture, this.input.held);
    this.terrain.hurry = this.powers.idleMs < TIERS.hurryMs || (sim?.volcanoes.rising ?? false);
    this.fog.dawn = mistAt(this.day.watch);
    this.entities.flotilla.night = this.entities.packs.night = this.day.night;
    this.entities.herds.halo = this.powers.preview.halo;
    this.entities.herds.held = this.powers.preview.held;
    this.entities.bears = this.powers.preview.bears;
    const race = RACES.findIndex(({ key }) => key === this.powers.power.id);
    if (race >= 0) this.mapModes.race = race;
    renderer.draw(alpha, dtMs, camera, this.fx.shakeX, this.fx.shakeY);
    this.minimap.draw(sim, camera, dtMs);
    this.section.draw(sim, camera, dtMs, renderer.reduceMotion);
  }
}
