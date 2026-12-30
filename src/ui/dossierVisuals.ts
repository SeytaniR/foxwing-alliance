import { PRESTIGE_META, REBEL_DOSSIER_BUILD, type DossierPrestige, type DossierVisual } from '../data/dossierData';
import type { SpriteBank } from '../render/spriteBaker';

declare const __APP_VERSION__: string;

export type StampVariant = 'secret' | 'logged' | 'claimed';

/** Renders brass plate pins plus ornate SVG corner filigree for Class III–V threats. */
export function buildPrestigeOrnament(prestige: DossierPrestige, unlocked: boolean): string {
  const pins = '<span class="fw-pin tl"></span><span class="fw-pin tr"></span><span class="fw-pin bl"></span><span class="fw-pin br"></span>';
  if (!unlocked || prestige < 3) return pins;
  const color = PRESTIGE_META[prestige].color;
  const strokeW = prestige === 5 ? 2.1 : 1.5;
  const crown = prestige >= 4
    ? `<svg class="fw-dos-orn-top" viewBox="0 0 84 18" aria-hidden="true"><path d="M4 13 L26 13 L42 2 L58 13 L80 13" fill="none" stroke="${color}" stroke-width="${strokeW}" stroke-linecap="round" stroke-linejoin="round"/><circle cx="42" cy="8.5" r="2.8" fill="${color}"/><circle cx="24" cy="13" r="1.4" fill="${color}"/><circle cx="60" cy="13" r="1.4" fill="${color}"/></svg>`
    : '';
  const corner = (cls: string) =>
    `<svg class="fw-dos-corner ${cls}" viewBox="0 0 22 22" aria-hidden="true"><path d="M2 20 L2 5 Q2 2 5 2 L20 2" fill="none" stroke="${color}" stroke-width="${strokeW}" stroke-linecap="round"/><path d="M6 12 L6 6 L12 6" fill="none" stroke="${color}" stroke-width="1" opacity="0.65"/><circle cx="5" cy="5" r="1.6" fill="${color}"/></svg>`;
  return `${pins}${crown}${corner('tl')}${corner('tr')}${corner('bl')}${corner('br')}`;
}

/** Subtle aviation drafting reticle placed behind specimen plates. */
export function buildBlueprintReticleSvg(): string {
  return `<svg class="fw-bp-reticle" viewBox="0 0 200 200" aria-hidden="true">
    <g fill="none" stroke="rgba(164, 212, 240, 0.22)" stroke-width="1">
      <circle cx="100" cy="100" r="82" stroke-dasharray="4 5"/>
      <circle cx="100" cy="100" r="56"/>
      <circle cx="100" cy="100" r="28" stroke-dasharray="2 4"/>
      <line x1="100" y1="6" x2="100" y2="194"/>
      <line x1="6" y1="100" x2="194" y2="100"/>
    </g>
    <g fill="none" stroke="rgba(232, 198, 120, 0.45)" stroke-width="1.6">
      <path d="M10 26 L10 10 L26 10"/><path d="M174 10 L190 10 L190 26"/>
      <path d="M10 174 L10 190 L26 190"/><path d="M174 190 L190 190 L190 174"/>
    </g>
  </svg>`;
}

/** Distressed vintage rubber-stamp classification badge. */
export function buildRubberStamp(text: string, variant: StampVariant): string {
  return `<span class="fw-stamp ${variant}">${text}</span>`;
}

/** Pads a 1-based archive number to two digits (e.g. "01", "09", "38"). */
export function formatArchiveNum(num: number): string {
  return String(Math.max(0, num)).padStart(2, '0');
}

/** Renders an image, baked rebel aircraft, or layered atlas sprite as a specimen element. */
export function makeSpecimenEl(
  visual: DossierVisual,
  alt: string,
  sprites: SpriteBank,
  size: number,
  locked: boolean
): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = `fw-dos-art${locked ? ' locked' : ''}`;
  wrap.style.width = `${size}px`;
  wrap.style.height = `${size}px`;

  if (visual.kind === 'img') {
    const img = document.createElement('img');
    img.src = visual.src;
    img.alt = alt;
    img.loading = 'lazy';
    img.onerror = () => {
      img.onerror = null;
      img.src = `assets/dossier/dossier_emblem.png?v=${__APP_VERSION__}`;
    };
    wrap.appendChild(img);
    return wrap;
  }

  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  if (visual.kind === 'rebel_plane') {
    const baked = sprites.bakeAircraft(REBEL_DOSSIER_BUILD);
    const pad = size * 0.08;
    ctx.drawImage(baked.canvas, pad, pad, size - pad * 2, size - pad * 2);
  } else {
    const drawLayer = (key: string) => {
      if (!sprites.isReady(key)) return;
      const src = sprites.images[key];
      const sc = Math.min((size * 0.88) / src.width, (size * 0.88) / src.height);
      const dw = src.width * sc;
      const dh = src.height * sc;
      ctx.drawImage(src, (size - dw) * 0.5, (size - dh) * 0.5, dw, dh);
    };
    drawLayer(visual.key);
    if (visual.overlayKey) drawLayer(visual.overlayKey);
  }
  wrap.appendChild(c);
  return wrap;
}
