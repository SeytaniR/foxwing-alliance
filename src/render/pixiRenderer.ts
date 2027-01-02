import { Application, Container, Graphics } from 'pixi.js';
import type { GameSimulation } from '../core/simulation';
import type { SpriteBank } from './spriteBaker';
import { TerrainAssets } from './terrainAssets';
import { TerrainLayer } from './terrainLayer';
import { AmbientGroundLayer } from './ambientGroundLayer';
import { CloudLayer } from './cloudLayer';
import { EntityLayer } from './entityLayer';
import { FxLayer } from './fxLayer';
import { WeatherLayer } from './weatherLayer';
import { StructureLayer } from './structureLayer';
import { MiningLayer } from './miningLayer';
import { AirshipBossLayer } from './airshipBossLayer';
import { VeilLayer } from './veilLayer';

function mixHex(a: number, b: number, t: number): number {
  const k = Math.max(0, Math.min(1, t));
  const r = Math.round(((a >> 16) & 255) + (((b >> 16) & 255) - ((a >> 16) & 255)) * k);
  const g = Math.round(((a >> 8) & 255) + (((b >> 8) & 255) - ((a >> 8) & 255)) * k);
  const bl = Math.round((a & 255) + ((b & 255) - (a & 255)) * k);
  return (r << 16) | (g << 8) | bl;
}

const FULL_SUN = (): number => 1;

