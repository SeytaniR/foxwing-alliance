import { t } from '../i18n';
import type { PlayerState } from './simTypes';
import type { SimCallbacks } from './enemyHelpers';
import type { PoiSystemState } from './poiSystem';

export interface DockContext {
  kind: 'none' | 'base' | 'outpost';
  label: string;
  poiId: string | null;
}

export interface RecallState {
  active: boolean;
  timer: number;
  duration: number;
}

export function createRecallState(): RecallState {
  return { active: false, timer: 0, duration: 3.0 };
}

export function getDockContext(player: PlayerState, pois: PoiSystemState): DockContext {
  if (Math.hypot(player.x, player.y) < 380) {
    return { kind: 'base', label: t('zone.safe'), poiId: null };
  }
  for (let i = 0; i < pois.pois.length; i++) {
    const q = pois.pois[i];
    if (q.cleared && Math.hypot(player.x - q.x, player.y - q.y) < Math.max(240, q.radius * 0.65)) {
      return { kind: 'outpost', label: t(`poi.${q.kind}`), poiId: q.id };
    }
  }
  return { kind: 'none', label: '', poiId: null };
}

export function toggleRecall(recall: RecallState, player: PlayerState, cb: SimCallbacks): boolean {
  if (recall.active) {
    recall.active = false;
    recall.timer = 0;
    cb.spawnFloat(player.x, player.y - 38, t('dock.recall_cancel'), '#ffd478');
    return false;
  }
  if (Math.hypot(player.x, player.y) < 380 || player.hp <= 0) return false;
  recall.active = true;
  recall.timer = 0;
  cb.spawnFloat(player.x, player.y - 40, t('dock.recall_start'), '#68f0ff');
  cb.emitEvent({ type: 'skill_fx', fx: 'tactical' });
  return true;
}

export function interruptRecall(recall: RecallState, player: PlayerState, cb: SimCallbacks): void {
  if (!recall.active) return;
  recall.active = false;
  recall.timer = 0;
  cb.spawnFloat(player.x, player.y - 40, t('dock.recall_broken'), '#ff7070');
}

export function updateRecall(
  dt: number,
  recall: RecallState,
  player: PlayerState,
  cb: SimCallbacks,
  onComplete: () => void
): void {
  if (!recall.active) return;
  if (player.hp <= 0) {
    recall.active = false;
    recall.timer = 0;
    return;
  }
  recall.timer += dt;
  if (Math.random() < 0.25) {
    const a = Math.random() * Math.PI * 2;
    cb.spawnParticle(
      'spark',
      player.x + Math.cos(a) * 58,
      player.y + Math.sin(a) * 58,
      -Math.cos(a) * 90,
      -Math.sin(a) * 90,
      2.8,
      '#68f8ff',
      0.34
    );
  }
  if (recall.timer >= recall.duration) {
    recall.active = false;
    recall.timer = 0;
    onComplete();
  }
}
