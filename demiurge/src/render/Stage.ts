import type { FaultReporter } from '../engine/Fault';
import type { Input } from '../engine/Input';
import type { Rng } from '../engine/Rng';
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
import { DragonLayer } from './DragonLayer';
import { EntityLayer } from './EntityLayer';
import { FireLayer } from './FireLayer';
import { Fx } from './Fx';
import { MapModes } from './MapModes';
import { MeteorLayer } from './MeteorLayer';
import { Minimap } from './Minimap';
import { ArrowsInFlight, ArrowsInGround } from './Missiles';
import { Overlays } from './Overlays';
import { Renderer, type RenderLayer } from './Renderer';
import { LabelLayer, LightningLayer, ParticleLayer } from './SkyLayers';
import { Terrain } from './Terrain';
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
  readonly mapModes = new MapModes();
  readonly minimap = new Minimap(this.terrain.far);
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
    this.renderer.add(this.fx);
    this.renderer.add(new Backdrop(fx, input.gesture));
    this.renderer.add(new CreatorBackdrop(preview));
    this.renderer.add(this.terrain);
    this.renderer.add(new Water(this.terrain));
    const borders = new Borders(this.mapModes);
    this.renderer.add(borders);
    this.renderer.add(new AuraLayer(this.fx, this.terrain));
    this.renderer.add(new Breeze(this.fx, this.terrain, fx));
    this.renderer.add(new ArrowsInGround());
    this.renderer.add(this.entities);
    this.renderer.add(new ArrowsInFlight());
    this.renderer.add(new DragonLayer(this.fx, this.terrain));
    this.renderer.add(new Ambient(this.fx, this.terrain, this.entities.herds, fx));
    this.renderer.add(new FireLayer(this.fx, this.terrain, fx));
    this.renderer.add(new MeteorLayer(this.fx));
    this.renderer.add(new CloudLayer(this.fx));
    this.renderer.add(new ParticleLayer(this.fx));
    this.renderer.add(new LightningLayer(this.fx));
    this.renderer.add(new BeamLayer(this.fx));
    this.renderer.add(this.mapModes);
    this.renderer.add(new BorderOverlay(borders));
    this.renderer.add(new WarMarks());
    this.renderer.add(new CityNames());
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
    this.terrain.hurry = this.powers.idleMs < TIERS.hurryMs;
    this.entities.herds.halo = this.powers.preview.halo;
    this.entities.herds.held = this.powers.preview.held;
    const race = RACES.findIndex(({ key }) => key === this.powers.power.id);
    if (race >= 0) this.mapModes.race = race;
    renderer.draw(alpha, dtMs, camera, this.fx.shakeX, this.fx.shakeY);
    this.minimap.draw(sim, camera, dtMs);
  }
}
