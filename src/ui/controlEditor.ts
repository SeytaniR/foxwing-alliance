import { t } from '../i18n';
import type { ControlPosition } from '../storage/saveDb';

export class ControlEditor {
  readonly el = document.createElement('div');
  private selectedId: string | null = null;
  private layout: Record<string, ControlPosition>;
  private readonly handles = new Map<string, HTMLDivElement>();

  constructor(
    current: Record<string, ControlPosition>,
    private readonly defaults: Record<string, ControlPosition>,
    private readonly onSave: (layout: Record<string, ControlPosition>) => void,
    private readonly onClose: () => void
  ) {
    this.layout = { ...defaults };
    for (const k of Object.keys(current)) this.layout[k] = { ...current[k] };
    this.el.className = 'fw-modal-bg';
    this.el.style.background = 'rgba(6, 12, 18, 0.55)';
    this.render();
  }

  private render(): void {
    this.el.innerHTML = '';
    const bar = document.createElement('div');
    bar.className = 'fw-panel';
    bar.style.cssText = 'position:fixed;top:14px;left:50%;transform:translateX(-50%);padding:10px 14px;display:flex;flex-wrap:wrap;align-items:center;gap:8px;z-index:50;max-width:94vw;';
    const hint = document.createElement('span');
    hint.style.fontSize = '11px';
    hint.textContent = t('editor.hint');

    const slider = document.createElement('input');
    slider.type = 'range'; slider.min = '0.7'; slider.max = '1.4'; slider.step = '0.05';
    slider.value = String(this.selectedId ? this.layout[this.selectedId].scale : 1);
    slider.addEventListener('input', () => {
      if (!this.selectedId) return;
      this.layout[this.selectedId].scale = Number(slider.value);
      const h = this.handles.get(this.selectedId);
      if (h) h.style.transform = `translate(-50%,-50%) scale(${slider.value})`;
    });

    const reset = document.createElement('button');
    reset.type = 'button'; reset.className = 'fw-btn small'; reset.textContent = t('editor.reset');
    reset.addEventListener('click', () => {
      for (const k of Object.keys(this.defaults)) this.layout[k] = { ...this.defaults[k] };
      this.render();
    });

    const save = document.createElement('button');
    save.type = 'button'; save.className = 'fw-btn small primary'; save.textContent = t('editor.save');
    save.addEventListener('click', () => { this.onSave(this.layout); this.onClose(); });

    bar.append(hint, slider, reset, save);
    this.el.appendChild(bar);

    for (const id of Object.keys(this.defaults)) {
      const pos = this.layout[id] ?? this.defaults[id];
      const h = document.createElement('div');
      h.className = 'fw-act-btn';
      h.textContent = id.toUpperCase();
      h.style.cssText = `left:${pos.x}%;top:${pos.y}%;width:58px;height:58px;transform:translate(-50%,-50%) scale(${pos.scale});border-color:${this.selectedId === id ? '#fff2a2' : '#e2b85c'};`;
      let dragging = false;
      h.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        dragging = true;
        this.selectedId = id;
        slider.value = String(this.layout[id].scale);
        h.setPointerCapture(e.pointerId);
      });
      h.addEventListener('pointermove', (e) => {
        if (!dragging) return;
        const x = Math.max(8, Math.min(92, (e.clientX / window.innerWidth) * 100));
        const y = Math.max(12, Math.min(92, (e.clientY / window.innerHeight) * 100));
        this.layout[id].x = x; this.layout[id].y = y;
        h.style.left = `${x}%`; h.style.top = `${y}%`;
      });
      h.addEventListener('pointerup', () => { dragging = false; });
      this.handles.set(id, h);
      this.el.appendChild(h);
    }
  }
}
