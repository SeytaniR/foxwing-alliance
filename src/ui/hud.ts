import { getLocale, t } from '../i18n';
import type { GameSimulation } from '../core/simulation';
import type { TerrainLayer } from '../render/terrainLayer';
import type { InputManager } from '../input/inputManager';
import type { ControlPosition, KeyBinds } from '../storage/saveDb';
import { getHeroDef, type HeroId } from '../data/heroes';
import { getHeroSkills } from '../data/skills';
import { DEFAULT_ULTIMATE_ID, getUltimateDef } from '../data/ultimates';
import { pilotXpForNextLevel } from '../data/balance';
import { getAvailableTalentPoints } from '../data/pilotTree';
import { Minimap } from './minimap';
import { updateEncounterHud, updateFlightGearHud, updateMiningPromptHud, updateWorldAndBannerHud, type EncounterHudState, type WorldBannerState } from './hudBannerHelper';
import { VeilHudOverlay } from './veilHud';

declare const __APP_VERSION__: string;

export const DEFAULT_ARC_LAYOUT: Record<string, ControlPosition> = { boost: { x: 91, y: 86, scale: 1 }, dash: { x: 80, y: 89, scale: 1 }, special: { x: 91, y: 70, scale: 1 }, skill1: { x: 81, y: 75, scale: 1 }, skill2: { x: 72, y: 87, scale: 1 } };
export const PORTRAIT_ARC_LAYOUT: Record<string, ControlPosition> = { boost: { x: 88, y: 90, scale: 1 }, special: { x: 88, y: 77, scale: 1 }, dash: { x: 70, y: 91, scale: 1 }, skill1: { x: 72, y: 80, scale: 1 }, skill2: { x: 54, y: 91, scale: 1 } };

export class HudView {
  readonly el = document.createElement('div');
  private readonly minimap = new Minimap(96);
  private readonly veilHud: VeilHudOverlay;
  private readonly coords = document.createElement('div');
  private readonly zoneBtn = document.createElement('button');
  private readonly weatherPill = document.createElement('div');
  private readonly poiBanner = document.createElement('div');
  private readonly zoneToast = document.createElement('div');
  private readonly borderWarn = document.createElement('div');
  private readonly pilotChip = document.createElement('button'); private readonly hangarBtn = document.createElement('button');
  private readonly recallBtn = document.createElement('button'); private readonly dossierBtn = document.createElement('button');
  private readonly teleportBtn = document.createElement('button'); private readonly weldBtn = document.createElement('button');
  private readonly ammoBtn = document.createElement('button'); private readonly squadStrip = document.createElement('div');
  private readonly encounterBtn = document.createElement('button'); private readonly miningBtn = document.createElement('button');
  private readonly gearBtn = document.createElement('button');
  private readonly btns = new Map<string, HTMLButtonElement>();
  private readonly joyEl = document.createElement('div');
  private readonly joyKnob = document.createElement('div');
  private customLayout: Record<string, ControlPosition>;
  private keybinds: KeyBinds;
  private lastChipKey = '';
  private readonly wbState: WorldBannerState = { lastZoneKey: '', lastWeatherKey: '', lastWeather: '', lastDockKey: '', lastDossierKey: '', lastPoiKey: '', lastRing: -1, toastTimer: 0 };
  private readonly encState: EncounterHudState = { lastPromptKey: '', lastSquadKey: '', activeGroupId: 0 };
  private readonly gearState = { lastGearKey: '' };
  private readonly miningState = { lastMiningKey: '' };
  private activeHeroId: HeroId | null = null;
  private activeUltimateId: string | null = null;

  constructor(
    private readonly input: InputManager,
    layout: Record<string, ControlPosition>,
    keybinds: KeyBinds,
    private readonly cbs: { onOpenSettings(): void; onOpenHangar(): void; onOpenPilot(): void; onOpenWorld(): void; onOpenDossier(): void; onOpenTeleport(): void; onExitVeil(): void; onTriggerRecall(): void; onInteractEncounter(groupId: number): void; onInteractMining(): void; onUseWeld(): void; onCycleAmmo(): void }
  ) {
    this.customLayout = { ...layout };
    this.keybinds = { ...keybinds };
    this.veilHud = new VeilHudOverlay(() => this.cbs.onExitVeil());
    this.el.style.cssText = 'position:fixed;inset:0;pointer-events:none;';
    this.build();
    window.addEventListener('resize', () => this.applyPositions());
  }

  setLayout(layout: Record<string, ControlPosition>): void {
    this.customLayout = { ...layout };
    this.applyPositions();
  }

  setKeybinds(kb: KeyBinds): void {
    this.keybinds = { ...kb };
    this.refreshLabels();
  }