export class PixiRenderer {
  readonly app = new Application();
  readonly worldRoot = new Container();
  private readonly altitudeHazeG = new Graphics();
  terrainAssets!: TerrainAssets;
  terrain!: TerrainLayer;
  ambientGround!: AmbientGroundLayer;
  clouds!: CloudLayer;
  structures!: StructureLayer;
  mining!: MiningLayer;
  airships!: AirshipBossLayer;
  veil!: VeilLayer;
  entities!: EntityLayer;
  fx!: FxLayer;
  weather!: WeatherLayer;
  camX = 0;
  camY = 0;
  zoom = 0.51;
  private shakeMag = 0;
  private shakeTime = 0;
  private readonly cloudShadeAt = (x: number, y: number): number => this.clouds.getSunlitShadowFactor(x, y);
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
    this.terrainAssets = new TerrainAssets();
    this.ambientGround = new AmbientGroundLayer();
    this.entities = new EntityLayer(sprites);
    this.clouds = new CloudLayer(this.terrainAssets);
    this.structures = new StructureLayer();
    this.mining = new MiningLayer(sprites);
    this.airships = new AirshipBossLayer();
    this.veil = new VeilLayer(sprites);
    this.fx = new FxLayer();
    this.weather = new WeatherLayer(sprites);
    // Stack: terrain -> ambient -> cloud shadows -> veil bg -> ground/shadows/AA -> ALTITUDE HAZE -> clouds -> structures -> air units -> fx
    this.worldRoot.addChild(this.ambientGround.container);
    this.worldRoot.addChild(this.clouds.shadowContainer);
    this.worldRoot.addChild(this.veil.bgContainer);
    this.worldRoot.addChild(this.entities.groundContainer);
    this.worldRoot.addChild(this.mining.shadowContainer);
    this.worldRoot.addChild(this.airships.groundContainer);
    this.worldRoot.addChild(this.altitudeHazeG);
    this.worldRoot.addChild(this.clouds.container);
    this.worldRoot.addChild(this.structures.container);
    this.worldRoot.addChild(this.mining.platformContainer);
    this.worldRoot.addChild(this.veil.airContainer);
    this.worldRoot.addChild(this.entities.airContainer);
    this.worldRoot.addChild(this.airships.airContainer);
    this.worldRoot.addChild(this.mining.airContainer);
    this.worldRoot.addChild(this.fx.container);
    // Stage stack: world -> day/night veil & precip -> luminous weather hazards (un-dimmed!) -> flash -> veil warp -> cinema-3D flyby
    this.app.stage.addChild(this.worldRoot);
    this.app.stage.addChild(this.weather.screenContainer);
    this.app.stage.addChild(this.weather.worldContainer);
    this.app.stage.addChild(this.weather.flashG);
    this.app.stage.addChild(this.veil.screenContainer);
    this.app.stage.addChild(this.entities.flybyGraphics);
    this.initialized = true;
  }

  attachWorld(sim: GameSimulation): void {
    if (this.terrain) {
      this.worldRoot.removeChild(this.terrain.container);
      this.terrain.destroy();
    }
    this.terrain = new TerrainLayer(sim.world, this.terrainAssets);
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
    const v = sim.veil;
    const inVeilArena = v.active && v.stage !== 'entering';
    const baseZ = Math.min(vw, vh) < 520 ? 0.41 : 0.51;
    const wantZ = v.active && v.stage === 'countdown' ? 0.36 : (v.active && v.stage === 'entering' ? 0.58 : baseZ * (1 - sim.player.boostHeat * 0.08));
    this.zoom += (wantZ - this.zoom) * Math.min(1, dt * 4);
    let focusX = sim.player.x + Math.cos(sim.player.angle) * (42 + sim.player.boostHeat * 30);
    let focusY = sim.player.y + Math.sin(sim.player.angle) * (42 + sim.player.boostHeat * 30);
    if (v.active && v.stage === 'entering') { focusX = (sim.player.x + v.portalX) * 0.5; focusY = (sim.player.y + v.portalY) * 0.5; }
    else if (v.active && !v.playerAlive && v.spectateId > 0) {
      const m = v.fighters.find((f) => f.id === v.spectateId);
      if (m) { focusX = m.x; focusY = m.y; }
    }
    this.camX += (focusX - this.camX) * Math.min(1, dt * 5.2);
    this.camY += (focusY - this.camY) * Math.min(1, dt * 5.2);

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

    this.terrain.container.visible = !inVeilArena;
    this.ambientGround.container.visible = !inVeilArena;
    this.structures.container.visible = !inVeilArena;
    this.mining.platformContainer.visible = !inVeilArena;
    this.mining.shadowContainer.visible = !inVeilArena;
    this.mining.airContainer.visible = !inVeilArena;
    this.clouds.shadowContainer.visible = !inVeilArena;
    this.clouds.container.visible = !inVeilArena;
    this.altitudeHazeG.visible = !inVeilArena;
    this.weather.screenContainer.visible = !inVeilArena;
    this.weather.worldContainer.visible = !inVeilArena;

    const shadeAt = inVeilArena ? FULL_SUN : this.cloudShadeAt;
    if (!inVeilArena) {
      this.terrain.update(this.camX, this.camY, vw, vh, this.zoom);
      const atm = this.weather.render(sim, dt, vw, vh);
      this.ambientGround.render(sim, this.terrain, this.camX, this.camY, vw, vh, this.zoom, atm.nightFactor);
      this.clouds.update(this.camX, this.camY, dt, atm.cloudTint, atm.cloudAlphaMul, atm.nightFactor);

      // Subtle atmospheric perspective veil separating Ground & AA from Sky & Aircraft
      const hw = vw / (2 * this.zoom) + 80;
      const hh = vh / (2 * this.zoom) + 80;
      let hazeCol = 0x7ec0e6;
      const tod = sim.weather.timeOfDay;
      if (tod === 'morning' || tod === 'dawn') hazeCol = mixHex(hazeCol, 0xd8a882, 0.55);
      if (atm.nightFactor > 0.05) hazeCol = mixHex(hazeCol, 0x122244, atm.nightFactor * 0.85);
      if (atm.radIntensity > 0.05) hazeCol = mixHex(hazeCol, 0x306a38, atm.radIntensity * 0.65);
      const hazeAlpha = 0.13 + atm.fogIntensity * 0.06 + atm.nightFactor * 0.04;
      this.altitudeHazeG.clear();
      this.altitudeHazeG.rect(this.camX - hw, this.camY - hh, hw * 2, hh * 2).fill({ color: hazeCol, alpha: hazeAlpha });

      this.structures.render(sim);
      this.mining.render(sim, shadeAt);
    }
    this.veil.render(sim, vw, vh);
    this.airships.render(sim, shadeAt);
    this.entities.render(sim, this.camX, this.camY, vw, vh, this.zoom, shadeAt);
    this.fx.render(sim);
  }
}
