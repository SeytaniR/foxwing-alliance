import './ui/styles.css';
import './ui/menuStyles.css';
import { setLocale, t } from './i18n';
import { WORLD_CONFIG } from './data/balance';
import { AircraftBuild, createDefaultBuild } from './data/modules';
import { getHeroDef, HeroId } from './data/heroes';
import { getHeroSkills } from './data/skills';
import { getUltimateDef } from './data/ultimates';
import { PILOT_TREE } from './data/pilotTree';
import { FiniteWorldMap } from './core/worldGen';
import { GameSimulation } from './core/simulation';
import { LocalTransport } from './core/netAdapter';
import { deleteSlot, GameSettings, loadAllSaves, loadSettings, SAVE_SCHEMA_VERSION, SaveSlotData, saveSettings, saveSlot } from './storage/saveDb';
import { SpriteBank } from './render/spriteBaker';
import { PixiRenderer } from './render/pixiRenderer';
import { AudioEngine } from './render/audioEngine';
import { InputManager } from './input/inputManager';
import { MainMenu } from './ui/mainMenu';
import { LoadingScreen } from './ui/loadingScreen';
import { DEFAULT_ARC_LAYOUT, HudView } from './ui/hud';
import { HangarModal } from './ui/hangarModal';
import { SettingsModal } from './ui/settingsModal';
import { ControlEditor } from './ui/controlEditor';

declare const __GM_ENABLED__: boolean;

function pickAutoSaveSlot(saves: (SaveSlotData | null)[]): number {
  const emptyIdx = saves.findIndex((s) => s === null);
  if (emptyIdx >= 0) return emptyIdx;
  let oldestIdx = 0;
  let oldestTs = Infinity;
  for (let i = 0; i < saves.length; i++) {
    const ts = saves[i]?.updatedAt ?? Infinity;
    if (ts < oldestTs) { oldestTs = ts; oldestIdx = i; }
  }
  return oldestIdx;
}

