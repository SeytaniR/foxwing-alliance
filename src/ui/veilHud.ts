import type { GameSimulation } from '../core/simulation';
import { CLAN_META } from '../core/encounterTypes';
import { getHeroDef, HERO_SPECIES } from '../data/heroes';
import { ENEMY_ARCHETYPES } from '../data/enemies';
import { GLOBAL_BOSS_DURATION } from '../core/veilTypes';
import { t } from '../i18n';

function fmtClock(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function fmtDmg(n: number): string {
  return n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(Math.round(n));
}

/** Compact live HUD bar shown ONLY while inside "O Véu" (Tournament or Global Boss). */
export class VeilHudOverlay {
  readonly el = document.createElement('div');
  private readonly exitBtn = document.createElement('button');
  private readonly info = document.createElement('div');
  private lastKey = '';

  constructor(onExit: () => void) {
    this.el.className = 'fw-veil-hud';
    this.info.className = 'fw-veil-hud-info';
    this.exitBtn.type = 'button';
    this.exitBtn.className = 'fw-btn small fw-veil-exit';
    this.exitBtn.textContent = t('veil.exit_btn');
    this.exitBtn.addEventListener('click', (e) => { e.stopPropagation(); onExit(); });
    this.el.append(this.info, this.exitBtn);
  }

  update(sim: GameSimulation): void {
    const v = sim.veil;
    const show = v.active && v.stage !== 'ended' && v.stage !== 'entering' && v.stage !== 'warping';
    this.el.classList.toggle('visible', show);
    if (!show) return;

    const pSp = getHeroDef(sim.heroId).species;
    let html = '';
    if (v.mode === 'global_boss') {
      const rem = fmtClock(GLOBAL_BOSS_DURATION - v.matchTime);
      const boss = sim.enemyPool.items.find((o) => o.active && o.id === v.bossId);
      const bName = v.bossKind ? t(ENEMY_ARCHETYPES[v.bossKind].nameKey) : 'Boss';
      const bPct = boss ? Math.max(0, Math.min(100, (boss.hp / Math.max(1, boss.maxHp)) * 100)) : 0;
      const pilots = [
        { name: t(getHeroDef(sim.heroId).nameKey).split(' ')[0], sp: pSp, dmg: v.playerDamage, me: true },
        ...v.fighters.map((f) => ({ name: t(getHeroDef(f.heroId).nameKey).split(' ')[0], sp: f.species, dmg: f.damageDealt, me: false }))
      ].sort((a, b) => b.dmg - a.dmg);
      const cMap = new Map<string, number>();
      for (const sp of HERO_SPECIES) cMap.set(sp, 0);
      for (const p of pilots) cMap.set(p.sp, (cMap.get(p.sp) ?? 0) + p.dmg);
      const topClan = [...cMap.entries()].sort((a, b) => b[1] - a[1])[0];
      const top3 = pilots.slice(0, 3).map((x, i) => `<span class="fw-veil-rk${x.me ? ' me' : ''}">#${i + 1} ${x.name} ${fmtDmg(x.dmg)}</span>`).join('');
      const key = `gb:${rem}:${Math.round(bPct)}:${top3}:${topClan[0]}`;
      if (this.lastKey === key) return;
      this.lastKey = key;
      html = `
        <div class="fw-veil-row"><strong>${t('veil.hud_boss', { name: bName })}</strong><span class="fw-veil-clock">${rem}</span></div>
        <div class="fw-veil-hpbar"><i style="width:${bPct.toFixed(1)}%"></i></div>
        <div class="fw-veil-ranks">${top3}<span class="fw-veil-clan" style="color:${CLAN_META[topClan[0] as keyof typeof CLAN_META].color}">#1 ${t(`clan.${topClan[0]}`)}</span></div>`;
    } else {
      const aliveClans = new Set<string>();
      if (v.playerAlive) aliveClans.add(pSp);
      for (const f of v.fighters) if (f.alive) aliveClans.add(f.species);
      const alivePilots = (v.playerAlive ? 1 : 0) + v.fighters.filter((f) => f.alive).length;
      const modeLbl = v.mode === 'clan_vs_clan'
        ? t(v.phase === 2 ? 'veil.hud_cvc_p2' : 'veil.hud_cvc_p1')
        : t('veil.hud_ffa');
      const countLbl = v.mode === 'clan_vs_clan'
        ? t('veil.hud_clans_left', { c: aliveClans.size, p: alivePilots })
        : t('veil.hud_pilots_left', { p: alivePilots });
      const stormTxt = v.matchTime < v.stormDelay
        ? t('veil.hud_storm_in', { s: Math.ceil(v.stormDelay - v.matchTime) })
        : t('veil.hud_storm_r', { r: Math.round(v.stormRadius / 10) });
      const key = `${modeLbl}:${countLbl}:${stormTxt}:${v.stage}`;
      if (this.lastKey === key) return;
      this.lastKey = key;
      html = `
        <div class="fw-veil-row"><strong>${modeLbl}</strong><span>${countLbl}</span></div>
        <div class="fw-veil-row sub"><span class="fw-veil-storm">${stormTxt}</span><span>10× HP · ${t('veil.free_tag')}</span></div>`;
    }
    this.info.innerHTML = html;
  }
}

/** Draws the inverted Veil radar inside the top-right minimap during active matches. */
export function drawVeilMinimap(ctx: CanvasRenderingContext2D, w: number, sim: GameSimulation): void {
  const v = sim.veil;
  const cx = w * 0.5; const cy = w * 0.5;
  const scale = (w * 0.46) / v.arenaRadius;
  const pSp = getHeroDef(sim.heroId).species;

  ctx.clearRect(0, 0, w, w);
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, cx, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = '#140a2e'; ctx.fillRect(0, 0, w, w);

  if (v.mode !== 'global_boss') {
    ctx.fillStyle = 'rgba(42,208,74,0.22)'; ctx.fillRect(0, 0, w, w);
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, v.stormRadius * scale, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = '#140a2e'; ctx.fillRect(0, 0, w, w); ctx.restore();
    ctx.strokeStyle = '#62ff58'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(cx, cy, v.stormRadius * scale, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(180,128,255,0.45)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(cx, cy, v.arenaRadius * scale, 0, Math.PI * 2); ctx.stroke();

  for (const f of v.fighters) {
    if (!f.alive) continue;
    const isAlly = v.mode === 'global_boss' || (v.mode === 'clan_vs_clan' && f.species === pSp);
    ctx.fillStyle = isAlly ? '#58ffd2' : CLAN_META[f.species].color;
    ctx.beginPath(); ctx.arc(cx + f.x * scale, cy + f.y * scale, 2.7, 0, Math.PI * 2); ctx.fill();
  }
  if (v.mode === 'global_boss') {
    const b = sim.enemyPool.items.find((o) => o.active && o.id === v.bossId);
    if (b) { ctx.fillStyle = '#ffd84c'; ctx.strokeStyle = '#ff5244'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(cx + b.x * scale, cy + b.y * scale, 5.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
  }
  if (v.playerAlive) {
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#ff5244'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(cx + sim.player.x * scale, cy + sim.player.y * scale, 3.6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}
