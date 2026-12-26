/**
 * Full-bleed animated dieselpunk sky-archipelago banner backdrop for the Main Menu.
 * Uses a lightweight WebP illustration with slow Ken Burns drift, layered cloud bands,
 * golden embers, and patrolling SVG biplane silhouettes leaving subtle contrails.
 */
export function createMenuBanner(): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = 'fw-banner-bg';

  const img = document.createElement('div');
  img.className = 'fw-banner-img';
  img.style.backgroundImage = "url('assets/ui/menu_banner.webp')";

  const vignette = document.createElement('div');
  vignette.className = 'fw-banner-vignette';

  const clouds = document.createElement('div');
  clouds.className = 'fw-banner-clouds';
  clouds.innerHTML = `<div class="fw-cloud c1"></div><div class="fw-cloud c2"></div><div class="fw-cloud c3"></div>`;

  const planes = document.createElement('div');
  planes.className = 'fw-banner-planes';
  const planeSvg = `<svg viewBox="0 0 64 28" width="100%" height="100%" aria-hidden="true">
    <path d="M2 14h24M44 10l10-6 2 2-6 8 6 8-2 2-10-6z" fill="currentColor" opacity="0.9"/>
    <path d="M16 12h36c6 0 10 2 10 2s-4 2-10 2H16l-6-2 6-2z" fill="currentColor"/>
    <rect x="30" y="3" width="6" height="22" rx="2" fill="currentColor"/>
    <line x1="60" y1="8" x2="60" y2="20" stroke="#ffe4a0" stroke-width="2" opacity="0.8"/>
  </svg>`;
  for (let i = 1; i <= 3; i++) {
    const p = document.createElement('div');
    p.className = `fw-patrol p${i}`;
    p.innerHTML = `<span class="fw-contrail"></span>${planeSvg}`;
    planes.appendChild(p);
  }

  const embers = document.createElement('div');
  embers.className = 'fw-banner-embers';
  for (let i = 0; i < 14; i++) {
    const e = document.createElement('span');
    e.className = 'fw-ember';
    e.style.left = `${(i * 7.3 + 4) % 96}%`;
    e.style.animationDelay = `${(i * 0.9) % 8}s`;
    e.style.animationDuration = `${7 + (i % 5) * 2}s`;
    embers.appendChild(e);
  }

  wrap.append(img, clouds, planes, embers, vignette);
  return wrap;
}