async function bootstrap(): Promise<void> {
  const stage = document.getElementById('game-stage')!;
  const ui = document.getElementById('ui-layer')!;

  const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  document.body.classList.toggle('is-desktop', !isTouch);

  const settings: GameSettings = await loadSettings();
  setLocale(settings.locale);

  const sprites = new SpriteBank();
  const spritePreload = sprites.loadAll();
  const renderer = new PixiRenderer();
  const audio = new AudioEngine();
  audio.setEnabled(settings.audioOn);
  const input = new InputManager(stage, settings.keybinds);
  const transport = new LocalTransport();

  let sim: GameSimulation | null = null;
  let hud: HudView | null = null;
  let saves: (SaveSlotData | null)[] = await loadAllSaves();
  let activeSlot = 0;
  let modalEl: HTMLElement | null = null;
  let setupHangarEl: HTMLElement | null = null;
  let paused = false;
  let saveTimer = 0;
  let acc = 0;
  let lastNow = performance.now();

  const closeModal = () => { modalEl?.remove(); modalEl = null; paused = false; };
  const openModal = (el: HTMLElement) => { closeModal(); modalEl = el; paused = true; ui.appendChild(el); };

  const persistCurrent = () => {
    if (!sim) return;
    const data: SaveSlotData = {
      slot: activeSlot, schemaVersion: SAVE_SCHEMA_VERSION,
      heroId: sim.heroId, pilotLevel: sim.player.pilotLevel, pilotXp: sim.player.pilotXp,
      rivets: sim.player.rivets, playTimeSec: sim.player.playTimeSec, kills: sim.player.kills,
      posX: sim.player.x, posY: sim.player.y, worldSeed: sim.world.seed,
      build: sim.build, updatedAt: Date.now()
    };
    saves[activeSlot] = data;
    void saveSlot(data);
  };

  const openSettings = () => {
    openModal(new SettingsModal(settings, (next) => {
      setLocale(next.locale);
      audio.setEnabled(next.audioOn);
      input.setKeybinds(next.keybinds);
      hud?.setKeybinds(next.keybinds);
      hud?.refreshLabels();
      menu.refresh();
      void saveSettings(next);
    }, () => {
      openModal(new ControlEditor(settings.controlLayout, DEFAULT_ARC_LAYOUT, (layout) => {
        settings.controlLayout = layout;
        hud?.setLayout(layout);
        void saveSettings(settings);
      }, closeModal).el);
    }, closeModal).el);
  };

  const openHangar = () => {
    if (!sim) return;
    openModal(new HangarModal(sim.build, getHeroDef(sim.heroId), sprites, (nextBuild) => {
      sim?.applyBuild(nextBuild);
      persistCurrent();
      closeModal();
    }, closeModal, { mode: 'ingame' }).el);
  };

  const openPilot = () => {
    if (!sim) return;
    const hero = getHeroDef(sim.heroId);
    const bg = document.createElement('div');
    bg.className = 'fw-modal-bg';
    const card = document.createElement('div');
    card.className = 'fw-panel fw-modal';
    const [sk1, sk2] = getHeroSkills(sim.heroId);
    const eqUlt = getUltimateDef(sim.build.slots.ultimate);
    const renderSk = (lbl: string, sk: typeof sk1) => `<div class="fw-modal-skill-card"><img src="${sk.icon}" alt="${t(sk.nameKey)}" />
      <div class="fw-skill-body"><div class="fw-skill-head"><span class="fw-skill-key">${lbl}</span><span class="fw-skill-name">${t(sk.nameKey)}</span><span class="fw-skill-cd">${t(sk.tagKey)} · ${sk.cooldownSec}s</span></div>
      <div class="fw-skill-desc" style="-webkit-line-clamp:3">${t(sk.descKey)}</div></div></div>`;
    card.style.maxWidth = '560px';
    card.innerHTML = `<div class="fw-modal-head"><div class="fw-modal-title">${t('pilot.title')}</div><button type="button" class="fw-btn small" id="fw-p-close">${t('settings.close')}</button></div>
      <div style="display:flex;gap:12px;align-items:center"><div class="fw-pilot-modal-portrait"><img src="${hero.portrait}" alt="${t(hero.nameKey)}" /></div>
      <div><strong style="font-size:15px">${t(hero.nameKey)}</strong> · <span style="color:#ffd97a">${t(hero.roleKey)}</span>
      <div class="fw-subtitle" style="margin:2px 0">${t(hero.loreKey)}</div>
      <div style="font-size:11px;color:#9eff92">${t('pilot.level', { n: sim.player.pilotLevel })} · ${t('pilot.xp', { cur: sim.player.pilotXp, max: 100 + (sim.player.pilotLevel - 1) * 65 })}</div></div></div>
      <div class="fw-modal-skills-title">${t('pilot.skills_heading')}</div>
      <div class="fw-modal-skills">${renderSk('H1', sk1)}${renderSk('H2', sk2)}</div>
      <div class="fw-modal-skills-title">${t('pilot.ult_heading')}</div>
      <div class="fw-modal-skill-card"><img src="${eqUlt.icon}" alt="${t(eqUlt.nameKey)}" /><div class="fw-skill-body"><div class="fw-skill-head"><span class="fw-skill-key">${t('hud.special')}</span><span class="fw-skill-name">${t(eqUlt.nameKey)}</span><span class="fw-skill-cd">${t(eqUlt.tagKey)}</span></div><div class="fw-skill-desc" style="-webkit-line-clamp:3">${t(eqUlt.descKey)}</div></div></div>
      <div class="fw-subtitle" style="margin:0 0 2px">${t('pilot.skills_note')}</div>
      <div class="fw-slot-grid">${PILOT_TREE.map((n) => `<div class="fw-chip" style="border-color:#d6ae60"><div class="fw-chip-top"><span>${t(n.nameKey)}</span><span>0/${n.maxRank}</span></div><span class="fw-chip-tag">${t(n.descKey)}</span></div>`).join('')}</div>
      <div class="fw-subtitle" style="margin:2px 0 0">${t('pilot.soon')}</div>`;
    card.querySelector('#fw-p-close')?.addEventListener('click', closeModal);
    bg.appendChild(card);
    openModal(bg);
  };

  const launchGame = async (slot: number, heroId: HeroId, existing?: SaveSlotData, initialBuild?: AircraftBuild) => {
    setupHangarEl?.remove(); setupHangarEl = null;
    activeSlot = slot;
    ui.innerHTML = '';
    const loader = new LoadingScreen();
    ui.appendChild(loader.el);

    const world = new FiniteWorldMap(existing?.worldSeed ?? WORLD_CONFIG.fixedSeed);
    let spritePct = 0; let worldPct = 0;
    const syncPct = () => loader.setProgress(Math.round(spritePct * 0.4 + worldPct * 0.5 + 10));
    try {
      await Promise.all([
        spritePreload.then(() => { spritePct = 100; syncPct(); }),
        world.buildMacroMap((pct) => { worldPct = pct; syncPct(); })
      ]);
      if (!renderer.initialized) await renderer.init(stage, sprites);
    } catch (err) {
      console.error('Foxwing launch failed:', err);
      loader.setProgress(0);
      return;
    }

    sim = new GameSimulation(
      world, heroId, existing?.build ?? initialBuild ?? createDefaultBuild(),
      existing?.posX ?? 0, existing?.posY ?? 0,
      existing?.pilotLevel ?? 1, existing?.pilotXp ?? 0, existing?.kills ?? 0, existing?.playTimeSec ?? 0, existing?.rivets ?? 0
    );
    renderer.attachWorld(sim);
    ui.innerHTML = '';
    hud = new HudView(input, settings.controlLayout, settings.keybinds, { onOpenSettings: openSettings, onOpenHangar: openHangar, onOpenPilot: openPilot });
    ui.appendChild(hud.el);
    paused = false;
    persistCurrent();

    if (__GM_ENABLED__) {
      const mod = await import('./gm/gmPanel');
      mod.mountGmPanel(ui, () => sim, () => persistCurrent());
    }
  };

  const openSetupHangar = async (heroId: HeroId) => {
    await spritePreload;
    setupHangarEl?.remove();
    const hModal = new HangarModal(
      createDefaultBuild(),
      getHeroDef(heroId),
      sprites,
      (chosenBuild) => {
        const autoSlot = pickAutoSaveSlot(saves);
        void launchGame(autoSlot, heroId, undefined, chosenBuild);
      },
      () => { setupHangarEl?.remove(); setupHangarEl = null; },
      {
        mode: 'setup',
        onBack: () => { setupHangarEl?.remove(); setupHangarEl = null; menu.openPilotView(heroId); }
      }
    );
    setupHangarEl = hModal.el;
    ui.appendChild(hModal.el);
  };

  const menu = new MainMenu({
    onProceedToHangar: (heroId) => { void openSetupHangar(heroId); },
    onLoadGame: (data) => { void launchGame(data.slot, data.heroId, data); },
    onDeleteSave: async (slot) => { await deleteSlot(slot); saves = await loadAllSaves(); menu.setSaves(saves); },
    onOpenSettings: openSettings
  });
  menu.setSaves(saves);
  ui.appendChild(menu.el);

  const loop = (now: number) => {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
    lastNow = now;
    if (sim && hud && !paused) {
      acc += dt;
      while (acc >= WORLD_CONFIG.fixedDt) {
        const cmd = input.pollCommand();
        transport.sendCommand(cmd);
        sim.step(WORLD_CONFIG.fixedDt, transport.getLatest());
        acc -= WORLD_CONFIG.fixedDt;
      }
      for (const ev of sim.events) {
        if (ev.type === 'shake') renderer.addShake(ev.mag, ev.dur);
      }
      audio.handleEvents(sim.events);
      renderer.render(sim, dt);
      hud.update(dt, sim, renderer.terrain);
      saveTimer += dt;
      if (saveTimer > 8) { saveTimer = 0; persistCurrent(); }
      if (sim.player.hp <= 0 && !modalEl) {
        const bg = document.createElement('div');
        bg.className = 'fw-modal-bg';
        bg.innerHTML = `<div class="fw-panel fw-modal" style="max-width:320px;text-align:center"><div class="fw-modal-title">${t('hud.down')}</div><button type="button" class="fw-btn primary" id="fw-resp">${t('hud.respawn')}</button></div>`;
        bg.querySelector('#fw-resp')?.addEventListener('click', () => { sim?.respawn(); closeModal(); });
        openModal(bg);
      }
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

void bootstrap();