  private fmtKey(code: string): string {
    return code.replace('Key', '').replace('ShiftLeft', 'SHF').replace('Space', 'SPC');
  }

  private build(): void {
    // Top-left: Pilot portrait, name, level, XP bar, Rebites + compact Hangar button
    const tl = document.createElement('div');
    tl.className = 'fw-hud-tl';
    this.pilotChip.type = 'button';
    this.pilotChip.className = 'fw-panel fw-pilot-hud';
    this.pilotChip.addEventListener('click', () => this.cbs.onOpenPilot());

    const tlActions = document.createElement('div');
    tlActions.className = 'fw-hud-tl-actions';
    this.hangarBtn.type = 'button';
    this.hangarBtn.className = 'fw-btn small fw-hud-hangar';
    this.hangarBtn.textContent = t('dock.btn_base');
    this.hangarBtn.addEventListener('click', () => this.cbs.onOpenHangar());
    this.recallBtn.type = 'button';
    this.recallBtn.className = 'fw-btn small fw-hud-recall';
    this.recallBtn.textContent = t('dock.btn_recall');
    this.recallBtn.style.display = 'none';
    this.recallBtn.addEventListener('click', () => this.cbs.onTriggerRecall());
    this.dossierBtn.type = 'button'; this.dossierBtn.className = 'fw-btn small fw-hud-dossier'; this.dossierBtn.textContent = t('dossier.hud_btn');
    this.dossierBtn.addEventListener('click', () => this.cbs.onOpenDossier());
    this.teleportBtn.type = 'button'; this.teleportBtn.className = 'fw-btn small fw-hud-teleport'; this.teleportBtn.textContent = t('teleport.btn_hud');
    this.teleportBtn.addEventListener('click', () => this.cbs.onOpenTeleport());
    tlActions.append(this.hangarBtn, this.dossierBtn, this.teleportBtn, this.recallBtn);
    const gearStrip = document.createElement('div'); gearStrip.className = 'fw-flight-gear';
    this.weldBtn.type = 'button'; this.ammoBtn.type = 'button';
    this.weldBtn.addEventListener('click', (e) => { e.stopPropagation(); this.cbs.onUseWeld(); });
    this.ammoBtn.addEventListener('click', (e) => { e.stopPropagation(); this.cbs.onCycleAmmo(); });
    gearStrip.append(this.weldBtn, this.ammoBtn);
    this.squadStrip.className = 'fw-squad-strip';
    tl.append(this.pilotChip, tlActions, gearStrip, this.squadStrip);
    this.encounterBtn.type = 'button'; this.encounterBtn.className = 'fw-enc-prompt';
    this.encounterBtn.addEventListener('click', (e) => { e.stopPropagation(); if (this.encState.activeGroupId > 0) this.cbs.onInteractEncounter(this.encState.activeGroupId); });
    this.miningBtn.type = 'button'; this.miningBtn.className = 'fw-mining-prompt';
    this.miningBtn.addEventListener('click', (e) => { e.stopPropagation(); this.cbs.onInteractMining(); });

    // Top-right: Minimap + Settings gear pinned to top-right corner + coords + zone pill below
    const tr = document.createElement('div');
    tr.className = 'fw-hud-tr';
    const mapWrap = document.createElement('div');
    mapWrap.className = 'fw-minimap-wrap';
    const ring = document.createElement('div');
    ring.className = 'fw-minimap-ring';
    ring.appendChild(this.minimap.canvas);
    this.gearBtn.type = 'button';
    this.gearBtn.className = 'fw-btn fw-map-gear';
    this.gearBtn.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3.2"/><path d="M12 2.5v2.4M12 19.1v2.4M2.5 12h2.4M19.1 12h2.4M5.3 5.3l1.7 1.7M17 17l1.7 1.7M18.7 5.3L17 7M7 17l-1.7 1.7"/></svg>';
    this.gearBtn.setAttribute('aria-label', t('settings.title'));
    this.gearBtn.addEventListener('click', () => this.cbs.onOpenSettings());
    mapWrap.append(ring, this.gearBtn);

    this.coords.className = 'fw-coords';
    this.coords.textContent = '0E 0N';
    this.zoneBtn.type = 'button';
    this.zoneBtn.className = 'fw-zone-pill';
    this.zoneBtn.addEventListener('click', () => this.cbs.onOpenWorld());
    this.weatherPill.className = 'fw-weather-pill';
    tr.append(mapWrap, this.coords, this.zoneBtn, this.weatherPill);

    this.poiBanner.className = 'fw-poi-banner';
    this.zoneToast.className = 'fw-zone-toast';
    this.borderWarn.className = 'fw-border-warn';
    this.borderWarn.textContent = t('hud.border_warn');

    // Bottom-left: virtual joystick (hidden on desktop via CSS)
    this.joyEl.className = 'fw-joy';
    this.joyKnob.className = 'fw-joy-knob';
    this.joyEl.appendChild(this.joyKnob);
    this.bindJoystick();

    // Bottom-right: Arc buttons (Boost, Dash, Special, H1, H2) — visible on mobile & desktop!
    const defs: Array<{ id: keyof KeyBinds; cls: string; key: string }> = [
      { id: 'boost', cls: 'boost', key: 'hud.boost' },
      { id: 'dash', cls: 'dash', key: 'hud.dash' },
      { id: 'special', cls: 'special', key: 'hud.special' },
      { id: 'skill1', cls: 'skill', key: 'hud.skill1' },
      { id: 'skill2', cls: 'skill', key: 'hud.skill2' }
    ];
    for (const d of defs) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `fw-act-btn ${d.cls}`;
      b.dataset.labelKey = d.key;
      b.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); this.input.setAction(d.id, true); });
      const up = () => this.input.setAction(d.id, false);
      b.addEventListener('pointerup', up);
      b.addEventListener('pointercancel', up);
      b.addEventListener('pointerleave', up);
      this.btns.set(d.id, b);
      this.el.appendChild(b);
    }

    this.el.append(tl, tr, this.veilHud.el, this.encounterBtn, this.miningBtn, this.poiBanner, this.zoneToast, this.borderWarn, this.joyEl);
    this.applyPositions();
    this.refreshLabels();
  }

  private applyPositions(): void {
    const base = window.innerWidth < 640 ? PORTRAIT_ARC_LAYOUT : DEFAULT_ARC_LAYOUT;
    const active = { ...base, ...this.customLayout };
    for (const [id, b] of this.btns) {
      const p = active[id] ?? base[id];
      b.style.left = `${p.x}%`;
      b.style.top = `${p.y}%`;
      b.style.transform = `translate(-50%,-50%) scale(${p.scale})`;
    }
  }

  refreshLabels(): void {
    const skills = this.activeHeroId ? getHeroSkills(this.activeHeroId) : null;
    const ult = getUltimateDef(this.activeUltimateId ?? DEFAULT_ULTIMATE_ID);
    for (const [id, b] of this.btns) {
      const k = this.fmtKey(this.keybinds[id as keyof KeyBinds]);
      if (id === 'skill1' && skills) {
        b.innerHTML = `<img class="fw-skill-btn-icon" src="${skills[0].icon}" alt="${t(skills[0].nameKey)}" /><span class="fw-cd-badge"></span><span class="fw-act-key">${k}</span>`;
        b.title = t(skills[0].nameKey);
      } else if (id === 'skill2' && skills) {
        b.innerHTML = `<img class="fw-skill-btn-icon" src="${skills[1].icon}" alt="${t(skills[1].nameKey)}" /><span class="fw-cd-badge"></span><span class="fw-act-key">${k}</span>`;
        b.title = t(skills[1].nameKey);
      } else if (id === 'special') {
        b.innerHTML = `<img class="fw-skill-btn-icon" src="${ult.icon}" alt="${t(ult.nameKey)}" /><span class="fw-sp-pct"></span><span class="fw-act-key">${k}</span>`;
        b.title = t(ult.nameKey);
      } else {
        const lbl = t(b.dataset.labelKey || '');
        b.innerHTML = `<span>${lbl}</span><span class="fw-act-key">${k}</span>`;
      }
    }
    this.borderWarn.textContent = t('hud.border_warn');
    this.hangarBtn.textContent = t('hud.hangar');
    this.gearBtn.setAttribute('aria-label', t('settings.title'));
    this.lastChipKey = ''; this.wbState.lastZoneKey = ''; this.wbState.lastWeatherKey = ''; this.wbState.lastDockKey = ''; this.wbState.lastDossierKey = ''; this.wbState.lastPoiKey = ''; this.miningState.lastMiningKey = '';
  }

  private bindJoystick(): void {
    let pid: number | null = null;
    const maxR = 42;
    const move = (e: PointerEvent) => {
      if (e.pointerId !== pid) return;
      const r = this.joyEl.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width * 0.5);
      const dy = e.clientY - (r.top + r.height * 0.5);
      const dist = Math.hypot(dx, dy) || 1;
      const clamped = Math.min(maxR, dist);
      this.joyKnob.style.transform = `translate(calc(-50% + ${(dx / dist) * clamped}px), calc(-50% + ${(dy / dist) * clamped}px))`;
      this.input.setJoystick(true, dx / dist, dy / dist, clamped / maxR);
    };
    this.joyEl.addEventListener('pointerdown', (e) => {
      e.stopPropagation(); e.preventDefault();
      pid = e.pointerId;
      this.joyEl.setPointerCapture(pid);
      move(e);
    });
    this.joyEl.addEventListener('pointermove', move);
    const end = () => {
      pid = null;
      this.joyKnob.style.transform = 'translate(-50%,-50%)';
      this.input.setJoystick(false, 0, 0, 0);
    };
    this.joyEl.addEventListener('pointerup', end);
    this.joyEl.addEventListener('pointercancel', end);
  }

  update(dt: number, sim: GameSimulation, terrain?: TerrainLayer): void {
    const p = sim.player;
    this.coords.textContent = `${Math.round(p.x / 10)}E ${Math.round(-p.y / 10)}N`;
    this.borderWarn.classList.toggle('visible', p.borderWarn);
    this.el.classList.toggle('fw-in-veil', sim.veil.active);
    updateWorldAndBannerHud(sim, dt, { zoneBtn: this.zoneBtn, weatherPill: this.weatherPill, hangarBtn: this.hangarBtn, recallBtn: this.recallBtn, dossierBtn: this.dossierBtn, teleportBtn: this.teleportBtn, zoneToast: this.zoneToast, poiBanner: this.poiBanner }, this.wbState);
    this.veilHud.update(sim);
    updateEncounterHud(sim, this.encounterBtn, this.squadStrip, this.encState);
    updateMiningPromptHud(sim, this.miningBtn, this.miningState);
    updateFlightGearHud(sim, this.weldBtn, this.ammoBtn, this.gearState);
    const hero = getHeroDef(sim.heroId);
    const ultId = sim.build.slots.ultimate ?? DEFAULT_ULTIMATE_ID;
    if (this.activeHeroId !== hero.id || this.activeUltimateId !== ultId) {
      this.activeHeroId = hero.id;
      this.activeUltimateId = ultId;
      this.refreshLabels();
    }
    const availPts = getAvailableTalentPoints(p.pilotLevel, sim.talents);
    const chipKey = `${hero.id}:${p.pilotLevel}:${p.pilotXp}:${p.rivets}:${availPts}:${getLocale()}`;
    if (this.lastChipKey !== chipKey) {
      this.lastChipKey = chipKey;
      const xpReq = pilotXpForNextLevel(p.pilotLevel);
      const xpPct = Math.max(0, Math.min(100, (p.pilotXp / xpReq) * 100));
      const alertHtml = availPts > 0 ? `<span class="fw-pilot-alert" title="${t('tree.alert_tip', { n: availPts })}">!</span>` : '';
      this.pilotChip.innerHTML = `${alertHtml}<div class="fw-pilot-hud-avatar"><img src="${hero.portrait}" alt="${t(hero.nameKey)}" /></div>
        <div class="fw-pilot-hud-info">
          <div class="fw-pilot-hud-top"><span class="fw-pilot-hud-name">${t(hero.nameKey)}</span><span class="fw-pilot-hud-lvl">${t('hud.lvl_short', { n: p.pilotLevel })}</span></div>
          <div class="fw-xp-row"><div class="fw-xp-track"><div class="fw-xp-fill" style="width:${xpPct.toFixed(1)}%"></div></div><span class="fw-xp-txt">${p.pilotXp}/${xpReq}</span></div>
          <div class="fw-rivet-row"><img src="assets/ui/rivet_icon.png?v=${__APP_VERSION__}" alt="${t('hud.rivets')}" /><strong>${p.rivets}</strong><span class="fw-rivet-lbl">${t('hud.rivets')}</span></div>
        </div>`;
    }

    this.btns.get('dash')?.classList.toggle('cd', p.dashCooldown > 0);
    const spBtn = this.btns.get('special');
    if (spBtn) {
      const ready = p.special >= 100;
      spBtn.classList.toggle('ready', ready);
      const pctEl = spBtn.querySelector('.fw-sp-pct');
      if (pctEl) {
        const txt = ready ? '' : `${Math.floor(p.special)}%`;
        if (pctEl.textContent !== txt) pctEl.textContent = txt;
      }
    }
    for (const [id, cd] of [['skill1', p.skill1Cd], ['skill2', p.skill2Cd]] as const) {
      const btn = this.btns.get(id);
      if (!btn) continue;
      btn.classList.toggle('cd', cd > 0);
      const badge = btn.querySelector('.fw-cd-badge');
      if (badge) {
        const txt = cd > 0 ? `${Math.ceil(cd)}s` : '';
        if (badge.textContent !== txt) badge.textContent = txt;
      }
    }
    this.minimap.update(dt, sim, terrain);
  }
}
