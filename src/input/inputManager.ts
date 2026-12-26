import type { InputCommand } from '../core/netAdapter';
import type { KeyBinds } from '../storage/saveDb';

/**
 * Unified input manager (Rule 4):
 * - Desktop: click anywhere on canvas to set heading (League of Legends style — plane never stops!).
 *   Keyboard triggers Boost/Dash/Special/Skill1/Skill2 (remappable in settings).
 * - Mobile: virtual joystick + arc action buttons feed directly into this manager.
 */
export class InputManager {
  private tick = 0;
  private clickDirX = Math.cos(-Math.PI * 0.25);
  private clickDirY = Math.sin(-Math.PI * 0.25);
  private hasClickDir = false;

  private joyActive = false;
  private joyX = 0;
  private joyY = 0;
  private joyMag = 0;

  private readonly keys = new Set<string>();
  private btnBoost = false;
  private btnDash = false;
  private btnSpecial = false;
  private btnSkill1 = false;
  private btnSkill2 = false;
  private dashPulse = false;
  private specialPulse = false;
  private skill1Pulse = false;
  private skill2Pulse = false;

  private keybinds: KeyBinds;
  private readonly host: HTMLElement;

  constructor(host: HTMLElement, keybinds: KeyBinds) {
    this.host = host;
    this.keybinds = { ...keybinds };
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    this.host.addEventListener('pointerdown', this.onCanvasClick);
  }

  setKeybinds(kb: KeyBinds): void {
    this.keybinds = { ...kb };
  }

  setJoystick(active: boolean, dx: number, dy: number, mag: number): void {
    this.joyActive = active;
    this.joyX = dx;
    this.joyY = dy;
    this.joyMag = mag;
  }

  setAction(action: 'boost' | 'dash' | 'special' | 'skill1' | 'skill2', down: boolean): void {
    if (action === 'boost') this.btnBoost = down;
    else if (action === 'dash') { if (down && !this.btnDash) this.dashPulse = true; this.btnDash = down; }
    else if (action === 'special') { if (down && !this.btnSpecial) this.specialPulse = true; this.btnSpecial = down; }
    else if (action === 'skill1') { if (down && !this.btnSkill1) this.skill1Pulse = true; this.btnSkill1 = down; }
    else if (action === 'skill2') { if (down && !this.btnSkill2) this.skill2Pulse = true; this.btnSkill2 = down; }
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (e.repeat) return;
    this.keys.add(e.code);
    if (e.code === this.keybinds.dash) this.dashPulse = true;
    if (e.code === this.keybinds.special) this.specialPulse = true;
    if (e.code === this.keybinds.skill1) this.skill1Pulse = true;
    if (e.code === this.keybinds.skill2) this.skill2Pulse = true;
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private onCanvasClick = (e: PointerEvent): void => {
    if (e.pointerType === 'touch') return;
    const rect = this.host.getBoundingClientRect();
    const dx = e.clientX - (rect.left + rect.width * 0.5);
    const dy = e.clientY - (rect.top + rect.height * 0.5);
    const len = Math.hypot(dx, dy);
    if (len > 8) {
      this.clickDirX = dx / len;
      this.clickDirY = dy / len;
      this.hasClickDir = true;
    }
  };

  pollCommand(): InputCommand {
    this.tick++;
    let hasDir = false;
    let dirX = this.clickDirX;
    let dirY = this.clickDirY;
    let mag = 1;

    if (this.joyActive && this.joyMag > 0.1) {
      hasDir = true;
      dirX = this.joyX;
      dirY = this.joyY;
      mag = this.joyMag;
    } else if (this.hasClickDir) {
      hasDir = true;
    }

    // Optional WASD / Arrows fallback alongside click-to-move
    let kx = 0; let ky = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) kx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) kx += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) ky -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) ky += 1;
    if (kx !== 0 || ky !== 0) {
      const l = Math.hypot(kx, ky);
      hasDir = true;
      dirX = kx / l;
      dirY = ky / l;
      this.clickDirX = dirX;
      this.clickDirY = dirY;
      this.hasClickDir = true;
    }

    const cmd: InputCommand = {
      tick: this.tick,
      hasDir,
      dirX,
      dirY,
      magnitude: mag,
      boost: this.btnBoost || this.keys.has(this.keybinds.boost),
      dash: this.dashPulse,
      special: this.specialPulse,
      skill1: this.skill1Pulse,
      skill2: this.skill2Pulse
    };
    this.dashPulse = false;
    this.specialPulse = false;
    this.skill1Pulse = false;
    this.skill2Pulse = false;
    return cmd;
  }

  destroy(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.host.removeEventListener('pointerdown', this.onCanvasClick);
  }
}
