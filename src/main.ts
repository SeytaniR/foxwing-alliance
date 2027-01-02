import './ui/styles.css';
import './ui/menuStyles.css';
import './ui/pilotTreeStyles.css';
import './ui/worldStyles.css';
import './ui/dockStyles.css';
import './ui/encounterStyles.css';
import './ui/itemsStyles.css';
import './ui/miningStyles.css';
import './ui/metaStyles.css'; import './ui/veilStyles.css'; import './ui/dossierStyles.css'; import './ui/dossierPlateStyles.css'; import './ui/dossierBookPages.css'; import './ui/teleportStyles.css';
import { setLocale } from './i18n';
import { WORLD_CONFIG } from './data/balance';
import { AircraftBuild, createDefaultBuild } from './data/modules';
import { getHeroDef, HeroId } from './data/heroes';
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
import { BaseHubModal } from './ui/baseHubModal';
import { InventoryModal } from './ui/inventoryModal';
import { PilotTreeModal } from './ui/pilotTreeModal';
import { WorldThreatModal } from './ui/worldModal';
import { createDeathModal } from './ui/deathModal';
import { createEncounterModal } from './ui/encounterModal';
import { createMiningOobModal, createMiningStationModal } from './ui/miningModal';
import { createIntroBriefingModal } from './ui/introBriefingModal';
import { createDossierModal } from './ui/dossierModal';
import { createTeleportModal } from './ui/teleportModal';
import { pollVeilModals } from './ui/veilModal';
import { exitVeilToBase } from './core/veilSystem';
import { failActiveMiningMission, returnToMissionArea } from './core/miningSystem';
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
  audio.setVolumes({ sfx: settings.sfxVolume, ambient: settings.ambientVolume, bgm: settings.bgmVolume });
  audio.setMenuContext();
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
      rivets: sim.player.rivets, talents: sim.talents, playTimeSec: sim.player.playTimeSec, kills: sim.player.kills,
      posX: sim.player.x, posY: sim.player.y, worldSeed: sim.world.seed,
      worldTier: sim.worldTier, clearedPoiIds: sim.pois.pois.filter((q) => q.cleared).map((q) => q.id),
      dayProgress: sim.weather.dayProgress, weather: sim.weather.weather,
      relationships: sim.relationships,
      inventory: sim.inventory,
      introSeen: sim.introSeen, enemyKills: sim.meta.kills, metaClaimed: sim.meta.claimed,
      dossierDiscovered: sim.dossier.discovered, dossierClaimed: sim.dossier.claimed,
      build: sim.build, updatedAt: Date.now()
    };
    saves[activeSlot] = data;
    void saveSlot(data);
  };

  const openSettings = () => {
    audio.playUi('click');
    openModal(new SettingsModal(settings, (next) => {
      setLocale(next.locale);
      audio.setEnabled(next.audioOn);
      audio.setVolumes({ sfx: next.sfxVolume, ambient: next.ambientVolume, bgm: next.bgmVolume });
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
    }, closeModal, () => audio.playTest()).el);
  };

  const openDockedHangar = () => {
    if (!sim) return;
    audio.playUi('click');
    openModal(new HangarModal(sim.build, getHeroDef(sim.heroId), sprites, (nextBuild) => {
      sim?.applyBuild(nextBuild);
      audio.playUi('equip');
      persistCurrent();
      closeModal();
    }, closeModal, { mode: 'ingame', talents: sim.talents, onBack: () => openHangar() }).el);
  };

  const openInventory = () => {
    if (!sim) return;
    openModal(new InventoryModal(sim, () => { sim?.toggleRecall(); closeModal(); }, closeModal).el);
  };

  const openHangar = () => {
    if (!sim) return;
    const dock = sim.getDockContext();
    if (dock.kind === 'base') {
      openModal(new BaseHubModal(sim, sprites, 'base', openDockedHangar, openInventory, openTeleport, persistCurrent, closeModal).el);
    } else if (dock.kind === 'outpost') {
      openModal(new BaseHubModal(sim, sprites, 'outpost', openDockedHangar, openInventory, openTeleport, persistCurrent, closeModal).el);
    } else {
      openInventory();
    }
  };

  const openPilot = () => { if (sim) openModal(new PilotTreeModal(sim, () => persistCurrent(), closeModal).el); };
  const openWorld = () => { if (sim) openModal(new WorldThreatModal(sim, () => persistCurrent(), closeModal).el); };
  const openDossier = () => { if (!sim) return; audio.playUi('click'); openModal(createDossierModal(sim, sprites, () => { persistCurrent(); if (sim) hud?.update(0, sim, renderer.terrain); }, closeModal)); };
  const openTeleport = () => { if (!sim) return; audio.playUi('click'); openModal(createTeleportModal(sim, () => { persistCurrent(); if (sim) hud?.update(0, sim, renderer.terrain); }, closeModal)); };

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
      existing?.pilotLevel ?? 1, existing?.pilotXp ?? 0, existing?.kills ?? 0, existing?.playTimeSec ?? 0,
      existing?.rivets ?? 0, existing?.talents ?? {}, existing?.worldTier ?? 1, existing?.clearedPoiIds ?? [],
      existing?.dayProgress ?? 0.35, existing?.weather ?? 'clear', existing?.relationships ?? {}, existing?.inventory,
      { kills: existing?.enemyKills, claimed: existing?.metaClaimed, introSeen: existing ? (existing.introSeen ?? true) : false, dossierDiscovered: existing?.dossierDiscovered, dossierClaimed: existing?.dossierClaimed }
    );
    renderer.attachWorld(sim);
    ui.innerHTML = '';
    hud = new HudView(input, settings.controlLayout, settings.keybinds, { onOpenSettings: openSettings, onOpenHangar: openHangar, onOpenPilot: openPilot, onOpenWorld: openWorld, onOpenDossier: openDossier, onOpenTeleport: openTeleport, onExitVeil: () => { if (sim) { exitVeilToBase(sim); persistCurrent(); } }, onTriggerRecall: () => { sim?.toggleRecall(); }, onInteractEncounter: (gid) => { if (sim) openModal(createEncounterModal(sim, gid, closeModal, persistCurrent)); }, onInteractMining: () => { if (sim) openModal(createMiningStationModal(sim, closeModal, persistCurrent)); }, onUseWeld: () => { if (sim?.useWeldKit()) persistCurrent(); }, onCycleAmmo: () => { sim?.cycleAmmo(); persistCurrent(); } });
    ui.appendChild(hud.el);
    renderer.render(sim, 0.016);
    hud.update(0.016, sim, renderer.terrain);
    if (!sim.introSeen) {
      openModal(createIntroBriefingModal(heroId, () => {
        if (sim) sim.introSeen = true;
        audio.playUi('click');
        persistCurrent();
        closeModal();
      }));
    } else {
      paused = false;
    }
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
      if (sim.mining.oobPromptNeeded && !modalEl) {
        sim.mining.oobPromptNeeded = false;
        openModal(createMiningOobModal(() => { if (sim) returnToMissionArea(sim); closeModal(); }, () => { if (sim) failActiveMiningMission(sim, 'mining.failed_left'); persistCurrent(); closeModal(); }));
      }
      pollVeilModals(sim, !!modalEl, openModal, closeModal, persistCurrent, () => audio.playUi('click'));
      if (!sim.veil.active && sim.player.hp <= 0 && sim.player.deathExploded && sim.player.deathTimer <= 0 && !modalEl) {
        openModal(createDeathModal(sim, () => { sim?.respawn(); persistCurrent(); closeModal(); }));
      }
    } else if (sim && sim.events.length > 0) audio.handleEvents(sim.events);
    audio.updateContinuous(sim, paused || !!modalEl);
    requestAnimationFrame(loop);
  };
  window.addEventListener('keydown', (e: KeyboardEvent) => { if (e.code === 'KeyF' && sim && hud && !paused && !modalEl && sim.player.hp > 0 && sim.useWeldKit()) persistCurrent(); });
  requestAnimationFrame(loop);
}
void bootstrap();
