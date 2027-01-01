import { Rectangle, Texture } from 'pixi.js';

declare const __APP_VERSION__: string;

export type SurfaceSwatch = 'water' | 'meadow' | 'canyon' | 'basalt';

export type PropId =
  | 'pine_cluster' | 'oak_grove' | 'farm_house' | 'stone_boulders'
  | 'mesa_spire' | 'oil_derrick' | 'rail_depot' | 'ruin_arch'
  | 'lighthouse' | 'cargo_barge' | 'ash_foundry' | 'volcanic_vent';

export const PROP_GRID: Record<PropId, readonly [number, number]> = {
  pine_cluster: [0, 0],
  oak_grove: [1, 0],
  farm_house: [2, 0],
  stone_boulders: [3, 0],
  mesa_spire: [0, 1],
  oil_derrick: [1, 1],
  rail_depot: [2, 1],
  ruin_arch: [3, 1],
  lighthouse: [0, 2],
  cargo_barge: [1, 2],
  ash_foundry: [2, 2],
  volcanic_vent: [3, 2]
};

const SWATCH_COORDS: Record<SurfaceSwatch, readonly [number, number]> = {
  water: [0, 0],
  meadow: [128, 0],
  canyon: [0, 128],
  basalt: [128, 128]
};

/**
 * Loads the 3 painted terrain sprite sheets (`surface_sheet`, `props_sheet`, `clouds_sheet`),
 * extracts fast 128x128 surface luminance grain lookup arrays for chunk baking,
 * frames PixiJS textures for cargo barges and painted cumulus clouds,
 * and pre-bakes tinted cloud shadow canvases once at startup.
 */
export class TerrainAssets {
  private readonly grain: Partial<Record<SurfaceSwatch, Uint8Array>> = {};
  private readonly readyCallbacks: Array<() => void> = [];
  private readonly cloudShadowCanvases: HTMLCanvasElement[] = [];

  propsImg: HTMLImageElement | null = null;
  bargeTex: Texture | null = null;
  cloudTex: Texture[] = [];
  cloudShadowTex: Texture[] = [];
  surfacesReady = false;
  propsReady = false;
  cloudsReady = false;
  version = 0;

  private propsBaseTex: Texture | null = null;
  private cloudsBaseTex: Texture | null = null;

  constructor() {
    const v = `?v=${__APP_VERSION__}`;
    this.loadImage(`assets/terrain/surface_sheet.png${v}`, (img) => this.extractSurfaces(img));
    this.loadImage(`assets/terrain/props_sheet.png${v}`, (img) => this.extractProps(img));
    this.loadImage(`assets/terrain/clouds_sheet.png${v}`, (img) => this.extractClouds(img));
  }

  onTerrainReady(cb: () => void): void {
    this.readyCallbacks.push(cb);
  }

  private bumpVersion(): void {
    this.version++;
    for (const cb of this.readyCallbacks) cb();
  }

  private loadImage(url: string, onLoad: (img: HTMLImageElement) => void): void {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => onLoad(img);
    img.src = url;
  }

  private extractSurfaces(img: HTMLImageElement): void {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(img, 0, 0, 256, 256);
    const id = ctx.getImageData(0, 0, 256, 256).data;
    (Object.keys(SWATCH_COORDS) as SurfaceSwatch[]).forEach((k) => {
      const [ox, oy] = SWATCH_COORDS[k];
      const buf = new Uint8Array(128 * 128);
      for (let y = 0; y < 128; y++) {
        for (let x = 0; x < 128; x++) {
          buf[y * 128 + x] = id[((oy + y) * 256 + (ox + x)) * 4];
        }
      }
      this.grain[k] = buf;
    });
    this.surfacesReady = true;
    this.bumpVersion();
  }

  private extractProps(img: HTMLImageElement): void {
    this.propsImg = img;
    const base = Texture.from(img);
    this.propsBaseTex = base;
    this.bargeTex = new Texture({ source: base.source, frame: new Rectangle(128, 256, 128, 128) });
    this.propsReady = true;
    this.bumpVersion();
  }

  private extractClouds(img: HTMLImageElement): void {
    const base = Texture.from(img);
    this.cloudsBaseTex = base;
    this.cloudTex = [];
    this.cloudShadowTex = [];
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 2; col++) {
        const sx = col * 256;
        const sy = row * 256;
        this.cloudTex.push(new Texture({ source: base.source, frame: new Rectangle(sx, sy, 256, 256) }));
        const sc = document.createElement('canvas');
        sc.width = 256;
        sc.height = 256;
        const sctx = sc.getContext('2d');
        if (sctx) {
          sctx.drawImage(img, sx, sy, 256, 256, 0, 0, 256, 256);
          sctx.globalCompositeOperation = 'source-in';
          sctx.fillStyle = '#071320';
          sctx.fillRect(0, 0, 256, 256);
        }
        this.cloudShadowCanvases.push(sc);
        this.cloudShadowTex.push(Texture.from(sc));
      }
    }
    this.cloudsReady = true;
  }

  sampleGrain(swatch: SurfaceSwatch, wx: number, wy: number): number {
    const buf = this.grain[swatch];
    if (!buf) return 1.0;
    const tx = Math.floor(wx * 0.5) & 127;
    const ty = Math.floor(wy * 0.5) & 127;
    const v = buf[(ty << 7) + tx];
    return 0.82 + (v / 255) * 0.36;
  }

  destroy(): void {
    this.bargeTex?.destroy(false);
    this.propsBaseTex?.destroy(true);
    for (const t of this.cloudTex) t.destroy(false);
    for (const t of this.cloudShadowTex) t.destroy(true);
    this.cloudsBaseTex?.destroy(true);
    this.cloudShadowCanvases.length = 0;
  }
}
