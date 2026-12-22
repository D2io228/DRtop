import type { FaultReporter } from '../engine/Fault';
import type { Input } from '../engine/Input';
import type { Rng } from '../engine/Rng';
import type { Sim } from '../engine/Sim';
import { CAMERA, PREBAKE_MARGIN } from '../engine/config';
import type { World } from '../world/World';
import { Backdrop } from './Backdrop';
import { Camera } from './Camera';
import { CreatorBackdrop } from './CreatorBackdrop';
import { EntityLayer } from './EntityLayer';
import { MapModes } from './MapModes';
import { Minimap } from './Minimap';
import { Renderer, type RenderLayer } from './Renderer';
import { Terrain } from './Terrain';
import { Water } from './Water';
import type { WorldPreview } from './WorldPreview';

/** Everything visible: the camera and the layers in drawing order. */
export class Stage {
  readonly camera = new Camera();
  readonly renderer: Renderer;
  readonly terrain = new Terrain();
  readonly entities = new EntityLayer(this.terrain);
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
  ) {
    this.renderer = new Renderer(canvas, onFault);
    this.renderer.add(new Backdrop(fx, input.gesture));
    this.renderer.add(new CreatorBackdrop(preview));
    this.renderer.add(this.terrain);
    this.renderer.add(new Water(this.terrain));
    this.renderer.add(this.entities);
    this.renderer.add(this.mapModes);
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
    renderer.draw(alpha, dtMs, camera);
    this.minimap.draw(sim?.world ?? null, camera, dtMs);
  }
}
