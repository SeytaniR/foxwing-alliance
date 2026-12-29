import { Application, Container } from 'pixi.js';
import type { GameSimulation } from '../core/simulation';
import type { SpriteBank } from './spriteBaker';
import { TerrainLayer } from './terrainLayer';
import { CloudLayer } from './cloudLayer';
import { EntityLayer } from './entityLayer';
import { FxLayer } from './fxLayer';
import { WeatherLayer } from './weatherLayer';
import { StructureLayer } from './structureLayer';
import { MiningLayer } from './miningLayer';
import { AirshipBossLayer } from './airshipBossLayer';

export class PixiRenderer {
  readonly app = new Application();
  readonly worldRoot = new Container();
  terrain!: TerrainLayer;
  clouds!: CloudLayer;
  structures!: StructureLayer;
  mining!: MiningLayer;
  airships!: AirshipBossLayer;
  entities!: EntityLayer;
  fx!: FxLayer;
  weather!: WeatherLayer;
  camX = 0;
  camY = 0;
  zoom = 0.60;
  private shakeMag = 0;
  private shakeTime = 0;
  initialized = false;

  async init(host: HTMLElement, sprites: SpriteBank): Promise<void> {
    const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    await this.app.init({
      resizeTo: host,
      background: '#0e3456',
      antialias: true,
      resolution: Math.min(window.devicePixelRatio || 1, isTouch ? 1.5 : 2),
      autoDensity: true,
      preference: 'webgl'
    });
    host.innerHTML = '';
    host.appendChild(this.app.canvas);
    this.entities = new EntityLayer(sprites);
    this.clouds = new CloudLayer();
    this.structures = new StructureLayer();
    this.mining = new MiningLayer(sprites);
    this.airships = new AirshipBossLayer();
    this.fx = new FxLayer();
    this.weather = new WeatherLayer(sprites);
    // Layer stack: terrain -> ground/shadows/AA -> clouds -> structures/mining platform -> air units -> airships -> mining air -> fx
    this.worldRoot.addChild(this.entities.groundContainer);
    this.worldRoot.addChild(this.mining.shadowContainer);
    this.worldRoot.addChild(this.airships.groundContainer);
    this.worldRoot.addChild(this.clouds.container);
    this.worldRoot.addChild(this.structures.container);
    this.worldRoot.addChild(this.mining.platformContainer);
    this.worldRoot.addChild(this.entities.airContainer);
    this.worldRoot.addChild(this.airships.airContainer);
    this.worldRoot.addChild(this.mining.airContainer);
    this.worldRoot.addChild(this.fx.container);
    // Stage stack: world -> day/night veil & precip -> luminous weather hazards (un-dimmed!) -> flash -> cinema-3D flyby
    this.app.stage.addChild(this.worldRoot);
    this.app.stage.addChild(this.weather.screenContainer);
    this.app.stage.addChild(this.weather.worldContainer);
    this.app.stage.addChild(this.weather.flashG);
    this.app.stage.addChild(this.entities.flybyGraphics); // Cinema-3D above clouds & world!
    this.initialized = true;
  }

  attachWorld(sim: GameSimulation): void {
    if (this.terrain) {
      this.worldRoot.removeChild(this.terrain.container);
      this.terrain.destroy();
    }
    this.terrain = new TerrainLayer(sim.world);
    this.worldRoot.addChildAt(this.terrain.container, 0);
    this.camX = sim.player.x;
    this.camY = sim.player.y;
  }

  addShake(mag: number, dur: number): void {
    this.shakeMag = Math.max(this.shakeMag, mag);
    this.shakeTime = Math.max(this.shakeTime, dur);
  }

  render(sim: GameSimulation, dt: number): void {
    if (!this.initialized || !this.terrain) return;
    const vw = this.app.screen.width;
    const vh = this.app.screen.height;
    const baseZ = Math.min(vw, vh) < 520 ? 0.48 : 0.60;
    this.zoom += (baseZ * (1 - sim.player.boostHeat * 0.08) - this.zoom) * Math.min(1, dt * 4);
    const tx = sim.player.x + Math.cos(sim.player.angle) * (42 + sim.player.boostHeat * 30);
    const ty = sim.player.y + Math.sin(sim.player.angle) * (42 + sim.player.boostHeat * 30);
    this.camX += (tx - this.camX) * Math.min(1, dt * 5.2);
    this.camY += (ty - this.camY) * Math.min(1, dt * 5.2);

    let sx = 0; let sy = 0;
    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      sx = (Math.random() * 2 - 1) * this.shakeMag;
      sy = (Math.random() * 2 - 1) * this.shakeMag;
      this.shakeMag *= Math.max(0, 1 - dt * 8);
    }

    this.worldRoot.position.set(vw * 0.5 + sx - this.camX * this.zoom, vh * 0.5 + sy - this.camY * this.zoom);
    this.worldRoot.scale.set(this.zoom);
    this.weather.worldContainer.position.copyFrom(this.worldRoot.position);
    this.weather.worldContainer.scale.copyFrom(this.worldRoot.scale);

    this.terrain.update(this.camX, this.camY, vw, vh, this.zoom);
    const atm = this.weather.render(sim, dt, vw, vh);
    this.clouds.update(this.camX, this.camY, dt, atm.cloudTint, atm.cloudAlphaMul);
    this.structures.render(sim);
    this.mining.render(sim);
    this.airships.render(sim);
    this.entities.render(sim, this.camX, this.camY, vw, vh, this.zoom);
    this.fx.render(sim);
  }
}
